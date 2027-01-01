import { carryContactsTo, currentBodyKey } from '../posing/contactActions';
import { ASSET_MAP, defaultTransform, MOUNT_JOINT, mountOfJoint, type AssetDef, type MountPoint } from '../../data/assets/catalogue';
export { standsAlone } from '../../data/assets/catalogue';
import { bowHand, cuppedHand, fingerJointIds, holdingHand, isSurfaceHold, pointingHand, relaxedHand, surfaceHoldHand } from '../../data/presets/handShapes';
import { useFigureStore } from '../../store/figureStore';
import { defaultHairFor } from '../../data/assets/hairStyles';
import { asHistoryStep } from '../../store/historyStore';
import { showNotice } from '../../store/projectStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { getFigureRuntime } from '../../engine/scene/figureRuntime';
import { isCreatureBody } from '../../engine/creatures/creatureJoints';
import type { Attachment, AttachmentTransform, FigureTransform, HairParams, ItemMetal, JointRef, SceneObject } from '../../types/figure';
import type { Pose, Vec3 } from '../../types/pose';
import { createId } from '../projects/projectDocument';
import { matrixTransform, setFigureTransform } from '../figures/compositionActions';
import { Euler, Matrix4, Quaternion, Vector3 } from 'three';

/**
 * Attachment operations: one code path for every asset — nothing here knows
 * about a particular crown or trident (Claude.md §7.1).
 */

/** Joints (base and extra arms and heads) offering a mount point, in display order. */
export function mountTargets(mount: MountPoint): JointRef[] {
  const { limbs } = useFigureStore.getState();
  if (mount === 'head') return [{ jointId: 'head' }, ...limbs.filter((l) => l.template === 'head').map((l) => ({ jointId: 'head', limbId: l.id }))];
  if (mount === 'chest') return [{ jointId: 'spine3' }];
  if (mount === 'waist') return [{ jointId: 'spine1' }];
  if (mount === 'neck') return [{ jointId: 'neck' }, ...limbs.filter((l) => l.template === 'head').map((l) => ({ jointId: 'neck', limbId: l.id }))];
  if (mount === 'ankle') return [{ jointId: 'shin.R' }, { jointId: 'shin.L' }];
  if (mount === 'upperArm' || mount === 'wrist') {
    const joint = mount === 'upperArm' ? 'upperArm' : 'forearm';
    return [{ jointId: `${joint}.R` }, { jointId: `${joint}.L` }, ...limbs.filter((l) => l.template === 'arm').map((l) => ({ jointId: `${joint}.${l.side}`, limbId: l.id }))];
  }
  return [
    { jointId: 'hand.R' },
    { jointId: 'hand.L' },
    ...limbs.filter((l) => l.template === 'arm').map((l) => ({ jointId: `hand.${l.side}`, limbId: l.id })),
  ];
}

export function compatibleTargets(asset: AssetDef): JointRef[] {
  const body = useFigureStore.getState().bodyModelId;
  // A creature's trappings go on the creature they are made for, at their bone; a creature wears nothing else.
  if (asset.creature) return asset.creature.species.includes(body) ? [{ jointId: `${body}.${asset.creature.bone}` }] : [];
  if (isCreatureBody(body)) return [];
  return asset.mounts.flatMap(mountTargets);
}

const sameTarget = (a: JointRef, b: JointRef) => a.jointId === b.jointId && (a.limbId ?? null) === (b.limbId ?? null);

/**
 * Where a new item goes: the selected hand/arm (or head) if compatible, else
 * the first compatible hand that holds nothing yet, else the first
 * compatible joint (the body's own head, chest or right hand).
 */
export function chooseTarget(asset: AssetDef): JointRef | null {
  const targets = compatibleTargets(asset);
  if (!targets.length) return null;
  const sel = useWorkspaceStore.getState().selection;
  if (sel?.kind === 'joint') {
    const side = sel.jointId.match(/\.(L|R)$/)?.[1];
    // The selected joint, a joint on its side, or (an extra head's neck selected) that head.
    const preferred = targets.find((t) => (t.limbId ?? null) === (sel.limbId ?? null) && (t.jointId === sel.jointId || (side && t.jointId.endsWith(`.${side}`)) || Boolean(t.limbId)));
    if (preferred) return preferred;
  }
  // A free hand; anything else goes on the body's own joint (a crown on the first head, over its hair).
  if (!targets[0]!.jointId.startsWith('hand.')) return targets[0]!;
  const { attachments } = useFigureStore.getState();
  return targets.find((t) => !attachments.some((a) => sameTarget(a.target, t))) ?? targets[0]!;
}

/**
 * Adds an asset. Hair replaces the current hairstyle (one head of hair); every
 * other item is added alongside. Returns the new attachment's id.
 * By default it becomes the selection, unless `select` is false.
 * Adding never changes the mode: in Camera mode the item is only marked (the
 * library stays open to add more), in Edit mode its controls open.
 */
export function addAttachment(assetId: string, target?: JointRef, options: { select?: boolean } = {}): string | null {
  const asset = ASSET_MAP.get(assetId);
  if (!asset) return null;
  const to = target ?? chooseTarget(asset);
  if (!to) return null;
  const item: Attachment = { id: createId(), assetId, target: { ...to }, transform: defaultTransform(asset, to.jointId, currentBodyKey()), visible: true };
  // A pair goes on the body's other side too (on an extra arm, only that arm).
  const other = asset.pair && !target && !to.limbId && /\.(L|R)$/.test(to.jointId) ? to.jointId.replace(/\.(L|R)$/, (_, s: string) => (s === 'L' ? '.R' : '.L')) : null;
  const partner: Attachment | null = other ? { id: createId(), assetId, target: { jointId: other }, transform: defaultTransform(asset, other, currentBodyKey()), visible: true } : null;
  asHistoryStep(() => {
    const store = useFigureStore.getState();
    if (partner) store.addAttachment(partner);
    const slot = asset.slot ?? (asset.category === 'hair' || asset.category === 'facial-hair' ? asset.category : null);
    if (slot) {
      // One head of hair, one beard or moustache, one forehead mark… per head (or limb).
      const slotOf = (id: string) => {
        const d = ASSET_MAP.get(id);
        return d?.slot ?? (d?.category === 'hair' || d?.category === 'facial-hair' ? d.category : null);
      };
      const old = store.attachments.filter((a) => slotOf(a.assetId) === slot && (a.target.limbId ?? null) === (to.limbId ?? null));
      for (const a of old) store.removeAttachment(a.id);
    }
    store.addAttachment(item);
    if (mountOfJoint(to.jointId) === 'hand') shapeHandFor(asset, to);
  });
  if (options.select !== false) useWorkspaceStore.getState().pick({ kind: 'attachment', id: item.id });
  return item.id;
}

/** The items a hand holds now (base or extra arm). */
export function heldBy(hand: JointRef): Attachment[] {
  return useFigureStore.getState().attachments.filter((a) => sameTarget(a.target, hand));
}

/**
 * Puts an item in a hand (the hand picker): whatever that hand held is put
 * down, the hand is shaped for the new item, and it all is one undo step.
 * Returns the new item's id.
 */
export function holdInHand(assetId: string, hand: JointRef, options: { select?: boolean } = {}): string | null {
  const asset = ASSET_MAP.get(assetId);
  if (!asset || mountOfJoint(hand.jointId) !== 'hand') return null;
  const item: Attachment = { id: createId(), assetId, target: { ...hand }, transform: defaultTransform(asset, hand.jointId, currentBodyKey()), visible: true };
  asHistoryStep(() => {
    const store = useFigureStore.getState();
    const previous = heldBy(hand);
    for (const a of previous) store.removeAttachment(a.id);
    store.addAttachment(item);
    // A hand that held something is re-shaped for the new item.
    shapeHandFor(asset, hand, previous.length > 0);
  });
  if (options.select !== false) useWorkspaceStore.getState().pick({ kind: 'attachment', id: item.id });
  return item.id;
}

/** Dyes a creature's trapping (its cloth or leather); null: the piece's own colour. One undo step. */
export function setItemColour(id: string, colour: string | null): void {
  const item = useFigureStore.getState().attachments.find((a) => a.id === id);
  if (!item || (item.colour ?? null) === colour) return;
  asHistoryStep(() => useFigureStore.getState().updateAttachment(id, { colour: colour ?? undefined }));
}

/** Wears a piece in gold or silver (attached or free in the scene). One undo step. */
export function setItemMetal(id: string, metal: ItemMetal): void {
  const found = findItem(id);
  if (!found || (found.item.metal ?? 'gold') === metal) return;
  const patch = { metal: metal === 'gold' ? undefined : metal };
  asHistoryStep(() => {
    const store = useFigureStore.getState();
    if (found.kind === 'attached') store.updateAttachment(id, patch);
    else store.updateSceneObject(id, patch);
  });
}

/** Takes the moustache or beard off the body's own head (Body → Face → None); extra heads keep theirs. */
export function removeFacialHair(): void {
  const hair = useFigureStore.getState().attachments.filter((a) => ASSET_MAP.get(a.assetId)?.category === 'facial-hair' && !a.target.limbId);
  if (!hair.length) return;
  asHistoryStep(() => {
    for (const a of hair) useFigureStore.getState().removeAttachment(a.id);
  });
}

/** Takes the body's own items of one slot off (Body → Face → forehead mark None, fangs off). */
export function removeSlot(slot: string): void {
  const items = useFigureStore.getState().attachments.filter((a) => ASSET_MAP.get(a.assetId)?.slot === slot && !a.target.limbId);
  if (!items.length) return;
  asHistoryStep(() => {
    for (const a of items) useFigureStore.getState().removeAttachment(a.id);
  });
}

/** Puts a mark on the body, or takes it off if it is there (Body → Skin). */
export function toggleBodyItem(assetId: string): void {
  const on = useFigureStore.getState().attachments.filter((a) => a.assetId === assetId && !a.target.limbId);
  if (on.length) {
    asHistoryStep(() => {
      for (const a of on) useFigureStore.getState().removeAttachment(a.id);
    });
    return;
  }
  const asset = ASSET_MAP.get(assetId);
  if (asset) addAttachment(assetId, { jointId: MOUNT_JOINT[asset.mounts[0]!] }, { select: false });
}

/** Takes the hair off the figure (Body → Hair → None). */
export function removeHair(): void {
  const hair = useFigureStore.getState().attachments.filter((a) => ASSET_MAP.get(a.assetId)?.category === 'hair');
  if (!hair.length) return;
  asHistoryStep(() => {
    for (const a of hair) useFigureStore.getState().removeAttachment(a.id);
  });
}

/**
 * Shapes a hand for the item it now holds (the asset's `hold` style: closed
 * round it, open beneath it, round a trunk or a stone, pressed on a rock, or relaxed), unless the fingers are already
 * posed and `force` is not set (an item swapped for another).
 */
function shapeHandFor(asset: AssetDef, target: JointRef, force = false): void {
  const hold = asset.hold ?? 'grip';
  const side = target.jointId.endsWith('.R') ? 'R' : 'L';
  const store = useFigureStore.getState();
  const current: Pose = target.limbId ? (store.limbs.find((l) => l.id === target.limbId)?.pose ?? {}) : store.pose;
  if (!force && (hold === 'none' || fingerJointIds(side).some((id) => current[id]))) return;
  const grip = isSurfaceHold(hold)
    ? surfaceHoldHand(hold, side, store.bodyModelId)
    : hold === 'grip'
      ? holdingHand(side, store.bodyModelId)
      : hold === 'bow'
        ? bowHand(side, store.bodyModelId)
        : hold === 'open'
          ? cuppedHand(side)
          : hold === 'point'
            ? pointingHand(side)
            : relaxedHand(side);
  if (target.limbId) {
    for (const [id, r] of Object.entries(grip)) store.setLimbJointRotation(target.limbId, id, r!);
  } else {
    useFigureStore.setState({ pose: { ...store.pose, ...grip } });
  }
}

/** Moves an item to another joint, placing it at that joint's default spot. */
export function retargetAttachment(id: string, target: JointRef): void {
  const a = useFigureStore.getState().attachments.find((x) => x.id === id);
  const asset = a && ASSET_MAP.get(a.assetId);
  if (!a) return;
  const transform = asset ? defaultTransform(asset, target.jointId, currentBodyKey()) : a.transform;
  asHistoryStep(() => useFigureStore.getState().updateAttachment(id, { target: { ...target }, transform }));
}

/**
 * Stands an item in the scene on its own (scenery: a bush), on the ground a
 * metre and a half in front of the selected figure, turned to face it. One
 * undo step; it becomes the selection. Returns its id.
 */
/**
 * Where a placed prop's top is in the world (Phase 15.7): its surface turned, scaled and moved
 * with it. Null if the item has no top to stand on.
 */
export function propTop(object: SceneObject): Vec3 | null {
  const surface = ASSET_MAP.get(object.assetId)?.surface;
  if (!surface) return null;
  const { position, rotation, scale } = object.transform;
  const p = new Vector3(surface.at[0], surface.height, surface.at[1])
    .multiplyScalar(scale)
    .applyEuler(new Euler(rotation[0] * DEG, rotation[1] * DEG, rotation[2] * DEG, 'XYZ'));
  return [round(position[0] + p.x), round(position[1] + p.y), round(position[2] + p.z)];
}

const DEG = Math.PI / 180;

/** A figure lying on its back, head towards −X, face up: its turn from standing. */
const LYING = new Quaternion().setFromEuler(new Euler(-90 * DEG, 0, 90 * DEG, 'XYZ'));

/**
 * Where the figure in hand goes on a placed prop (Phase 15.7): standing or sitting on its top,
 * facing the prop's front; or, on a prop made for lying on (the bed of arrows), on its back along
 * it, the feet where the prop says.
 */
export function placementOn(object: SceneObject): Pick<FigureTransform, 'position' | 'rotation'> | null {
  const surface = ASSET_MAP.get(object.assetId)?.surface;
  const top = propTop(object);
  if (!surface || !top) return null;
  const { position, rotation, scale } = object.transform;
  if (surface.lie) {
    const turn = new Quaternion().setFromEuler(new Euler(0, rotation[1] * DEG, 0));
    const feet = new Vector3(surface.lie.feet[0], surface.height + surface.lie.depth, surface.lie.feet[1]).multiplyScalar(scale).applyQuaternion(turn);
    const m = new Matrix4().compose(new Vector3(...position).add(feet), turn.multiply(LYING), new Vector3(1, 1, 1));
    const t = matrixTransform(m);
    return { position: t.position, rotation: t.rotation };
  }
  const now = useFigureStore.getState().transform.rotation;
  return { position: top, rotation: [now[0], rotation[1], now[2]] };
}

/**
 * Stands an item in the scene: in front of the figure in hand, facing it; or, for a prop with a
 * top (a plinth, a throne, a chariot), under the figure, which is lifted onto it, as one step.
 */
export function placeInScene(assetId: string, options: { select?: boolean } = {}): string | null {
  const asset = ASSET_MAP.get(assetId);
  if (!asset) return null;
  const { transform } = useFigureStore.getState();
  const turn = ((transform.rotation[1] ?? 0) * Math.PI) / 180;
  const ahead = 1.5;
  // A rider stays on its mount: its prop goes in front of it like any other.
  const under = asset.surface && transform.rides === undefined ? asset.surface : null;
  const object: SceneObject = {
    id: createId(),
    assetId,
    transform: under
      ? {
          // The prop's top point under the figure's feet, turned the way the figure faces.
          position: [
            round(transform.position[0] - (Math.cos(turn) * under.at[0] + Math.sin(turn) * under.at[1])),
            round(transform.position[1]),
            round(transform.position[2] - (-Math.sin(turn) * under.at[0] + Math.cos(turn) * under.at[1])),
          ],
          rotation: [0, round(transform.rotation[1] ?? 0), 0],
          scale: 1,
        }
      : {
          position: [round(transform.position[0] + Math.sin(turn) * ahead), 0, round(transform.position[2] + Math.cos(turn) * ahead)],
          rotation: [0, round((transform.rotation[1] ?? 0) + 180), 0],
          scale: 1,
        },
    visible: true,
  };
  asHistoryStep(() => {
    useFigureStore.getState().addSceneObject(object);
    const onIt = under ? placementOn(object) : null;
    if (onIt) setFigureTransform(onIt);
  });
  if (options.select !== false) useWorkspaceStore.getState().pick({ kind: 'attachment', id: object.id });
  return object.id;
}

/**
 * Moves the figure in hand onto a placed prop's top, facing the way the prop faces (Phase 15.7),
 * as one undo step. False if the item has no top or the figure rides a creature.
 */
export function standOnProp(objectId: string): boolean {
  const s = useFigureStore.getState();
  const object = s.sceneObjects.find((o) => o.id === objectId);
  const onIt = object ? placementOn(object) : null;
  if (!object || !onIt || s.transform.rides !== undefined) return false;
  asHistoryStep(() => setFigureTransform(onIt));
  return true;
}

/** An item by id: attached to the figure, or standing in the scene. */
export function findItem(id: string): { kind: 'attached'; item: Attachment } | { kind: 'scene'; item: SceneObject } | null {
  const s = useFigureStore.getState();
  const a = s.attachments.find((x) => x.id === id);
  if (a) return { kind: 'attached', item: a };
  const o = s.sceneObjects.find((x) => x.id === id);
  return o ? { kind: 'scene', item: o } : null;
}

function patchItem(id: string, patch: Partial<Pick<Attachment, 'transform' | 'visible'>>): void {
  const found = findItem(id);
  if (!found) return;
  const store = useFigureStore.getState();
  if (found.kind === 'attached') store.updateAttachment(id, patch);
  else store.updateSceneObject(id, patch);
}

export function duplicateAttachment(id: string): string | null {
  const found = findItem(id);
  if (!found) return null;
  const a = found.item;
  const copy = { ...structuredClone(a), id: createId() };
  // Offset the copy a little so it is visible next to the original.
  copy.transform.position = found.kind === 'attached'
    ? [a.transform.position[0], round(a.transform.position[1] + 0.03), a.transform.position[2]]
    : [round(a.transform.position[0] + 0.15), a.transform.position[1], a.transform.position[2]];
  asHistoryStep(() => {
    if (found.kind === 'attached') useFigureStore.getState().addAttachment(copy as Attachment);
    else useFigureStore.getState().addSceneObject(copy as SceneObject);
  });
  useWorkspaceStore.getState().select({ kind: 'attachment', id: copy.id });
  return copy.id;
}

export function deleteAttachment(id: string): void {
  const found = findItem(id);
  if (!found) return;
  asHistoryStep(() => {
    if (found.kind === 'attached') useFigureStore.getState().removeAttachment(id);
    else useFigureStore.getState().removeSceneObject(id);
  });
}

export function setAttachmentVisible(id: string, visible: boolean): void {
  asHistoryStep(() => patchItem(id, { visible }));
}

/** Continuous edit (slider / field), coalesced into one undo step. */
export function setAttachmentTransform(id: string, patch: Partial<AttachmentTransform>): void {
  const found = findItem(id);
  if (!found) return;
  patchItem(id, { transform: { ...found.item.transform, ...patch } });
}

export function setAttachmentAxis(id: string, field: 'position' | 'rotation', axis: 0 | 1 | 2, value: number): void {
  const found = findItem(id);
  if (!found || !Number.isFinite(value)) return;
  const v = [...found.item.transform[field]] as Vec3;
  v[axis] = value;
  setAttachmentTransform(id, { [field]: v });
}

export function resetAttachmentTransform(id: string): void {
  const found = findItem(id);
  const asset = found && ASSET_MAP.get(found.item.assetId);
  if (!found || !asset) return;
  if (found.kind === 'scene') {
    // Upright, original size, where it stands.
    const t: AttachmentTransform = { position: [found.item.transform.position[0], found.item.transform.position[1], found.item.transform.position[2]], rotation: [0, 0, 0], scale: 1 };
    asHistoryStep(() => useFigureStore.getState().updateSceneObject(id, { transform: t }));
    return;
  }
  const a = found.item;
  asHistoryStep(() => useFigureStore.getState().updateAttachment(id, { transform: defaultTransform(asset, a.target.jointId, currentBodyKey()) }));
}

/**
 * Detaches an item from the body into the scene, keeping it exactly where it
 * is (its current world placement). Without the renderer (no WebGL) it is
 * placed in front of the figure at chest height.
 */
export function detachToScene(id: string): void {
  const found = findItem(id);
  if (!found || found.kind !== 'attached') return;
  const world = getFigureRuntime()?.attachmentWorld?.(id) ?? { position: [0.4, 1.0, 0.3] as Vec3, rotation: [0, 0, 0] as Vec3, scale: found.item.transform.scale };
  const object: SceneObject = { id, assetId: found.item.assetId, transform: world, visible: found.item.visible, ...(found.item.metal ? { metal: found.item.metal } : {}) };
  asHistoryStep(() => {
    const store = useFigureStore.getState();
    store.removeAttachment(id);
    store.addSceneObject(object);
  });
  useWorkspaceStore.getState().select({ kind: 'attachment', id });
}

/** Attaches a scene item to a joint, at that joint's default placement for the asset. */
export function attachToJoint(id: string, target: JointRef): void {
  const found = findItem(id);
  if (!found) return;
  if (found.kind === 'attached') {
    retargetAttachment(id, target);
    return;
  }
  const asset = ASSET_MAP.get(found.item.assetId);
  const transform = asset ? defaultTransform(asset, target.jointId, currentBodyKey()) : found.item.transform;
  const item: Attachment = { id, assetId: found.item.assetId, target: { ...target }, transform, visible: found.item.visible, ...(found.item.metal ? { metal: found.item.metal } : {}) };
  asHistoryStep(() => {
    const store = useFigureStore.getState();
    store.removeSceneObject(id);
    store.addAttachment(item);
    if (asset && mountOfJoint(target.jointId) === 'hand') shapeHandFor(asset, target);
  });
  useWorkspaceStore.getState().select({ kind: 'attachment', id });
}

/** Items whose asset this version of Akriti does not have (kept, shown as placeholders). */
export function missingAssetCount(): number {
  const { attachments, sceneObjects } = useFigureStore.getState();
  return [...attachments, ...sceneObjects].filter((a) => !ASSET_MAP.has(a.assetId)).length;
}

export function warnAboutMissingAssets(): void {
  const n = missingAssetCount();
  if (n) showNotice('error', `${n} item${n === 1 ? ' uses an asset' : 's use assets'} this version of Akriti doesn't have — shown as pink boxes and kept in the project.`);
}

const round = (n: number) => Math.round(n * 10000) / 10000 + 0;

// ---- body switch -------------------------------------------------------------

const sameTransform = (a: AttachmentTransform, b: AttachmentTransform) =>
  a.scale === b.scale && a.position.every((v, i) => Math.abs(v - b.position[i]!) < 1e-6) && a.rotation.every((v, i) => Math.abs(v - b.rotation[i]!) < 1e-6);

const isShape = (pose: Pose, shape: Pose) =>
  Object.entries(shape).every(([id, r]) => {
    const p = pose[id];
    return p && Math.abs(p.x - r!.x) < 1e-6 && Math.abs(p.y - r!.y) < 1e-6 && Math.abs(p.z - r!.z) < 1e-6;
  });

/**
 * Changes the figure's body, as one undo step. Hand-held items still at their
 * default placement move to the new body's grip point, and hands still in the
 * old body's Grip shape take the new body's Grip, so held objects stay in the
 * fist. Anything the user has adjusted is left as it is.
 */
export function switchBodyModel(bodyModelId: string): void {
  const store = useFigureStore.getState();
  const from = store.bodyModelId;
  if (from === bodyModelId) return;
  // What the pose makes on this body (palms together, feet on the floor…) is kept on the next one.
  carryContactsTo(bodyModelId);
  asHistoryStep(() => {
    const s = useFigureStore.getState();
    const attachments = s.attachments.map((a) => {
      // Default hair nobody has changed follows the body (short on the masculine body, long on the feminine).
      if (a.assetId === defaultHairFor(from) && !a.hair && !a.target.limbId && a.target.jointId === 'head' && sameTransform(a.transform, { position: [0, 0, 0], rotation: [0, 0, 0], scale: 1 }))
        return { ...a, assetId: defaultHairFor(bodyModelId) };
      const asset = ASSET_MAP.get(a.assetId);
      if (!asset || mountOfJoint(a.target.jointId) !== 'hand') return a;
      return sameTransform(a.transform, defaultTransform(asset, a.target.jointId, from)) ? { ...a, transform: defaultTransform(asset, a.target.jointId, bodyModelId) } : a;
    });
    const regrip = (pose: Pose, side: 'L' | 'R'): Pose =>
      isShape(pose, holdingHand(side, from)) ? { ...pose, ...holdingHand(side, bodyModelId) } : isShape(pose, bowHand(side, from)) ? { ...pose, ...bowHand(side, bodyModelId) } : pose;
    s.setBodyModel(bodyModelId);
    useFigureStore.setState({
      attachments,
      pose: regrip(regrip(s.pose, 'L'), 'R'),
      limbs: s.limbs.map((l) => (l.template === 'arm' ? { ...l, pose: regrip(l.pose, l.side) } : l)),
    });
  });
}

/** Changes a hair item's settings (Phase 5.8); slider drags coalesce into one undo step. */
export function setAttachmentHair(id: string, patch: HairParams): void {
  const a = useFigureStore.getState().attachments.find((x) => x.id === id);
  if (!a) return;
  useFigureStore.getState().updateAttachment(id, { hair: { ...a.hair, ...patch } });
}

/** Back to the style's own settings. */
export function resetAttachmentHair(id: string): void {
  const a = useFigureStore.getState().attachments.find((x) => x.id === id);
  if (!a?.hair) return;
  const plain = structuredClone(a);
  delete plain.hair;
  asHistoryStep(() => useFigureStore.getState().setAttachments(useFigureStore.getState().attachments.map((x) => (x.id === id ? plain : x))));
}

// ---- jewellery and dress on every limb (Roadmap 2, Phase 11) -------------------

const HEAD_JOINTS = new Set(['neck', 'head']);
const ARM_JEWEL_JOINT = /^(upperArm|forearm)\.(L|R)$/;

/**
 * Gives every extra head the items of the body's own head (hair, crown,
 * earrings, in the same places), in place of what those heads wore. One
 * undo step; each copy can then be changed on its own.
 */
export function dressEveryHead(): number {
  const { limbs, attachments } = useFigureStore.getState();
  const heads = limbs.filter((l) => l.template === 'head');
  const own = attachments.filter((a) => !a.target.limbId && HEAD_JOINTS.has(a.target.jointId));
  if (!heads.length) return 0;
  const ids = new Set(heads.map((l) => l.id));
  const kept = attachments.filter((a) => !(a.target.limbId && ids.has(a.target.limbId)));
  const copies = heads.flatMap((l) => own.map((a) => ({ ...structuredClone(a), id: createId(), target: { jointId: a.target.jointId, limbId: l.id } })));
  asHistoryStep(() => useFigureStore.getState().setAttachments([...kept, ...copies]));
  return copies.length;
}

/**
 * Gives every extra arm the armlets and bracelets of the natural arm on its
 * side (items on the upper arm and forearm; what a hand holds stays), in
 * place of those it wore. One undo step.
 */
export function dressEveryArm(): number {
  const { limbs, attachments } = useFigureStore.getState();
  const arms = limbs.filter((l) => l.template === 'arm');
  if (!arms.length) return 0;
  const ids = new Set(arms.map((l) => l.id));
  const kept = attachments.filter((a) => !(a.target.limbId && ids.has(a.target.limbId) && ARM_JEWEL_JOINT.test(a.target.jointId)));
  const own = attachments.filter((a) => !a.target.limbId && ARM_JEWEL_JOINT.test(a.target.jointId));
  const copies = arms.flatMap((l) =>
    own.filter((a) => a.target.jointId.endsWith(`.${l.side}`)).map((a) => ({ ...structuredClone(a), id: createId(), target: { jointId: a.target.jointId, limbId: l.id } })),
  );
  asHistoryStep(() => useFigureStore.getState().setAttachments([...kept, ...copies]));
  return copies.length;
}
