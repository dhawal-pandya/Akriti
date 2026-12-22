import { z } from 'zod';
import { bodyShapeSchema } from './schemas';

/**
 * Saved body shapes ("My bodies", Phase 5.5), stored in IndexedDB and
 * portable as an `akriti.bodies` JSON file. A saved body is only slider
 * values: it applies to either base body.
 */

export const BODY_FORMAT = 'akriti.bodies';
export const BODY_VERSION = 1;
export const MAX_BODIES_IN_FILE = 500;

export const savedBodySchema = z.strictObject({
  id: z.string().min(1).max(100),
  name: z.string().trim().min(1, 'Name is required').max(80),
  shape: bodyShapeSchema,
  createdAt: z.string().max(40),
});
export type SavedBody = z.infer<typeof savedBodySchema>;

export const bodyLibraryDocumentSchema = z.strictObject({
  format: z.literal(BODY_FORMAT),
  version: z.literal(BODY_VERSION),
  bodies: z.array(savedBodySchema).max(MAX_BODIES_IN_FILE),
});
export type BodyLibraryDocument = z.infer<typeof bodyLibraryDocumentSchema>;

/** Validates a body-library file, with a readable error for the user. */
export function parseBodyLibrary(raw: unknown): BodyLibraryDocument {
  const r = raw as { format?: unknown; version?: unknown } | null;
  if (!r || typeof r !== 'object' || r.format !== BODY_FORMAT) throw new Error('This is not an Akriti bodies file.');
  if (typeof r.version === 'number' && r.version > BODY_VERSION) throw new Error(`This bodies file needs a newer version of Akriti (file version ${r.version}).`);
  const parsed = bodyLibraryDocumentSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new Error(`The bodies file is invalid: ${issue?.path.join('.') || 'file'}: ${issue?.message ?? 'unknown problem'}`);
  }
  return parsed.data;
}
