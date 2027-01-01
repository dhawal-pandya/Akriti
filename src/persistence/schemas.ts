import { z } from 'zod';
import { GROUND_KINDS, SET_DETAILS, SET_HOURS } from '../types/set';
import { SHAPE_PARAM_MAP } from '../data/bodies/shapeParams';
import type { ShapeParamId } from '../types/bodyShape';
import { HAIR_RANGES } from '../data/assets/hairStyles';
import { isCanonicalJointId, limbChainIds } from '../engine/rigging/canonicalRig';
import { hasJointFrame } from '../engine/rigging/jointFrames';
import { CREATURE_RIG_IDS, isCreatureBody, isCreatureJointId, jointSpecies, speciesOfRig } from '../engine/creatures/creatureJoints';
import { ITEM_METALS } from '../types/figure';

/**
 * Zod schemas for everything Akriti reads from outside its own memory:
 * IndexedDB records, imported files and bundled preset data. Documents are
 * plain JSON — never serialised three.js or React objects (docs/DATA_MODEL.md).
 */

export const PROJECT_FORMAT = 'akriti.project';
export const POSE_FORMAT = 'akriti.pose';
export const PROJECT_VERSION = 9;
/**
 * Figures in one project file. The studio adds up to five on a laptop (Phase 6; five since the post-roadmap review), but a gallery
 * piece may hold more (Nataraja with Shivakami, a devotee and Apasmara), and opens whole.
 */
/** A sanity bound on figures in a file: preset scenes have as many as they need (2026-12-27); a user adds up to five. */
export const MAX_FIGURES_IN_FILE = 24;
export const POSE_VERSION = 3;
/**
 * Identifies the joint vocabulary and axis semantics pose values are written
 * in (canonical joint IDs + ADR 0005 joint frames). Any body model mapped onto
 * the canonical rig can use a pose written for this rig.
 */
export const CANONICAL_RIG_ID = 'akriti.canonical.v1';

const finite = (min: number, max: number, what: string) =>
  z
    .number({ error: `${what} must be a number` })
    .min(min, `${what} must be ≥ ${min}`)
    .max(max, `${what} must be ≤ ${max}`);

const angle = finite(-360, 360, 'Angle');

export const jointRotationSchema = z.strictObject({ x: angle, y: angle, z: angle });

export const poseSchema = z.record(
  // The human rig's joints, or a creature's (`horse.neck1`, Phase 14); the figure checks they are its own.
  z.string().refine((id) => (isCanonicalJointId(id) || isCreatureJointId(id)) && hasJointFrame(id), { error: (i) => `Unknown joint "${String(i.input)}"` }),
  jointRotationSchema,
);

const vec3 = (min: number, max: number, what: string) => z.tuple([finite(min, max, what), finite(min, max, what), finite(min, max, what)]);

/** Hips offset from rest, metres. Generous: a figure can't usefully move its hips 3 m from rest. */
export const hipsSchema = vec3(-3, 3, 'Hips offset');

export const poseDataSchema = z.strictObject({
  joints: poseSchema,
  hips: hipsSchema,
});

export const figureTransformSchema = z.strictObject({
  position: vec3(-100, 100, 'Position'),
  rotation: vec3(-360, 360, 'Rotation'),
  /** Uniform figure size (since version 7); absent = 1. */
  scale: finite(0.25, 4, 'Figure scale').optional(),
  /** The creature figure it rides (Phase 14): its placement is then on the creature's seat. */
  rides: z.string().min(1).max(100).optional(),
});

export const cameraStateSchema = z.strictObject({
  position: vec3(-1000, 1000, 'Camera position'),
  target: vec3(-1000, 1000, 'Camera target'),
  /** Since version 7: an orthographic view and its zoom (pixels per metre). */
  projection: z.literal('orthographic').optional(),
  zoom: finite(1, 100000, 'Camera zoom').optional(),
});

const isoDate = z.iso.datetime({ offset: true, error: 'Expected an ISO date-time' });
const id = z.string().min(1).max(100);

/** Sanity limit for files, not a product limit (the app's runtime cap is lower; see ADR 0004). */
export const MAX_LIMBS_IN_FILE = 64;
export const MAX_ATTACHMENTS_IN_FILE = 256;

const side = z.enum(['L', 'R']);

export const limbAttachSchema = z.strictObject({
  parentJoint: z.enum(['spine1', 'spine2', 'spine3']),
  offset: vec3(-1, 1, 'Arm offset'),
  rotation: vec3(-180, 180, 'Arm angle'),
  scale: finite(0.25, 3, 'Arm scale'),
});

/** The joints each kind of limb owns, per side. */
const CHAIN = {
  arm: { L: new Set(limbChainIds('arm', 'L')), R: new Set(limbChainIds('arm', 'R')) },
  head: { L: new Set(limbChainIds('head', 'L')), R: new Set(limbChainIds('head', 'R')) },
};
const limbWord = (l: { template: 'arm' | 'head'; side: 'L' | 'R' }) => (l.template === 'head' ? 'an extra head' : `a ${l.side === 'L' ? 'left' : 'right'} arm`);

export const limbInstanceSchema = z
  .strictObject({
    id,
    /** Since Roadmap 2, Phase 11: 'head' (no version step: older files have arms only). */
    template: z.enum(['arm', 'head']),
    side,
    attach: limbAttachSchema,
    visible: z.boolean(),
    pose: poseSchema,
  })
  .superRefine((limb, ctx) => {
    for (const key of Object.keys(limb.pose)) {
      if (!CHAIN[limb.template][limb.side].has(key)) {
        ctx.addIssue({ code: 'custom', path: ['pose', key], message: `"${key}" is not a joint of ${limbWord(limb)}` });
      }
    }
  });

export const jointRefSchema = z.strictObject({
  // The human rig's joints, or a creature's, for its trappings (`horse.head`, Phase 14).
  jointId: z.string().refine((id) => isCanonicalJointId(id) || isCreatureJointId(id), { error: (i) => `Unknown joint "${String(i.input)}"` }),
  limbId: id.optional(),
});

export const attachmentSchema = z.strictObject({
  id,
  assetId: z.string().min(1).max(100),
  target: jointRefSchema,
  transform: z.strictObject({
    position: vec3(-5, 5, 'Attachment position'),
    rotation: vec3(-360, 360, 'Attachment rotation'),
    scale: finite(0.01, 20, 'Attachment scale'),
  }),
  visible: z.boolean(),
  /** Hair settings (since version 6, hair items only). */
  hair: z
    .strictObject({
      length: finite(HAIR_RANGES.length[0], HAIR_RANGES.length[1], 'Hair length').optional(),
      volume: finite(0, 1, 'Hair volume').optional(),
      curl: finite(0, 1, 'Hair curl').optional(),
      wave: finite(0, 1, 'Hair wave').optional(),
      swing: finite(-1, 1, 'Tail swing').optional(),
      parting: z.enum(['centre', 'left', 'right', 'none']).optional(),
      colour: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Hair colour must be #rrggbb').optional(),
      flyaways: finite(0, 1, 'Flyaways').optional(),
      tie: finite(0, 1, 'Tie height').optional(),
    })
    .optional(),
  /** Gold or silver (since version 9). */
  metal: z.enum(ITEM_METALS).optional(),
  /** A trapping's cloth or leather (Phase 14). */
  colour: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Item colour must be #rrggbb').optional(),
});

/** Wind on hair and flowing items (since version 6). */
export const windSchema = z.strictObject({ direction: finite(0, 360, 'Wind direction'), strength: finite(0, 1, 'Wind strength') });

/** A set (Phase 15): the ground, backdrop, sky and air behind the figures; null, the studio's grey. */
export const sceneSetSchema = z.strictObject({
  id: z.string().min(1).max(60),
  seed: z.number().int().min(0).max(2 ** 31),
  hour: z.enum(SET_HOURS),
  sunFrom: finite(-360, 360, 'Sun direction'),
  ground: z.enum(GROUND_KINDS),
  haze: finite(0, 1, 'Haze'),
  detail: z.enum(SET_DETAILS),
  turn: finite(-180, 180, 'Backdrop turn').default(0),
});

/** Skin colour (since version 4); null = none chosen. */
export const skinColourSchema = z.discriminatedUnion('mode', [
  z.strictObject({ mode: z.literal('natural'), tone: finite(0, 1, 'Skin tone') }),
  z.strictObject({ mode: z.literal('custom'), rgb: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Skin colour must be #rrggbb') }),
  /** A creature's coat by name (Phase 14: the horse's bay, grey…). */
  z.strictObject({ mode: z.literal('coat'), coat: z.string().regex(/^[a-z-]{1,30}$/, 'Unknown coat') }),
]);

/** One face or body colour: #rrggbb, or null (as modelled). */
const bodyColour = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Body colours must be #rrggbb').nullable().default(null);
const bodyColoursSchema = z.strictObject({ eyes: bodyColour, face: bodyColour, lips: bodyColour, lids: bodyColour, hands: bodyColour, feet: bodyColour });

/** A garment worn (Roadmap 2, Phase 10): a catalogue id, its colours and its weave (null: the garment's own). */
const garmentSchema = z.strictObject({
  id,
  garmentId: z.string().min(1).max(100),
  colours: z.strictObject({ base: bodyColour, border: bodyColour, motif: bodyColour }).nullable().default(null),
  // A weave not in this version's catalogue is kept, and the garment shows its own pattern.
  weave: z.string().min(1).max(60).nullable().default(null),
});

/** Body shape (since version 5): slider values on top of the base body; null = the stock body. */
export const bodyShapeSchema = z.strictObject({
  type: z.string().max(60).nullable(),
  values: z.record(z.string(), z.number()).superRefine((values, ctx) => {
    for (const [k, v] of Object.entries(values)) {
      const p = SHAPE_PARAM_MAP.get(k as ShapeParamId);
      if (!p) ctx.addIssue({ code: 'custom', path: [k], message: `Unknown body shape value "${k}"` });
      else if (!Number.isFinite(v) || v < p.min || v > p.max) ctx.addIssue({ code: 'custom', path: [k], message: `${p.label} must be between ${p.min} and ${p.max}` });
    }
  }),
});

export const figureDocumentSchema = z
  .strictObject({
    id,
    /** Shown in the scene outline (since version 7). */
    name: z.string().trim().min(1, 'Figure name is empty').max(60),
    bodyModelId: z.string().min(1).max(100),
    skin: skinColourSchema.nullable(),
    shape: bodyShapeSchema.nullable(),
    /** Face expression (Roadmap 2, Phase 9); null = neutral. */
    face: z.strictObject({ expression: z.enum(['serene', 'smile', 'fierce']), amount: finite(0, 1, 'Expression strength') }).nullable().default(null),
    /** Face and body colours (Roadmap 2, Phase 9.5); null = as modelled. */
    colours: bodyColoursSchema.nullable().default(null),
    /** Garments worn (Roadmap 2, Phase 10), innermost first. */
    garments: z.array(garmentSchema).max(12).default([]),
    transform: figureTransformSchema,
    pose: poseDataSchema,
    limbs: z.array(limbInstanceSchema).max(MAX_LIMBS_IN_FILE),
    attachments: z.array(attachmentSchema).max(MAX_ATTACHMENTS_IN_FILE),
  })
  .superRefine((figure, ctx) => {
    // A pose turns the joints of the figure's own body: a horse's are its species', a human's the human rig's.
    const species = isCreatureBody(figure.bodyModelId) ? figure.bodyModelId : null;
    for (const joint of Object.keys(figure.pose.joints))
      if (jointSpecies(joint) !== species) ctx.addIssue({ code: 'custom', path: ['pose', 'joints', joint], message: `"${joint}" is not a joint of this body` });
    // Every reference must resolve: unique ids, attachment targets exist.
    const limbIds = new Set<string>();
    figure.limbs.forEach((l, i) => {
      if (limbIds.has(l.id)) ctx.addIssue({ code: 'custom', path: ['limbs', i, 'id'], message: 'Duplicate limb id' });
      limbIds.add(l.id);
    });
    const attachmentIds = new Set<string>();
    figure.attachments.forEach((a, i) => {
      if (attachmentIds.has(a.id)) ctx.addIssue({ code: 'custom', path: ['attachments', i, 'id'], message: 'Duplicate attachment id' });
      attachmentIds.add(a.id);
      const limb = a.target.limbId ? figure.limbs.find((l) => l.id === a.target.limbId) : undefined;
      if (jointSpecies(a.target.jointId) !== species) {
        // A creature wears its trappings on its own bones; a person on the human rig's.
        ctx.addIssue({ code: 'custom', path: ['attachments', i, 'target'], message: `"${a.target.jointId}" is not a joint of this body` });
      } else if (a.target.limbId && !limb) {
        ctx.addIssue({ code: 'custom', path: ['attachments', i, 'target'], message: 'Attached to an arm or head that does not exist' });
      } else if (limb && !CHAIN[limb.template][limb.side].has(a.target.jointId)) {
        ctx.addIssue({ code: 'custom', path: ['attachments', i, 'target'], message: `"${a.target.jointId}" is not a joint of ${limbWord(limb)}` });
      }
    });
  });

export const sceneObjectSchema = z.strictObject({
  id,
  assetId: z.string().min(1).max(100),
  transform: z.strictObject({
    position: vec3(-50, 50, 'Object position'),
    rotation: vec3(-360, 360, 'Object rotation'),
    scale: finite(0.01, 20, 'Object scale'),
  }),
  visible: z.boolean(),
  metal: z.enum(ITEM_METALS).optional(),
});

const pointName = z.string().min(1).max(40);
/** A contact between figures (Phase 6.5, types/link.ts). */
export const figureLinkSchema = z.strictObject({
  id,
  from: id,
  reach: z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('palm'), side }),
    z.strictObject({ kind: z.literal('item'), side, point: pointName }),
    z.strictObject({ kind: z.literal('sole'), side }),
  ]),
  to: id,
  goal: z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('skin'), joint: z.string().min(1).max(40), dir: vec3(-1, 1, 'Contact direction') }),
    z.strictObject({ kind: z.literal('palm'), side }),
    z.strictObject({ kind: z.literal('item'), side, point: pointName }),
  ]),
  gap: finite(0, 0.2, 'Contact gap').optional(),
});

/** A crowd of light copies (Roadmap 2, Phase 15.9). */
export const crowdGroupSchema = z.strictObject({
  id: z.string().min(1).max(100),
  name: z.string().max(80),
  of: z.array(z.string().min(1).max(100)).min(1).max(MAX_FIGURES_IN_FILE),
  at: z.tuple([finite(-200, 200, 'Crowd position'), finite(-200, 200, 'Crowd position')]),
  width: finite(0.5, 200, 'Crowd width'),
  depth: finite(0.5, 200, 'Crowd depth'),
  facing: finite(-360, 360, 'Crowd facing'),
  spread: finite(0, 180, 'Crowd spread'),
  count: z.number().int().min(0).max(120),
  seed: z.number().int().min(0).max(2 ** 31),
  mirror: z.boolean(),
});

export const sceneDocumentSchema = z.strictObject({
  showGrid: z.boolean(),
  materialMode: z.enum(['clay', 'textured']),
  /** Items standing in the scene on their own (since version 3). */
  objects: z.array(sceneObjectSchema).max(MAX_ATTACHMENTS_IN_FILE),
  /** Wind (since version 6). */
  wind: windSchema,
  /** Scene look (since version 7). */
  lighting: z.strictObject({
    preset: z.enum(['studio', 'soft', 'dramatic', 'rim', 'warm', 'pandal', 'sun', 'top', 'flat']),
    intensity: finite(0.4, 1.6, 'Light intensity'),
  }),
  background: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Background must be #rrggbb').nullable(),
  floor: z.enum(['shadow', 'solid', 'none']),
  /** The whole composition as it is, or as a bronze or stone murti (Phase 9). */
  finish: z.enum(['natural', 'bronze', 'stone']).default('natural'),
  /** Contacts between figures (Phase 6.5); absent in older files. */
  links: z.array(figureLinkSchema).max(32).default([]),
  /** The set behind the figures (Phase 15); null or absent, the studio's grey. */
  set: sceneSetSchema.nullable().default(null),
  /** Crowds of light copies (Phase 15.9); absent in older files. */
  crowd: z.array(crowdGroupSchema).max(8).default([]),
});

export const projectDocumentSchema = z.strictObject({
  format: z.literal(PROJECT_FORMAT),
  version: z.literal(PROJECT_VERSION),
  id,
  name: z.string().trim().min(1, 'Project name is empty').max(200),
  createdAt: isoDate,
  updatedAt: isoDate,
  figures: z.array(figureDocumentSchema).min(1, 'A project needs a figure').max(MAX_FIGURES_IN_FILE, `A project holds up to ${MAX_FIGURES_IN_FILE} figures`),
  scene: sceneDocumentSchema,
  camera: cameraStateSchema,
}).superRefine((doc, ctx) => {
  // Figures have their own ids.
  const figureIds = new Set<string>();
  doc.figures.forEach((f, i) => {
    if (figureIds.has(f.id)) ctx.addIssue({ code: 'custom', path: ['figures', i, 'id'], message: 'Duplicate figure id' });
    figureIds.add(f.id);
  });
  // Items keep their id when detached / re-attached: ids are unique across all figures and the scene.
  const seen = new Set<string>();
  doc.figures.forEach((f, fi) =>
    f.attachments.forEach((a, ai) => {
      if (seen.has(a.id)) ctx.addIssue({ code: 'custom', path: ['figures', fi, 'attachments', ai, 'id'], message: 'Duplicate item id' });
      seen.add(a.id);
    }),
  );
  doc.scene.objects.forEach((o, i) => {
    if (seen.has(o.id)) ctx.addIssue({ code: 'custom', path: ['scene', 'objects', i, 'id'], message: 'Duplicate item id' });
    seen.add(o.id);
  });
  // Contacts join figures of this project.
  doc.scene.links.forEach((l, i) => {
    if (!figureIds.has(l.from) || !figureIds.has(l.to)) ctx.addIssue({ code: 'custom', path: ['scene', 'links', i], message: 'A contact names a figure that is not in the project' });
  });
  // A crowd copies figures of this project.
  doc.scene.crowd.forEach((g, i) => {
    if (g.of.some((id) => !figureIds.has(id))) ctx.addIssue({ code: 'custom', path: ['scene', 'crowd', i], message: 'A crowd copies a figure that is not in the project' });
  });
  // A rider is a person on a creature of this project; nobody rides a rider.
  doc.figures.forEach((f, i) => {
    const rides = f.transform.rides;
    if (rides === undefined) return;
    const mount = doc.figures.find((m) => m.id === rides);
    const path = ['figures', i, 'transform', 'rides'];
    if (!mount) ctx.addIssue({ code: 'custom', path, message: 'Rides a figure that is not in the project' });
    else if (!isCreatureBody(mount.bodyModelId) || mount.transform.rides !== undefined) ctx.addIssue({ code: 'custom', path, message: 'Rides a figure that is not a creature' });
    else if (isCreatureBody(f.bodyModelId)) ctx.addIssue({ code: 'custom', path, message: 'A creature cannot ride' });
  });
});

const digit = z.enum(['thumb', 'index', 'middle', 'ring', 'pinky']);
const touched = z.array(id).min(1).max(8);
/** What a pose makes touch (types/contact.ts), re-established on the body it is applied to. */
export const contactSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('palms') }),
  z.strictObject({ kind: z.literal('palm-on'), side, on: touched }),
  z.strictObject({ kind: z.literal('sole-on'), side, on: touched }),
  z.strictObject({ kind: z.literal('tips'), side, a: digit, b: digit }),
  z.strictObject({ kind: z.literal('foot-flat'), side }),
  z.strictObject({ kind: z.literal('knee-down'), side }),
  z.strictObject({ kind: z.literal('forearm-down'), side }),
]);

export const poseDocumentSchema = z.strictObject({
  format: z.literal(POSE_FORMAT),
  version: z.literal(POSE_VERSION),
  /** The human rig, or a creature's (`akriti.horse.v1`, Phase 14): its joints are that body's. */
  rig: z.string().refine((rig) => rig === CANONICAL_RIG_ID || CREATURE_RIG_IDS.includes(rig), { error: 'This pose was written for a different rig' }),
  name: z.string().max(200).optional(),
  /** Body model the pose was made on (informational — poses apply to any canonical body). */
  sourceBodyModelId: z.string().max(100).optional(),
  pose: poseDataSchema,
  /** Poses of additional arms, by limb id; applied to arms with the same id. */
  limbPoses: z.record(id, poseSchema).optional(),
  /** v3: what the pose made touch on its source body, re-established on the body it is applied to. */
  contacts: z.array(contactSchema).max(32).optional(),
  /** v3: the figure stood on the floor (applied grounded). */
  grounded: z.boolean().optional(),
}).superRefine((doc, ctx) => {
  // A pose's joints are its rig's: a horse's for a horse's rig, the human rig's otherwise.
  const species = speciesOfRig(doc.rig);
  for (const joint of Object.keys(doc.pose.joints))
    if (jointSpecies(joint) !== species) ctx.addIssue({ code: 'custom', path: ['pose', 'joints', joint], message: `"${joint}" is not a joint of this pose's rig` });
});

export type ProjectDocument = z.infer<typeof projectDocumentSchema>;
export type FigureDocument = z.infer<typeof figureDocumentSchema>;
export type PoseDocument = z.infer<typeof poseDocumentSchema>;

/** Readable one-line-per-issue message for showing to users. */
export function describeIssues(error: z.ZodError, max = 4): string {
  const lines = error.issues.slice(0, max).map((i) => {
    const path = i.path.length ? `${i.path.join('.')}: ` : '';
    return `${path}${i.message}`;
  });
  if (error.issues.length > max) lines.push(`…and ${error.issues.length - max} more`);
  return lines.join('\n');
}
