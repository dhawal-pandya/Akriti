import type { EulerOrder } from 'three';
import type { AxisDef, JointFrameDef } from '../rigging/jointFrames';
import type { CreatureBoneDef, P3 } from './creatureRig';

/**
 * Serpents (Roadmap 2, Phase 16): long bodies on a chain of joints.
 *
 * A serpent lies at rest straight along +Z, its belly on the ground, its head
 * forward. Its root is the **neck's base**, the point a cobra rises from
 * (about a third of its length behind the snout): from there one chain runs
 * forward through the neck to the head, the other back through the body to
 * the tip of the tail. A many-hooded naga's neck parts at a split into a fan
 * of necks, each with its own head and jaw, lying fanned out on the ground at
 * rest (raised, they make a canopy).
 *
 * Every serpent is built from a `SerpentDef` by the same functions: its bones
 * here, its skin in serpentBuild.ts, its poses from curves in serpentPose.ts.
 * Sources: docs/references/serpents.md.
 */

export interface SerpentDef {
  /** The body's id (a Body choice). */
  id: string;
  name: string;
  /** Snout to the tip of the tail (m). */
  length: number;
  /** The body's greatest radius (m). */
  girth: number;
  /** Where the neck's base is, as a fraction of the length behind the snout: where it rises from. */
  rise: number;
  /** Segments of the (shared) neck, from the root forward. */
  neck: number;
  /** Segments of the body, from the root back to the tail's tip. */
  body: number;
  /** The head's length (m), snout to the back of the skull. */
  head: number;
  /** The hood: its half-width over the neck (× the neck's radius) and its length (m), starting just behind the head. */
  hood: { width: number; length: number };
  /** Several heads (3, 5, 7…): each its own neck of `segments` over `length` (m), fanned `spread`° apart at rest. */
  fan?: { heads: number; segments: number; length: number; spread: number };
}

/** The Indian cobra, life size (Naja naja: 1–1.5 m, up to 2; heavy-bodied). */
export const COBRA: SerpentDef = {
  id: 'cobra',
  name: 'Cobra',
  length: 1.6,
  girth: 0.03,
  rise: 0.33,
  neck: 14,
  body: 18,
  head: 0.052,
  hood: { width: 3.1, length: 0.16 },
};

/**
 * Kaliya, the many-hooded serpent of the Yamuna's pool (Bhagavata Purana
 * 10.16): five hoods, as art most often shows (the text gives a thousand),
 * each on its own neck from one split. Large, a real serpent for a child to
 * dance on: his middle hood half a metre across.
 */
export const KALIYA: SerpentDef = {
  id: 'kaliya',
  name: 'Kaliya',
  length: 9,
  girth: 0.14,
  rise: 0.3,
  neck: 14,
  body: 22,
  head: 0.3,
  hood: { width: 3, length: 0.9 },
  fan: { heads: 5, segments: 5, length: 1.3, spread: 16 },
};

export const SERPENTS: readonly SerpentDef[] = [COBRA, KALIYA];

/** The radius at a fraction `t` of the length behind the snout, as a fraction of the girth: the neck slimmer, thickest in the middle third, tapering to a fine tail. */
export function serpentProfile(t: number): number {
  const stops: ReadonlyArray<readonly [number, number]> = [
    [0, 0.62],
    [0.18, 0.66],
    [0.45, 1],
    [0.66, 0.97],
    [0.82, 0.66],
    [0.93, 0.3],
    [1, 0.06],
  ];
  if (t <= 0) return stops[0]![1];
  for (let i = 0; i < stops.length - 1; i++) {
    const [a, va] = stops[i]!;
    const [b, vb] = stops[i + 1]!;
    if (t <= b) {
      const u = (t - a) / (b - a);
      return va + (vb - va) * u * u * (3 - 2 * u);
    }
  }
  return stops[stops.length - 1]![1];
}

/** The radius (m) at `s` metres behind the snout. */
export const serpentRadius = (def: SerpentDef, s: number) => def.girth * serpentProfile(s / def.length);

/** The centreline's height over the belly, as a fraction of the radius (the belly is flattened, serpentBuild.ts). */
export const BELLY = 0.92 * 0.82;

/** How far behind the snout the root (the neck's base) is (m). */
export const rootArc = (def: SerpentDef) => def.rise * def.length;

/** The heads, centre first, then pairs out to either side: their ids' suffix and their angle at rest (deg, + to the serpent's left). */
export function fanHeads(def: SerpentDef): Array<{ tag: string; side: '' | '.L' | '.R'; angle: number; index: number }> {
  const n = def.fan?.heads ?? 1;
  const out: Array<{ tag: string; side: '' | '.L' | '.R'; angle: number; index: number }> = [];
  if (n % 2 === 1) out.push({ tag: '', side: '', angle: 0, index: 0 });
  const pairs = Math.floor(n / 2);
  for (let k = 1; k <= pairs; k++) {
    // With an even count there is no centre head: the first pair straddles the middle.
    const angle = (n % 2 === 1 ? k : k - 0.5) * (def.fan?.spread ?? 0);
    out.push({ tag: String(k), side: '.L', angle, index: k });
    out.push({ tag: String(k), side: '.R', angle: -angle, index: k });
  }
  return out;
}

/**
 * Where a fanned head's neck leaves the split, across it (m, + the serpent's
 * left): side by side, as fingers leave a palm, the middle one in the middle.
 */
export function fanBase(def: SerpentDef, h: { side: string; index: number }): number {
  const spacing = serpentRadius(def, def.head + (def.fan?.length ?? 0)) * 0.85;
  return (h.side === '.L' ? 1 : h.side === '.R' ? -1 : 0) * h.index * spacing;
}

/** A head's bone ids (the centre head's plain `head`, `jaw`; a fanned one's `head2.L`, `jaw2.L`, and its own neck `fan2_1.L`…). */
export function headIds(def: SerpentDef, h: { tag: string; side: string }) {
  const segs = def.fan?.segments ?? 0;
  return {
    head: `head${h.tag}${h.side}`,
    jaw: `jaw${h.tag}${h.side}`,
    tongue: `tongue${h.tag}${h.side}`,
    neck: Array.from({ length: segs }, (_, j) => `fan${h.tag || '0'}_${j + 1}${h.side}`),
  };
}

const sideWord = (side: string) => (side === '.L' ? 'Left' : side === '.R' ? 'Right' : '');

/**
 * A serpent's bones at rest, parents first. Every bone's head lies on the
 * body's centreline, raised by the radius there so the belly rests on the
 * ground; `radius` is kept on each bone for grounding without the skin.
 */
export function serpentBones(def: SerpentDef): CreatureBoneDef[] {
  const bones: CreatureBoneDef[] = [];
  const S = rootArc(def);
  const y = (s: number) => serpentRadius(def, s) * BELLY;
  const at = (s: number): P3 => [0, y(s), S - s];
  const fan = def.fan;
  // The root: the whole serpent, on the ground under the neck's base (the creature's origin, as every creature's is:
  // its position is where the pose's grounding puts it).
  bones.push({ id: 'root', label: `Whole ${def.name.toLowerCase()}`, parent: null, head: [0, 0, 0] });

  // The neck, forward from the root: to the back of the head, or to where the necks part.
  const neckEnd = fan ? def.head + fan.length : def.head;
  const neckStep = (S - neckEnd) / def.neck;
  let parent = 'root';
  for (let i = 1; i <= def.neck; i++) {
    const s = S - (i - 1) * neckStep;
    const id = `neck${i}`;
    bones.push({ id, label: i === 1 ? 'Neck’s base' : `Neck ${i}`, parent, head: at(s), radius: y(s) });
    parent = id;
  }
  const lastNeck = parent;

  // The heads: one on the neck, or a fan of necks from its end, each with its own head.
  for (const h of fanHeads(def)) {
    const ids = headIds(def, h);
    const a = (h.angle * Math.PI) / 180;
    const dir: P3 = [Math.sin(a), 0, Math.cos(a)];
    const base: P3 = [fanBase(def, h), y(neckEnd), S - neckEnd];
    // Arc from the split along this head's neck (its `s` measured back from its snout).
    const along = (d: number): P3 => [base[0] + dir[0] * d, y(neckEnd - d), base[2] + dir[2] * d];
    const word = sideWord(h.side);
    const name = h.tag ? `${word} head ${h.tag}` : fan ? 'Middle head' : 'Head';
    let p = lastNeck;
    if (fan) {
      const step = fan.length / fan.segments;
      ids.neck.forEach((id, j) => {
        const d = j * step;
        bones.push({ id, label: `${name}: neck ${j + 1}`, parent: p, head: along(d), radius: y(neckEnd - d) });
        p = id;
      });
    }
    const hd = fan ? fan.length : 0;
    const headAt = along(hd);
    const snout: P3 = [headAt[0] + dir[0] * def.head, headAt[1] - def.girth * 0.08, headAt[2] + dir[2] * def.head];
    bones.push({ id: ids.head, label: name, parent: p, head: headAt, tail: snout, radius: y(def.head) });
    // The jaw hinges low at the back of the head and runs to the chin.
    const hinge: P3 = [headAt[0] + dir[0] * def.head * 0.12, headAt[1] - def.head * 0.2, headAt[2] + dir[2] * def.head * 0.12];
    const chin: P3 = [headAt[0] + dir[0] * def.head * 0.9, headAt[1] - def.head * 0.24, headAt[2] + dir[2] * def.head * 0.9];
    bones.push({ id: ids.jaw, label: `${name}: jaw`, parent: ids.head, head: hinge, tail: chin });
    // The forked tongue, in the mouth's floor at the snout's notch, out through it: drawn in or flicked out.
    const t = tongueAt(def.head);
    const from: P3 = [headAt[0] + dir[0] * t.base, headAt[1] + t.y, headAt[2] + dir[2] * t.base];
    bones.push({ id: ids.tongue, label: `${name}: tongue`, parent: ids.jaw, head: from, tail: [from[0] + dir[0] * t.length, from[1], from[2] + dir[2] * t.length] });
  }

  // The hood's two sides (one head only), hinged at the neck's sides in the hood's middle: they fold in towards the neck and spread.
  if (!fan) {
    const mid = def.head + def.hood.length * 0.45;
    const carrier = neckBoneAt(def, mid);
    const r = serpentRadius(def, mid);
    for (const side of ['L', 'R'] as const) {
      const x = side === 'L' ? 1 : -1;
      bones.push({ id: `hood.${side}`, label: `Hood, ${side === 'L' ? 'left' : 'right'} side`, parent: carrier, head: [x * r, y(mid), S - mid], tail: [x * r * def.hood.width, y(mid), S - mid] });
    }
  }

  // The body, back from the root to the tip of the tail.
  const bodyStep = (def.length - S) / def.body;
  parent = 'root';
  for (let i = 1; i <= def.body; i++) {
    const s = S + (i - 1) * bodyStep;
    const id = `body${i}`;
    const last = i === def.body;
    bones.push({ id, label: i > def.body * 0.72 ? `Tail ${i - Math.floor(def.body * 0.72)}` : `Body ${i}`, parent, head: at(s), ...(last ? { tail: at(def.length) } : {}), radius: y(s) });
    parent = id;
  }
  return bones;
}

/** Where a head's tongue lies (m, in the head's frame): from `base` ahead of the head's back, `y` below its bone, `length` long (out). */
export const tongueAt = (H: number) => ({ base: 0.84 * H, y: -0.05 * H, length: 0.62 * H });

/** The neck bone whose segment holds `s` metres behind the snout (the hood's carrier). */
export function neckBoneAt(def: SerpentDef, s: number): string {
  const S = rootArc(def);
  const neckEnd = def.fan ? def.head + def.fan.length : def.head;
  const step = (S - neckEnd) / def.neck;
  const i = Math.min(def.neck, Math.max(1, Math.floor((S - s) / step) + 1));
  return `neck${i}`;
}

const ax = (label: string, min: number, max: number, sign: 1 | -1 = 1): AxisDef => ({ label, min, max, sign });
const frame = (order: EulerOrder, x: AxisDef, y: AxisDef, z: AxisDef, display: JointFrameDef['display'] = ['x', 'y', 'z']): JointFrameDef => ({ order, x, y, z, selectable: true, display });

/**
 * The joints' frames. The neck and the fanned necks run forward (+Z): about +X
 * they bend down, about +Y to the left. The body runs back (−Z): about +X
 * what lies behind lifts, about +Y it swings to the right. A hood's side turns
 * about the neck's line: about −Z the left side folds down.
 */
const NECK = frame('YXZ', ax('Lower / raise', -55, 55), ax('Turn left / right', -55, 55), ax('Roll left / right', -25, 25, -1));
const BODY = frame('YXZ', ax('Lift / drop', -55, 55), ax('Swing left / right', -60, 60, -1), ax('Roll left / right', -30, 30, -1));
const HEAD = frame('YXZ', ax('Nod down / up', -60, 60), ax('Turn left / right', -45, 45), ax('Tilt left / right', -30, 30, -1));
const JAW = frame('XYZ', ax('Open / close', -2, 40), ax('Side to side', -5, 5), ax('Twist', -5, 5));
const HOOD = frame('ZYX', ax('Tip', -10, 10), ax('Sweep', -10, 10), { ...ax('Folded', 0, 100), squash: 0.3, unit: '%' }, ['z', 'x', 'y']);
const TONGUE = frame('XYZ', ax('Flick down / up', -25, 25), ax('Side to side', -20, 20), { ...ax('Out', 0, 100), squash: 1, squashAt0: 0.02, squashAlong: 'z', unit: '%' }, ['z', 'x', 'y']);

/** The frames of a serpent's joints, by their base name (`neck3`, `body12`, `head2`, `fan2_1`, `hood`). */
export function serpentFrames(def: SerpentDef): Record<string, JointFrameDef> {
  const out: Record<string, JointFrameDef> = {};
  for (const b of serpentBones(def)) {
    if (!b.parent) continue;
    const base = b.id.replace(/\.(L|R)$/, '');
    out[base] = base.startsWith('neck') || base.startsWith('fan') ? NECK : base.startsWith('body') ? BODY : base.startsWith('head') ? HEAD : base.startsWith('jaw') ? JAW : base.startsWith('tongue') ? TONGUE : HOOD;
  }
  return out;
}

/** The joint list's groups: the heads (with the hood), the neck, the body, the tail. */
export function serpentRegions(def: SerpentDef): Array<{ label: string; joints: string[] }> {
  const id = (b: string) => `${def.id}.${b}`;
  const heads = fanHeads(def).flatMap((h) => {
    const ids = headIds(def, h);
    return [ids.head, ids.jaw, ids.tongue, ...ids.neck];
  });
  const tailFrom = Math.floor(def.body * 0.72) + 1;
  return [
    { label: def.fan ? 'Heads' : 'Head & hood', joints: [...heads, ...(def.fan ? [] : ['hood.L', 'hood.R'])].map(id) },
    { label: 'Neck', joints: Array.from({ length: def.neck }, (_, i) => id(`neck${i + 1}`)) },
    { label: 'Body', joints: Array.from({ length: tailFrom - 1 }, (_, i) => id(`body${i + 1}`)) },
    { label: 'Tail', joints: Array.from({ length: def.body - tailFrom + 1 }, (_, i) => id(`body${tailFrom + i}`)) },
  ];
}
