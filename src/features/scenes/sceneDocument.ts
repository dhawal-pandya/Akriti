import { ASSET_MAP, MOUNT_JOINT, defaultTransform, spunInHand } from '../../data/assets/catalogue';
import { GARMENT_MAP } from '../../data/garments/garments';
import { WEAVE_MAP } from '../../data/garments/weaves';
import { defaultHairFor } from '../../data/assets/hairStyles';
import { BODY_TYPE_MAP, bodyTypeValues, genderOf, type BodyType } from '../../data/bodies/bodyTypes';
import { FACE_TYPE_MAP, variedFace, withFaceValues } from '../../data/bodies/faceTypes';
import { normaliseShape } from '../../data/bodies/shapeParams';
import { DEFAULT_SKIN } from '../../data/defaults/skinTones';
import { normaliseColours } from '../../data/defaults/bodyColours';
import { bowHand, flatHand, holdingHand, isSurfaceHold, pointingHand, relaxedHand, surfaceHoldHand } from '../../data/presets/handShapes';
import { POSE_PRESET_MAP, presetPoseData } from '../../data/presets/poses';
import type { FigureLook, SceneArm, SceneFigure, SceneTemplate } from '../../data/scenes/sceneTemplates';
import { withCharacter } from '../../data/characters/characters';
import { creaturePosesFor } from '../../data/presets/creaturePoses';
import { SET_MAP, defaultSceneSet } from '../../data/sets/sets';
import { isCreatureBody } from '../../engine/creatures/creatureJoints';
import { CREATURE_COATS } from '../../engine/creatures/creatureModel';
import { creatureGroundedHips } from '../../engine/creatures/creaturePose';
import type { CanonicalJointId } from '../../engine/rigging/canonicalRig';
import type { ProjectDocument } from '../../persistence/schemas';
import { STILL_AIR, type Attachment, type LimbInstance } from '../../types/figure';
import type { Pose } from '../../types/pose';
import { fanAttach, headLayout } from '../figures/limbActions';
import { RIDING_STYLES, ridingPose } from '../figures/riderActions';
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

/** The hand shape for holding an item: closed round it, open under it, round a trunk or a stone, pressed on a rock, or as it is. */
function handFor(assetId: string, side: Side, body: string): Pose {
  const hold = ASSET_MAP.get(assetId)?.hold ?? 'grip';
  if (isSurfaceHold(hold)) return surfaceHoldHand(hold, side, body);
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

/** What a figure looks like, without its pose: hair and worn items, extra heads, skin, shape, face, colours, garments and size. */
export interface LookDocument {
  bodyModelId: string;
  skin: FigureDoc['skin'];
  shape: FigureDoc['shape'];
  face: FigureDoc['face'];
  colours: FigureDoc['colours'];
  garments: FigureDoc['garments'];
  /** Hair and worn items on the body, then what each extra head wears. */
  attachments: Attachment[];
  /** Extra heads (none: the body's own head only). */
  heads: LimbInstance[];
  scale: number;
}

/** A look (a scene figure's, or a character's) as project data, with new ids. */
export function lookDocument(f: FigureLook): LookDocument {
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

  // Extra heads, each wearing what the body's own head wears.
  const heads: LimbInstance[] = [];
  if (f.heads) {
    const own = attachments.filter((a) => !a.target.limbId && (a.target.jointId === 'head' || a.target.jointId === 'neck'));
    for (const { side, attach } of headLayout(f.heads.layout, f.heads.count)) {
      const limbId = createId();
      heads.push({ id: limbId, template: 'head', side, attach: structuredClone(attach), visible: true, pose: {} });
      for (const a of own) attachments.push({ ...structuredClone(a), id: createId(), target: { jointId: a.target.jointId, limbId } });
    }
  }

  const type = f.type ? BODY_TYPE_MAP.get(f.type) : undefined;
  if (f.type && !type) throw new Error(`Scene body type “${f.type}” does not exist.`);
  return {
    bodyModelId: f.body,
    skin: f.skin ? { ...f.skin } : { ...DEFAULT_SKIN },
    shape: shapeOf(f, type),
    face: f.face ? { ...f.face } : null,
    colours: normaliseColours(f.colours),
    garments: (f.garments ?? []).map((g) => {
      const { id: garmentId, colours, weave } = typeof g === 'string' ? { id: g, colours: null, weave: undefined } : g;
      if (!GARMENT_MAP.has(garmentId)) throw new Error(`Scene garment “${garmentId}” is not in the catalogue.`);
      if (weave && !WEAVE_MAP.has(weave)) throw new Error(`Scene weave “${weave}” is not in the catalogue.`);
      return { id: createId(), garmentId, colours: colours ? { base: colours.base ?? null, border: colours.border ?? null, motif: colours.motif ?? null } : null, weave: weave ?? null };
    }),
    attachments,
    heads,
    scale: f.scale ?? 1,
  };
}

/**
 * The natural arms' armlets and bracelets, worn again by an extra arm on the
 * same side (new ids): every arm of a figure wears the same jewellery.
 */
export function armJewelsFor(attachments: readonly Attachment[], limbId: string, side: Side): Attachment[] {
  return attachments
    .filter((a) => !a.target.limbId && /^(upperArm|forearm)\.(L|R)$/.test(a.target.jointId) && a.target.jointId.endsWith(`.${side}`))
    .map((j) => ({ ...structuredClone(j), id: createId(), target: { jointId: j.target.jointId, limbId } }));
}

/** Extra arms as limbs, with what their hands hold and the natural arms' jewellery. */
export function armsDocument(sceneArms: readonly SceneArm[], body: string, lookAttachments: readonly Attachment[]): { limbs: LimbInstance[]; attachments: Attachment[] } {
  const attachments: Attachment[] = [];
  const perSide = { L: 0, R: 0 };
  const limbs: LimbInstance[] = sceneArms.map((a) => {
    const limbId = createId();
    const k = perSide[a.side]++;
    if (a.item) {
      const held = attachment(a.item, `hand.${a.side}`, body, limbId);
      attachments.push(a.spin ? { ...held, transform: spunInHand(held.transform) } : held);
    }
    attachments.push(...armJewelsFor(lookAttachments, limbId, a.side));
    return {
      id: limbId,
      template: 'arm',
      side: a.side,
      attach: structuredClone(a.attach ?? fanAttach(k)),
      visible: true,
      pose: plainPose({ ...structuredClone(a.pose), ...(a.item ? handFor(a.item, a.side, body) : relaxedHand(a.side)) }),
    };
  });
  return { limbs, attachments };
}

/** A creature of a scene (Phase 14): one of its poses, stood on the floor, in its coat; nothing worn. */
function creatureFigureDocument(f: SceneFigure & { body: string }, id: string): FigureDoc {
  const preset = creaturePosesFor(f.body).find((p) => p.id === f.pose);
  if (!preset) throw new Error(`Scene pose “${f.pose}” is not a pose for a ${f.body}.`);
  const coats = CREATURE_COATS[f.body]!;
  const coat = f.coat ?? coats.default;
  if (!coats.coats[coat]) throw new Error(`Scene coat “${coat}” is not a ${f.body}'s.`);
  const data = f.mirror ? mirrorPoseData(preset.pose) : structuredClone(preset.pose);
  const attachments = (f.trappings ?? []).map((entry): Attachment => {
    const t = typeof entry === 'string' ? { id: entry } : entry;
    const asset = ASSET_MAP.get(t.id);
    if (!asset?.creature?.species.includes(f.body)) throw new Error(`Scene trapping “${t.id}” is not made for a ${f.body}.`);
    return {
      id: createId(),
      assetId: asset.id,
      target: { jointId: `${f.body}.${asset.creature.bone}` },
      transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: 1 },
      visible: true,
      ...(t.colour ? { colour: t.colour } : {}),
      ...(t.metal ? { metal: t.metal } : {}),
    };
  });
  return {
    id,
    name: f.name,
    bodyModelId: f.body,
    skin: { mode: 'coat', coat },
    shape: null,
    face: null,
    colours: null,
    garments: [],
    transform: { position: [...(f.at ?? [0, 0, 0])], rotation: [0, f.turn ?? 0, 0], ...(f.scale && f.scale !== 1 ? { scale: f.scale } : {}) },
    pose: { joints: plainPose(data.joints), hips: creatureGroundedHips(f.body, data.joints) },
    limbs: [],
    attachments,
  };
}

function figureDocument(scene: SceneFigure, id: string): FigureDoc {
  if (scene.body && isCreatureBody(scene.body)) return creatureFigureDocument(scene as SceneFigure & { body: string }, id);
  const f = withCharacter(scene);
  const preset = POSE_PRESET_MAP.get(f.pose);
  if (!preset) throw new Error(`Scene pose “${f.pose}” is not a pose preset.`);
  let data = presetPoseData(preset, f.body);
  let holds = preset.holds ?? [];
  if (f.mirror) {
    data = mirrorPoseData(data);
    holds = holds.map((h) => ({ ...h, side: other(h.side) }));
  }
  const joints: Pose = structuredClone(data.joints);

  const look = lookDocument(f);
  const attachments: Attachment[] = [...look.attachments];
  for (const side of ['L', 'R'] as const) {
    const held = holds.find((h) => h.side === side)?.assetId ?? null;
    const item = f.hands && side in f.hands ? (f.hands[side] ?? null) : held;
    if (!item) continue;
    attachments.push(attachment(item, `hand.${side}`, f.body));
    // A different item than the pose was made for: shape the hand for it.
    if (item !== held) Object.assign(joints, handFor(item, side, f.body));
  }

  const built = armsDocument(f.arms ?? [], f.body, look.attachments);
  attachments.push(...built.attachments);
  const arms = built.limbs;
  const limbs = [...arms, ...look.heads];

  return {
    id,
    name: f.name,
    bodyModelId: f.body,
    skin: look.skin,
    shape: look.shape,
    face: look.face,
    colours: look.colours,
    garments: look.garments,
    transform: {
      position: [...(f.at ?? [0, 0, 0])],
      rotation: [0, f.turn ?? 0, 0],
      ...(look.scale !== 1 ? { scale: look.scale } : {}),
    },
    pose: { joints: plainPose(joints), hips: [...data.hips] },
    limbs: limbs.map((l) => ({ ...l, pose: plainPose(l.pose) })),
    attachments,
  };
}

/** The body type's values, with the template's own slider values on top (a child's proportions). */
function shapeOf(f: FigureLook, type: BodyType | undefined): FigureDoc['shape'] {
  const face = f.faceType ? FACE_TYPE_MAP.get(f.faceType) : undefined;
  if (f.faceType && !face) throw new Error(`Scene face type “${f.faceType}” does not exist.`);
  if (!type && !f.shape && !face && f.vary === undefined) return null;
  // The body type, then the face type (the whole face, as the picker sets it), then the figure's own values; the face
  // varied last.
  const body = type ? bodyTypeValues(type, genderOf(f.body)) : {};
  const values = { ...(face ? withFaceValues(body, face.values) : body), ...f.shape };
  return normaliseShape({ type: type && !f.shape ? type.id : null, values: f.vary === undefined ? values : variedFace(values, f.vary) });
}

/** A new, unsaved project made from a scene template. */
export function sceneDocument(t: SceneTemplate): ProjectDocument {
  const doc = blankProject(t.name);
  const ids = t.figures.map(() => createId());
  doc.figures = t.figures.map((f, i) => figureDocument(f, ids[i]!));
  // Riders: seated on their creature, in their way of sitting's pose, placed on its seat.
  t.figures.forEach((f, i) => {
    if (f.rides === undefined) return;
    const mount = t.figures[f.rides];
    if (!mount?.body || !isCreatureBody(mount.body) || mount.rides !== undefined) throw new Error(`Scene rider “${f.name}” rides no creature.`);
    const way = RIDING_STYLES[f.seat ?? 'astride'];
    const doc_ = doc.figures[i]!;
    const shift = f.at ?? [0, 0, 0];
    doc_.transform = {
      position: way.seat.position.map((v, k) => Math.round((v + shift[k]!) * 1e4) / 1e4) as [number, number, number],
      rotation: [way.seat.rotation[0], way.seat.rotation[1] + (f.turn ?? 0), way.seat.rotation[2]],
      ...(f.scale && f.scale !== 1 ? { scale: f.scale } : {}),
      rides: ids[f.rides]!,
    };
    const joints = ridingPose(f.seat ?? 'astride', mount.body, doc_.bodyModelId);
    doc_.pose = { joints: plainPose(f.mirror ? mirrorPoseData({ joints, hips: [0, 0, 0] }).joints : joints), hips: [0, 0, 0] };
  });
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
    set: t.set ? { ...defaultSceneSet(SET_MAP.get(t.set.id)!), ...t.set } : null,
    links: (t.links ?? []).map((l) => ({
      id: createId(),
      from: ids[l.from]!,
      reach: structuredClone(l.reach),
      to: ids[l.to]!,
      goal: structuredClone(l.goal),
      ...(l.gap ? { gap: l.gap } : {}),
    })),
    crowd: (t.crowd ?? []).map((g, i) => ({
      ...structuredClone(g),
      id: createId(),
      of: g.of.map((k) => ids[k]!),
      seed: g.seed ?? 1000 + i,
      mirror: g.mirror ?? true,
    })),
  };
  if (t.camera) doc.camera = { position: [...t.camera.position], target: [...t.camera.target] };
  return doc;
}

/** Scenes a device can open: a phone shows only single figures (Phase 6 figure limit). */
export function scenesFor(limit: number, templates: readonly SceneTemplate[]): SceneTemplate[] {
  return templates.filter((t) => t.figures.length <= limit);
}
