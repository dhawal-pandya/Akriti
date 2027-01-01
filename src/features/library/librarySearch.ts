import { ASSETS, standsAlone, type AssetDef } from '../../data/assets/catalogue';
import { CHARACTERS } from '../../data/characters/characters';
import { MUDRAS } from '../../data/mudras/mudras';
import { POSE_CATEGORIES, POSE_PRESETS } from '../../data/presets/poses';
import type { SceneTemplate } from '../../data/scenes/sceneTemplates';
import { creaturePosesFor } from '../../data/presets/creaturePoses';
import { getCreatureBody, isCreatureBody } from '../../engine/creatures/creatureJoints';

/** What a search result is, and so what tapping it does. */
export type LibraryKind = 'pose' | 'gesture' | 'item' | 'body' | 'character' | 'scene';

export interface LibraryResult {
  kind: LibraryKind;
  id: string;
  name: string;
  /** A short line under the name: where it comes from in the library. */
  note: string;
}

/** The groups the results are shown in, in this order. */
export const LIBRARY_GROUPS: { kind: LibraryKind; label: string }[] = [
  { kind: 'pose', label: 'Poses' },
  { kind: 'gesture', label: 'Hands' },
  { kind: 'item', label: 'Items' },
  { kind: 'body', label: 'Hair and face' },
  { kind: 'character', label: 'Characters' },
  { kind: 'scene', label: 'Scenes' },
];

const norm = (t: string) => t.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const GESTURE_GROUP: Record<string, string> = { mudra: 'Mudra', hasta: 'Hasta (Abhinaya Darpana)', basic: 'Hand shape' };
/** Hair, facial hair and marks are chosen in Body; every other item in Items. */
const ON_BODY = new Set(['hair', 'facial-hair', 'markings']);
const firstLine = (text: string) => text.split(/[:.]/)[0]!.trim();

interface Entry extends LibraryResult {
  /** The name, normalised (matches there rank first). */
  title: string;
  /** Everything a query can match. */
  hay: string;
}

function entries(scenes: readonly SceneTemplate[], bodyModelId?: string): Entry[] {
  const out: Entry[] = [];
  const add = (r: LibraryResult, extra: (string | undefined)[]) =>
    out.push({ ...r, title: norm(r.name), hay: norm([r.name, r.note, ...extra].filter(Boolean).join(' ')) });
  // A creature (Phase 14) finds its own poses, scenery, characters (it becomes one) and scenes; nothing it can't use.
  const creature = bodyModelId !== undefined && isCreatureBody(bodyModelId);
  if (creature) for (const p of creaturePosesFor(bodyModelId)) add({ kind: 'pose', id: p.id, name: p.name, note: getCreatureBody(bodyModelId)?.name ?? '' }, [p.description, p.id]);
  else
    for (const p of POSE_PRESETS) {
      const category = POSE_CATEGORIES.find((c) => c.id === p.category)?.label ?? p.category;
      add({ kind: 'pose', id: p.id, name: p.name, note: category }, [p.description, p.id]);
    }
  if (!creature) for (const m of MUDRAS) add({ kind: 'gesture', id: m.id, name: m.name, note: GESTURE_GROUP[m.group] ?? m.group }, [m.sanskrit, m.description, m.id]);
  for (const a of ASSETS as readonly AssetDef[]) {
    if (creature && !standsAlone(a)) continue;
    const body = ON_BODY.has(a.category);
    add({ kind: body ? 'body' : 'item', id: a.id, name: a.name, note: firstLine(a.description) }, [a.description, a.category, a.id, ...(a.tags ?? [])]);
  }
  for (const c of CHARACTERS) add({ kind: 'character', id: c.id, name: c.name, note: firstLine(c.description) }, [c.description, c.class]);
  for (const s of scenes) add({ kind: 'scene', id: s.id, name: s.name, note: `${s.figures.length === 1 ? '1 figure' : `${s.figures.length} figures`}` }, [s.description, s.kind]);
  return out;
}

/**
 * One search across the library (post-roadmap review #10): poses, hand
 * gestures, items, hair and faces, characters and scenes. Every word must
 * match (names, descriptions, Sanskrit names, tags); names that start with the
 * query come first, then other name matches, then the rest. Accents and case
 * are ignored ("namaste" finds Añjali's “Namaste”).
 */
export function searchLibrary(query: string, scenes: readonly SceneTemplate[], bodyModelId?: string): LibraryResult[] {
  const q = norm(query).trim();
  const words = q.split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const rank = (e: Entry) => (e.title.startsWith(q) ? 0 : words.every((w) => e.title.includes(w)) ? 1 : 2);
  const found = entries(scenes, bodyModelId)
    .filter((e) => words.every((w) => e.hay.includes(w)))
    .map((e, i) => ({ e, r: rank(e), i }))
    .sort((a, b) => a.r - b.r || a.i - b.i);
  return found.map(({ e }) => ({ kind: e.kind, id: e.id, name: e.name, note: e.note }));
}
