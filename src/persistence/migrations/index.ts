import { getBodyModel } from '../../data/models/bodyModels';
import {
  describeIssues,
  POSE_FORMAT,
  POSE_VERSION,
  poseDocumentSchema,
  PROJECT_FORMAT,
  PROJECT_VERSION,
  projectDocumentSchema,
  type PoseDocument,
  type ProjectDocument,
} from '../schemas';
import { repairProject } from './repair';

/**
 * Reading documents from storage or files: format check → version migration →
 * schema validation → asset check. Every failure is a DocumentError with a
 * message fit to show the user; nothing here throws anything else.
 */

export type DocumentErrorKind = 'not-json' | 'wrong-format' | 'newer-version' | 'invalid' | 'missing-asset' | 'too-large';

export class DocumentError extends Error {
  constructor(
    readonly kind: DocumentErrorKind,
    message: string,
  ) {
    super(message);
    this.name = 'DocumentError';
  }
}

export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

export function parseJsonText(text: string): unknown {
  if (text.length > MAX_IMPORT_BYTES) throw new DocumentError('too-large', 'The file is too large to be an Akriti document.');
  try {
    return JSON.parse(text);
  } catch {
    throw new DocumentError('not-json', 'The file is not valid JSON — it may be corrupted or not an Akriti file.');
  }
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Upgrades older project documents step by step to PROJECT_VERSION. Version 1
 * is the first persisted format, so there are no steps yet; each future
 * version adds `MIGRATIONS[n]` converting n → n+1.
 */
const PROJECT_MIGRATIONS: Record<number, (doc: Record<string, unknown>) => Record<string, unknown>> = {
  // v1 → v2: figures gain additional limbs and attachments (none in v1 files).
  1: (doc) => ({
    ...doc,
    version: 2,
    figures: Array.isArray(doc.figures)
      ? doc.figures.map((f) => (isObject(f) ? { ...f, limbs: f.limbs ?? [], attachments: f.attachments ?? [] } : f))
      : doc.figures,
  }),
  // v2 → v3: the scene gains independently placed objects (none in v2 files).
  2: (doc) => ({ ...doc, version: 3, scene: isObject(doc.scene) ? { ...doc.scene, objects: doc.scene.objects ?? [] } : doc.scene }),
  // v3 → v4: figures gain a skin colour (none chosen in v3 files).
  3: (doc) => ({
    ...doc,
    version: 4,
    figures: Array.isArray(doc.figures) ? doc.figures.map((f) => (isObject(f) ? { ...f, skin: f.skin ?? null } : f)) : doc.figures,
  }),
  // v4 → v5: figures gain a body shape (the stock body in v4 files).
  4: (doc) => ({
    ...doc,
    version: 5,
    figures: Array.isArray(doc.figures) ? doc.figures.map((f) => (isObject(f) ? { ...f, shape: f.shape ?? null } : f)) : doc.figures,
  }),
  // v5 → v6: the scene gains wind (still air in v5 files); hair settings are optional.
  5: (doc) => ({ ...doc, version: 6, scene: isObject(doc.scene) ? { ...doc.scene, wind: doc.scene.wind ?? { direction: 90, strength: 0 } } : doc.scene }),
  // v6 → v7 (Phase 6): figures gain names; the scene gains lighting, background and floor (the v6 look).
  6: (doc) => ({
    ...doc,
    version: 7,
    figures: Array.isArray(doc.figures) ? doc.figures.map((f, i) => (isObject(f) ? { ...f, name: f.name ?? `Figure ${i + 1}` } : f)) : doc.figures,
    scene: isObject(doc.scene)
      ? { ...doc.scene, lighting: doc.scene.lighting ?? { preset: 'studio', intensity: 1 }, background: doc.scene.background ?? null, floor: doc.scene.floor ?? 'shadow' }
      : doc.scene,
  }),
  // v7 → v8 (Roadmap 2, Phase 10): figures gain garments (none in v7 files).
  7: (doc) => ({
    ...doc,
    version: 8,
    figures: Array.isArray(doc.figures) ? doc.figures.map((f) => (isObject(f) ? { ...f, garments: f.garments ?? [] } : f)) : doc.figures,
  }),
  // v8 → v9 (Roadmap 2, Phase 11): extra limbs may be heads, items may be silver; v8 files have neither.
  8: (doc) => ({ ...doc, version: 9 }),
};

/** v1 pose files are v2 files without additional-arm poses. */
const POSE_MIGRATIONS: Record<number, (doc: Record<string, unknown>) => Record<string, unknown>> = {
  1: (doc) => ({ ...doc, version: 2 }),
  // v3 adds optional contacts and grounding (Phase 5.5): older files have none.
  2: (doc) => ({ ...doc, version: 3 }),
};

function checkEnvelope(raw: unknown, format: string, current: number, noun: string): Record<string, unknown> {
  if (!isObject(raw) || typeof raw.format !== 'string') {
    throw new DocumentError('wrong-format', `This is not an Akriti ${noun} file.`);
  }
  if (raw.format !== format) {
    const other = raw.format === PROJECT_FORMAT ? 'a project' : raw.format === POSE_FORMAT ? 'a pose' : 'a different kind of';
    throw new DocumentError('wrong-format', `This file is ${other} file, not ${noun === 'project' ? 'a project' : 'a pose'}.`);
  }
  const version = raw.version;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw new DocumentError('invalid', `The ${noun} file has no valid version number.`);
  }
  if (version > current) {
    throw new DocumentError('newer-version', `This ${noun} was saved by a newer version of Akriti (format ${version}; this app reads up to ${current}). Update Akriti to open it.`);
  }
  return raw;
}

function upgradeProject(raw: unknown): Record<string, unknown> {
  let doc = checkEnvelope(raw, PROJECT_FORMAT, PROJECT_VERSION, 'project');
  for (let v = doc.version as number; v < PROJECT_VERSION; v++) {
    const step = PROJECT_MIGRATIONS[v];
    if (!step) throw new DocumentError('invalid', `No upgrade path from project format ${v}.`);
    doc = step(doc);
  }
  return doc;
}

/**
 * Reads a project file being imported: as parseProjectDocument, after
 * repairing broken references (repair.ts). `repairs` says what was changed.
 */
export function readProjectFile(raw: unknown): { doc: ProjectDocument; repairs: string[] } {
  const doc = structuredClone(upgradeProject(raw));
  const repairs = repairProject(doc);
  return { doc: validateProject(doc), repairs };
}

export function parseProjectDocument(raw: unknown): ProjectDocument {
  return validateProject(upgradeProject(raw));
}

function validateProject(doc: Record<string, unknown>): ProjectDocument {
  const result = projectDocumentSchema.safeParse(doc);
  if (!result.success) throw new DocumentError('invalid', `The project file is damaged or invalid:\n${describeIssues(result.error)}`);
  for (const figure of result.data.figures) {
    if (!getBodyModel(figure.bodyModelId)) {
      throw new DocumentError('missing-asset', `The project uses a body model ("${figure.bodyModelId}") that this version of Akriti doesn't include.`);
    }
  }
  return result.data;
}

export function parsePoseDocument(raw: unknown): PoseDocument {
  let doc = checkEnvelope(raw, POSE_FORMAT, POSE_VERSION, 'pose');
  for (let v = doc.version as number; v < POSE_VERSION; v++) {
    const step = POSE_MIGRATIONS[v];
    if (!step) throw new DocumentError('invalid', `No upgrade path from pose format ${v}.`);
    doc = step(doc);
  }
  const result = poseDocumentSchema.safeParse(doc);
  if (!result.success) throw new DocumentError('invalid', `The pose file is damaged or invalid:\n${describeIssues(result.error)}`);
  return result.data;
}
