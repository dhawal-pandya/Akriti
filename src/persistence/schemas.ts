import { z } from 'zod';
import { isCanonicalJointId } from '../engine/rigging/canonicalRig';
import { hasJointFrame } from '../engine/rigging/jointFrames';

/**
 * Zod schemas for everything Akriti reads from outside its own memory:
 * IndexedDB records, imported files and bundled preset data. Documents are
 * plain JSON — never serialised three.js or React objects (docs/DATA_MODEL.md).
 */

export const PROJECT_FORMAT = 'akriti.project';
export const POSE_FORMAT = 'akriti.pose';
export const PROJECT_VERSION = 1;
export const POSE_VERSION = 1;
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
  z.string().refine((id) => isCanonicalJointId(id) && hasJointFrame(id), { error: (i) => `Unknown joint "${String(i.input)}"` }),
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
});

export const cameraStateSchema = z.strictObject({
  position: vec3(-1000, 1000, 'Camera position'),
  target: vec3(-1000, 1000, 'Camera target'),
});

const isoDate = z.iso.datetime({ offset: true, error: 'Expected an ISO date-time' });
const id = z.string().min(1).max(100);

export const figureDocumentSchema = z.strictObject({
  id,
  bodyModelId: z.string().min(1).max(100),
  transform: figureTransformSchema,
  pose: poseDataSchema,
});

export const sceneDocumentSchema = z.strictObject({
  showGrid: z.boolean(),
  materialMode: z.enum(['clay', 'textured']),
});

export const projectDocumentSchema = z.strictObject({
  format: z.literal(PROJECT_FORMAT),
  version: z.literal(PROJECT_VERSION),
  id,
  name: z.string().trim().min(1, 'Project name is empty').max(200),
  createdAt: isoDate,
  updatedAt: isoDate,
  // One figure until Phase 6 (multi-figure); the array keeps the format stable.
  figures: z.array(figureDocumentSchema).min(1, 'A project needs a figure').max(1, 'This version of Akriti supports one figure per project'),
  scene: sceneDocumentSchema,
  camera: cameraStateSchema,
});

export const poseDocumentSchema = z.strictObject({
  format: z.literal(POSE_FORMAT),
  version: z.literal(POSE_VERSION),
  rig: z.literal(CANONICAL_RIG_ID, { error: 'This pose was written for a different rig' }),
  name: z.string().max(200).optional(),
  /** Body model the pose was made on (informational — poses apply to any canonical body). */
  sourceBodyModelId: z.string().max(100).optional(),
  pose: poseDataSchema,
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
