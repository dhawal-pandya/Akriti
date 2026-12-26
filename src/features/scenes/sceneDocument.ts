import { ASSET_MAP, MOUNT_JOINT, defaultTransform, spunInHand } from '../../data/assets/catalogue';
import { GARMENT_MAP } from '../../data/garments/garments';
import { defaultHairFor } from '../../data/assets/hairStyles';
import { BODY_TYPE_MAP, bodyTypeValues, genderOf, type BodyType } from '../../data/bodies/bodyTypes';
import { normaliseShape } from '../../data/bodies/shapeParams';
import { DEFAULT_SKIN } from '../../data/defaults/skinTones';
import { normaliseColours } from '../../data/defaults/bodyColours';
import { bowHand, flatHand, holdingHand, pointingHand, relaxedHand } from '../../data/presets/handShapes';
import { POSE_PRESET_MAP, presetPoseData } from '../../data/presets/poses';
import type { SceneFigure, SceneTemplate } from '../../data/scenes/sceneTemplates';
import type { CanonicalJointId } from '../../engine/rigging/canonicalRig';
import type { ProjectDocument } from '../../persistence/schemas';
import { STILL_AIR, type Attachment, type LimbInstance } from '../../types/figure';
import type { Pose } from '../../types/pose';
import { fanAttach, headLayout } from '../figures/limbActions';
import { mirrorPoseData, plainPose } from '../posing/poseOps';
import { blankProject, createId } from '../projects/projectDocument';

/**
 * Builds a fresh project from a starter scene (Phase 6.5). Pure: every id is
 * new, the template is only read, and the result is an ordinary project
 * document: the user edits it like any other, and the template stays as it
 * was. Contacts between figures are carried as links and re-made on the real
 * meshes once the figures load (`linkActions.ts`).
 */

type Side = 'L' | 'R';
type FigureDoc = ProjectDocument['figures'][0];

const other = (s: Side): Side => (s === 'L' ? 'R' : 'L');

/** The hand shape for holding an item: closed round it, open under it, or as it is. */
function handFor(assetId: string, side: Side, body: string): Pose {
  const hold = ASSET_MAP.get(assetId)?.hold ?? 'grip';
  if (hold === 'grip') return holdingHand(side, body);
  if (hold === 'bow') return bowHand(side, body);
  if (hold === 'open') return flatHand(side);
  if (hold === 'point') return pointingHand(side);
  return relaxedHand(side);
}

function attachment(assetId: string, jointId: CanonicalJointId, body: string, limbId?: string): Attachment {
  const asset = ASSET_MAP.get(assetId);
  if (!asset) throw new Error(`Scene item “${assetId}” is not in the catalogue.`);
  return {
    id: createId(),
    assetId,
    target: limbId ? { jointId, limbId } : { jointId },
    transform: defaultTransform(asset, jointId, body),
    visible: true,
  };
}

function figureDocument(f: SceneFigure, id: string): FigureDoc {
  const preset = POSE_PRESET_MAP.get(f.pose);
  if (!preset) throw new Error(`Scene pose “${f.pose}” is not a pose preset.`);
  let data = presetPoseData(preset, f.body);
  let holds = preset.holds ?? [];
  if (f.mirror) {
    data = mirrorPoseData(data);
    holds = holds.map((h) => ({ ...h, side: other(h.side) }));
  }
  const joints: Pose = structuredClone(data.joints);

  const attachments: Attachment[] = [];
  if (f.hair !== null) {
    const hair = attachment(f.hair ?? defaultHairFor(f.body), 'head', f.body);
    attachments.push(f.hairParams ? { ...hair, hair: { ...f.hairParams } } : hair);
  }
  for (const entry of f.worn ?? []) {
    const [assetId, at] = entry.split('@') as [string, string | undefined];
    const asset = ASSET_MAP.get(assetId);
    if (!asset) throw new Error(`Scene item “${assetId}” is not in the catalogue.`);
    const joint = MOUNT_JOINT[asset.mounts[0]!];
    if (at && !asset.mounts.some((m) => at.replace(/\.(L|R)$/, '') === MOUNT_JOINT[m])) throw new Error(`Scene item “${assetId}” is not worn on “${at}”.`);
    const sided = joint === 'hand' || joint === 'upperArm' || joint === 'forearm' || joint === 'shin';
    const joints = at ? [at] : !sided ? [joint] : asset.pair ? [`${joint}.L`, `${joint}.R`] : [`${joint}.R`];
    const hair = f.wornHair?.[assetId];
    for (const j of joints) {
      const a = attachment(assetId, j as CanonicalJointId, f.body);
      attachments.push(hair ? { ...a, hair: { ...hair } } : a);
    }
  }
  for (const side of ['L', 'R'] as const) {
    const held = holds.find((h) => h.side === side)?.assetId ?? null;
    const item = f.hands && side in f.hands ? (f.hands[side] ?? null) : held;
    if (!item) continue;
    attachments.push(attachment(item, `hand.${side}`, f.body));
    // A different item than the pose was made for: shape the hand for it.
    if (item !== held) Object.assign(joints, handFor(item, side, f.body));
  }

  const perSide = { L: 0, R: 0 };
  // The natural arms' armlets and bracelets, for the extra arms on each side.
  const armJewels = attachments.filter((a) => /^(upperArm|forearm)\.(L|R)$/.test(a.target.jointId));
  const limbs: LimbInstance[] = (f.arms ?? []).map((a) => {
    const limbId = createId();
    const k = perSide[a.side]++;
    if (a.item) {
      const held = attachment(a.item, `hand.${a.side}`, f.body, limbId);
      attachments.push(a.spin ? { ...held, transform: spunInHand(held.transform) } : held);
    }
    for (const j of armJewels) if (j.target.jointId.endsWith(`.${a.side}`)) attachments.push({ ...structuredClone(j), id: createId(), target: { jointId: j.target.jointId, limbId } });
    return {
      id: limbId,
      template: 'arm',
      side: a.side,
      attach: structuredClone(a.attach ?? fanAttach(k)),
      visible: true,
      pose: { ...structuredClone(a.pose), ...(a.item ? handFor(a.item, a.side, f.body) : relaxedHand(a.side)) },
    };
  });

  // Extra heads, each wearing what the body's own head wears.
  if (f.heads) {
    const own = attachments.filter((a) => !a.target.limbId && (a.target.jointId === 'head' || a.target.jointId === 'neck'));
    for (const { side, attach } of headLayout(f.heads.layout, f.heads.count)) {
      const limbId = createId();
      limbs.push({ id: limbId, template: 'head', side, attach: structuredClone(attach), visible: true, pose: {} });
      for (const a of own) attachments.push({ ...structuredClone(a), id: createId(), target: { jointId: a.target.jointId, limbId } });
    }
  }

  const type = f.type ? BODY_TYPE_MAP.get(f.type) : undefined;
  if (f.type && !type) throw new Error(`Scene body type “${f.type}” does not exist.`);

  return {
    id,
    name: f.name,
    bodyModelId: f.body,
    skin: f.skin ? { ...f.skin } : { ...DEFAULT_SKIN },
    shape: shapeOf(f, type),
    face: f.face ? { ...f.face } : null,
    colours: normaliseColours(f.colours),
    garments: (f.garments ?? []).map((g) => {
      const { id: garmentId, colours } = typeof g === 'string' ? { id: g, colours: null } : g;
      if (!GARMENT_MAP.has(garmentId)) throw new Error(`Scene garment “${garmentId}” is not in the catalogue.`);
      return { id: createId(), garmentId, colours: colours ? { base: colours.base ?? null, border: colours.border ?? null, motif: colours.motif ?? null } : null };
    }),
    transform: {
      position: [...(f.at ?? [0, 0, 0])],
      rotation: [0, f.turn ?? 0, 0],
      ...(f.scale && f.scale !== 1 ? { scale: f.scale } : {}),
    },
    pose: { joints: plainPose(joints), hips: [...data.hips] },
    limbs: limbs.map((l) => ({ ...l, pose: plainPose(l.pose) })),
    attachments,
  };
}

/** The body type's values, with the template's own slider values on top (a child's proportions). */
function shapeOf(f: SceneFigure, type: BodyType | undefined): FigureDoc['shape'] {
  if (!type && !f.shape) return null;
  const values = { ...(type ? bodyTypeValues(type, genderOf(f.body)) : {}), ...f.shape };
  return normaliseShape({ type: type && !f.shape ? type.id : null, values });
}

/** A new, unsaved project made from a scene template. */
export function sceneDocument(t: SceneTemplate): ProjectDocument {
  const doc = blankProject(t.name);
  const ids = t.figures.map(() => createId());
  doc.figures = t.figures.map((f, i) => figureDocument(f, ids[i]!));
  doc.scene = {
    ...doc.scene,
    objects: (t.objects ?? []).map((o) => ({
      id: createId(),
      assetId: o.assetId,
      transform: { position: [...o.at], rotation: [...(o.rotation ?? [0, 0, 0])], scale: o.scale ?? 1 },
      visible: true,
    })),
    wind: { ...(t.wind ?? STILL_AIR) },
    // Studio light unless a scene asks otherwise (not the user's default for blank projects).
    lighting: { preset: t.lighting ?? 'studio', intensity: 1 },
    background: t.background ?? null,
    finish: t.finish ?? 'natural',
    links: (t.links ?? []).map((l) => ({
      id: createId(),
      from: ids[l.from]!,
      reach: structuredClone(l.reach),
      to: ids[l.to]!,
      goal: structuredClone(l.goal),
      ...(l.gap ? { gap: l.gap } : {}),
    })),
  };
  if (t.camera) doc.camera = { position: [...t.camera.position], target: [...t.camera.target] };
  return doc;
}

/** Scenes a device can open: a phone shows only single figures (Phase 6 figure limit). */
export function scenesFor(limit: number, templates: readonly SceneTemplate[]): SceneTemplate[] {
  return templates.filter((t) => t.figures.length <= limit);
}
