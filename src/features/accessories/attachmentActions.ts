import { ASSET_MAP, defaultTransform, mountOfJoint, type AssetDef, type MountPoint } from '../../data/assets/catalogue';
import { fingerJointIds, holdingHand } from '../../data/presets/handShapes';
import { useFigureStore } from '../../store/figureStore';
import { asHistoryStep } from '../../store/historyStore';
import { showNotice } from '../../store/projectStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import type { Attachment, AttachmentTransform, JointRef } from '../../types/figure';
import type { Pose, Vec3 } from '../../types/pose';
import { createId } from '../projects/projectDocument';

/**
 * Attachment operations: one code path for every asset — nothing here knows
 * about a particular crown or trident (Claude.md §7.1).
 */

/** Joints (base and extra arms) offering a mount point, in display order. */
export function mountTargets(mount: MountPoint): JointRef[] {
  if (mount === 'head') return [{ jointId: 'head' }];
  const { limbs } = useFigureStore.getState();
  return [
    { jointId: 'hand.R' },
    { jointId: 'hand.L' },
    ...limbs.map((l) => ({ jointId: `hand.${l.side}`, limbId: l.id })),
  ];
}

export function compatibleTargets(asset: AssetDef): JointRef[] {
  return asset.mounts.flatMap(mountTargets);
}

const sameTarget = (a: JointRef, b: JointRef) => a.jointId === b.jointId && (a.limbId ?? null) === (b.limbId ?? null);

/**
 * Where a new item goes: the selected hand/arm if compatible, else the first
 * compatible hand that holds nothing yet, else the first compatible joint.
 */
export function chooseTarget(asset: AssetDef): JointRef | null {
  const targets = compatibleTargets(asset);
  if (!targets.length) return null;
  const sel = useWorkspaceStore.getState().selection;
  if (sel?.kind === 'joint') {
    const side = sel.jointId.match(/\.(L|R)$/)?.[1];
    const preferred = targets.find((t) => (t.limbId ?? null) === (sel.limbId ?? null) && (t.jointId === sel.jointId || (side && t.jointId.endsWith(`.${side}`))));
    if (preferred) return preferred;
  }
  const { attachments } = useFigureStore.getState();
  return targets.find((t) => !attachments.some((a) => sameTarget(a.target, t))) ?? targets[0]!;
}

/**
 * Adds an asset. Hair replaces the current hairstyle (one head of hair); every
 * other item is added alongside. Returns the new attachment's id.
 */
export function addAttachment(assetId: string, target?: JointRef): string | null {
  const asset = ASSET_MAP.get(assetId);
  if (!asset) return null;
  const to = target ?? chooseTarget(asset);
  if (!to) return null;
  const item: Attachment = { id: createId(), assetId, target: { ...to }, transform: defaultTransform(asset, to.jointId), visible: true };
  asHistoryStep(() => {
    const store = useFigureStore.getState();
    if (asset.category === 'hair') {
      const old = store.attachments.filter((a) => ASSET_MAP.get(a.assetId)?.category === 'hair');
      for (const a of old) store.removeAttachment(a.id);
    }
    store.addAttachment(item);
    if (mountOfJoint(to.jointId) === 'hand' && asset.defaults.hand && assetId !== 'kapala' && assetId !== 'chakra') closeHand(to);
  });
  useWorkspaceStore.getState().select({ kind: 'attachment', id: item.id });
  return item.id;
}

/** Curls a hand's fingers around a held object, unless the fingers are already posed. */
function closeHand(target: JointRef): void {
  const side = target.jointId.endsWith('.R') ? 'R' : 'L';
  const store = useFigureStore.getState();
  const current: Pose = target.limbId ? (store.limbs.find((l) => l.id === target.limbId)?.pose ?? {}) : store.pose;
  if (fingerJointIds(side).some((id) => current[id])) return;
  const grip = holdingHand(side);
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
  const transform = asset ? defaultTransform(asset, target.jointId) : a.transform;
  asHistoryStep(() => useFigureStore.getState().updateAttachment(id, { target: { ...target }, transform }));
}

export function duplicateAttachment(id: string): string | null {
  const a = useFigureStore.getState().attachments.find((x) => x.id === id);
  if (!a) return null;
  const copy: Attachment = { ...structuredClone(a), id: createId() };
  copy.transform.position = [a.transform.position[0], round(a.transform.position[1] + 0.03), a.transform.position[2]];
  asHistoryStep(() => useFigureStore.getState().addAttachment(copy));
  useWorkspaceStore.getState().select({ kind: 'attachment', id: copy.id });
  return copy.id;
}

export function deleteAttachment(id: string): void {
  asHistoryStep(() => useFigureStore.getState().removeAttachment(id));
}

export function setAttachmentVisible(id: string, visible: boolean): void {
  asHistoryStep(() => useFigureStore.getState().updateAttachment(id, { visible }));
}

/** Continuous edit (slider / field), coalesced into one undo step. */
export function setAttachmentTransform(id: string, patch: Partial<AttachmentTransform>): void {
  const a = useFigureStore.getState().attachments.find((x) => x.id === id);
  if (!a) return;
  useFigureStore.getState().updateAttachment(id, { transform: { ...a.transform, ...patch } });
}

export function setAttachmentAxis(id: string, field: 'position' | 'rotation', axis: 0 | 1 | 2, value: number): void {
  const a = useFigureStore.getState().attachments.find((x) => x.id === id);
  if (!a || !Number.isFinite(value)) return;
  const v = [...a.transform[field]] as Vec3;
  v[axis] = value;
  setAttachmentTransform(id, { [field]: v });
}

export function resetAttachmentTransform(id: string): void {
  const a = useFigureStore.getState().attachments.find((x) => x.id === id);
  const asset = a && ASSET_MAP.get(a.assetId);
  if (!a || !asset) return;
  asHistoryStep(() => useFigureStore.getState().updateAttachment(id, { transform: defaultTransform(asset, a.target.jointId) }));
}

/** Items whose asset this version of Akriti does not have (kept, shown as placeholders). */
export function missingAssetCount(): number {
  return useFigureStore.getState().attachments.filter((a) => !ASSET_MAP.has(a.assetId)).length;
}

export function warnAboutMissingAssets(): void {
  const n = missingAssetCount();
  if (n) showNotice('error', `${n} item${n === 1 ? ' uses an asset' : 's use assets'} this version of Akriti doesn't have — shown as pink boxes and kept in the project.`);
}

const round = (n: number) => Math.round(n * 10000) / 10000 + 0;
