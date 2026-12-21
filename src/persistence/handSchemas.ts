import { z } from 'zod';
import { HAND_JOINT_BASES } from '../data/presets/handShapes';
import { jointRotationSchema } from './schemas';

/**
 * Saved hand configurations ("My hands"), stored in IndexedDB and portable as
 * a JSON file. A hand is side-less (ADR 0008): it applies to any hand.
 */

export const HAND_FORMAT = 'akriti.hands';
export const HAND_VERSION = 1;
export const MAX_HANDS_IN_FILE = 500;

const HAND_BASES = new Set(HAND_JOINT_BASES);

export const handShapeSchema = z
  .record(z.string(), jointRotationSchema)
  .refine((s) => Object.keys(s).every((k) => HAND_BASES.has(k)), { message: 'Hand contains a joint that is not a finger, thumb or wrist joint' });

export const savedHandSchema = z.strictObject({
  id: z.string().min(1).max(100),
  name: z.string().trim().min(1, 'Name is required').max(80),
  shape: handShapeSchema,
  createdAt: z.string().max(40),
});
export type SavedHand = z.infer<typeof savedHandSchema>;

export const handLibraryDocumentSchema = z.strictObject({
  format: z.literal(HAND_FORMAT),
  version: z.literal(HAND_VERSION),
  hands: z.array(savedHandSchema).max(MAX_HANDS_IN_FILE),
});
export type HandLibraryDocument = z.infer<typeof handLibraryDocumentSchema>;

/** Validates a hand-library file, with a readable error for the user. */
export function parseHandLibrary(raw: unknown): HandLibraryDocument {
  const r = raw as { format?: unknown; version?: unknown } | null;
  if (!r || typeof r !== 'object' || r.format !== HAND_FORMAT) throw new Error('This is not an Akriti hands file.');
  if (typeof r.version === 'number' && r.version > HAND_VERSION) throw new Error(`This hands file needs a newer version of Akriti (file version ${r.version}).`);
  const parsed = handLibraryDocumentSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new Error(`The hands file is invalid: ${issue?.path.join('.') || 'file'}: ${issue?.message ?? 'unknown problem'}`);
  }
  return parsed.data;
}
