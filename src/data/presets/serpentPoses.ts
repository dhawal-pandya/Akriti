import { Vector3 } from 'three';
import type { JointRotation, Pose } from '../../types/pose';
import type { P3 } from '../../engine/creatures/creatureRig';
import { byArc, joined, layChain, line, serpentChains, type Centreline } from '../../engine/creatures/serpentPose';
import { COBRA, KALIYA, fanHeads, headIds, rootArc, serpentRadius, BELLY, type SerpentDef } from '../../engine/creatures/serpentRig';
import type { CreaturePosePreset } from './creaturePoses';

/**
 * Serpents' poses (Roadmap 2, Phase 16), made from curves (serpentPose.ts)
 * and stored as ordinary joint values. After photographs of Indian cobras
 * (docs/references/serpents.md): lying in loose curves; coiled, the head
 * resting on the coils; reared, a third of the body upright, the hood spread
 * and facing forward, the head level, the rest in a coil behind. A
 * many-hooded serpent raises its hoods as a canopy, as the sculptors carve
 * Shesha's over Vishnu and Kaliya's under Krishna's feet.
 */

/** A flat spiral on the ground from the root: `r0` out, closing by `pitch` a turn, turning to the serpent's right. */
function coil(def: SerpentDef, r0: number, pitch: number): Centreline {
  const b = pitch / (2 * Math.PI);
  const h = (s: number) => serpentRadius(def, rootArc(def) + s) * BELLY - serpentRadius(def, rootArc(def)) * BELLY;
  const spiral = byArc(
    (phi) => {
      const r = Math.max(r0 * 0.2, r0 - b * phi);
      // Centred to the right of the root, running back (−Z) from it.
      return [-r0 + r * Math.cos(phi), 0, -r * Math.sin(phi)];
    },
    0,
    (r0 / b) * 0.98,
    1200,
  );
  return (s) => {
    const p = spiral(s);
    return [p[0], h(s), p[2]];
  };
}

/** Loose curves on the ground, back from the root: a wave of `amp` across, `wave` long. */
function wave(def: SerpentDef, amp: number, wavelength: number, phase = 0): Centreline {
  const h = (s: number) => serpentRadius(def, rootArc(def) + s) * BELLY - serpentRadius(def, rootArc(def)) * BELLY;
  const c = byArc((u) => [amp * (Math.sin(((u / wavelength) * 2 + phase) * Math.PI) - Math.sin(phase * Math.PI)), 0, -u], 0, def.length * 1.2, 900);
  return (s) => {
    const p = c(s);
    return [p[0], h(s), p[2]];
  };
}

const UP: P3 = [0, 1, 0];
const FWD: P3 = [0, 0, 1];
const unit = (v: P3): P3 => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

/** A step of a path: turn to a direction through a bend of radius `r` (m), or run straight on (m). */
type Step = { to: P3; r: number } | { on: number };

/**
 * A path drawn as a turtle walks: setting off along `from`, each step either
 * bends round to a new direction or runs straight on, so the pieces meet
 * without corners. A run given as `Infinity` takes up what is left of `length`.
 */
function path(from: P3, length: number, steps: readonly Step[]): Centreline {
  let dir = new Vector3(...unit(from));
  const pieces: Array<{ length: number; at: Centreline }> = [];
  const bends = steps.reduce((t, s, i) => {
    if ('on' in s) return t;
    const before = steps.slice(0, i).filter((x): x is { to: P3; r: number } => 'to' in x);
    const d = new Vector3(...unit(before.length ? before[before.length - 1]!.to : from));
    return t + s.r * d.angleTo(new Vector3(...unit(s.to)));
  }, 0);
  const runs = steps.reduce((t, s) => t + ('on' in s && Number.isFinite(s.on) ? s.on : 0), 0);
  for (const s of steps) {
    if ('on' in s) {
      const on = Number.isFinite(s.on) ? s.on : Math.max(0, length - bends - runs);
      pieces.push({ length: on, at: line.straight([dir.x, dir.y, dir.z]) });
      continue;
    }
    const to = new Vector3(...unit(s.to));
    const angle = dir.angleTo(to);
    if (angle > 1e-6) {
      const across = to.clone().addScaledVector(dir, -to.dot(dir)).normalize();
      pieces.push({ length: s.r * angle, at: line.arc([dir.x, dir.y, dir.z], [across.x, across.y, across.z], s.r) });
    }
    dir = to;
  }
  // Past its last piece the path runs straight on.
  pieces.push({ length: 1e3, at: line.straight([dir.x, dir.y, dir.z]) });
  return joined(pieces);
}

/**
 * A neck reared: up from the ground through a bend of radius `bend` (m), straight on leaning `lean` (radians,
 * forward +), then over a bend of radius `nod` to the head, level.
 */
function reared(def: SerpentDef, bend: number, nod: number, lean = 0): Centreline {
  const tilt: P3 = [0, Math.cos(lean), Math.sin(lean)];
  return path(FWD, rootArc(def) - def.head, [{ to: tilt, r: bend }, { on: Infinity }, { to: FWD, r: nod }]);
}

/** A neck lying on the ground ahead, in a gentle curve `bend` to the side. */
function lying(def: SerpentDef, bend: number): Centreline {
  return byArc((u) => [bend * (1 - Math.cos((u / (rootArc(def) * 1.3)) * Math.PI)), 0, u], 0, rootArc(def) * 1.4, 400);
}

/** A fanned head: which pair it is (0 the middle one) and which side (+1 the serpent's left, −1 its right). */
type FanHead = { index: number; side: 1 | -1 | 0 };

/**
 * A fan's shared neck risen straight up from the ground (through a bend of `bend` m), to where its necks part.
 */
function risen(def: SerpentDef, bend: number): Centreline {
  return path(FWD, rootArc(def) - def.head - def.fan!.length, [{ to: UP, r: bend }, { on: Infinity }]);
}

/**
 * A fan's heads raised as a canopy, after the sculptures: from the split each
 * neck turns out across the front, `spread` radians a pair, the outer ones a
 * little behind (`back`) so their hoods overlap like leaves, then bends its
 * head forward and `down` over what stands below; the outer heads look a
 * little outward (`out`).
 */
function canopy(def: SerpentDef, spread: number, back: number, down: number, out: number, nod: number) {
  return (h: FanHead): Centreline => {
    const phi = h.side * h.index * spread;
    const d: P3 = unit([Math.sin(phi), Math.cos(phi), -back * h.index]);
    const face: P3 = unit([Math.sin(phi) * out, -down, 1]);
    return path(UP, def.fan!.length, [{ to: d, r: def.fan!.length * 0.35 }, { on: Infinity }, { to: face, r: nod }]);
  };
}

/** A serpent's pose from its body's and its neck's curves (and, for a fan, each head's), with some joints set by hand over them. */
function serpentPose(def: SerpentDef, body: Centreline, neck: Centreline, extra: Pose = {}, heads?: (h: FanHead) => Centreline): Pose {
  const chains = serpentChains(def);
  const out: Pose = {};
  layChain(def.id, chains.body, body, out);
  if (!def.fan) {
    const head = chains.heads[0]!;
    layChain(def.id, [...chains.neck, ...head.neck, head.head], neck, out);
  } else {
    // The shared neck to the split, then each head's own neck and head from there.
    const turn = layChain(def.id, chains.neck, neck, out);
    if (heads)
      fanHeads(def).forEach((h, i) => {
        const c = chains.heads[i]!;
        layChain(def.id, [...c.neck, c.head], heads({ index: h.index, side: h.side === '.L' ? 1 : h.side === '.R' ? -1 : 0 }), out, turn);
      });
  }
  for (const [k, v] of Object.entries(extra)) out[`${def.id}.${k}`] = v;
  return out;
}

/** The same joint value on every head's jaw (short ids). */
const jaws = (def: SerpentDef, r: JointRotation): Pose => Object.fromEntries(fanHeads(def).map((h) => [headIds(def, h).jaw, r]));

const fold = { x: 0, y: 0, z: 100 };
/** The tongue flicked out. */
const flick = { x: -8, y: 0, z: 100 };
/** The same joint value on every head's tongue (short ids). */
const tongues = (def: SerpentDef, r: JointRotation): Pose => Object.fromEntries(fanHeads(def).map((h) => [headIds(def, h).tongue, r]));
const c = COBRA;
const k = KALIYA;
const grounded = (joints: Pose) => ({ joints, hips: [0, 0, 0] as [number, number, number] });

export const SERPENT_POSES: CreaturePosePreset[] = [
  {
    id: 'cobra-lying',
    body: 'cobra',
    name: 'Lying',
    description: 'At rest on the ground in loose curves, the hood folded against the neck.',
    pose: grounded(serpentPose(c, wave(c, 0.09, 0.62, 0.15), lying(c, -0.05), { 'hood.L': fold, 'hood.R': fold })),
  },
  {
    id: 'cobra-coiled',
    body: 'cobra',
    name: 'Coiled',
    description: 'Lying in a coil, the neck curved round the outside of it, the hood folded.',
    pose: grounded(serpentPose(c, coil(c, 0.17, 0.068), lying(c, -0.12), { 'hood.L': fold, 'hood.R': fold })),
  },
  {
    id: 'cobra-reared',
    body: 'cobra',
    name: 'Reared, hood spread',
    start: true,
    description: 'As a cobra rears: a third of its length upright, the hood spread and facing forward, the head level; the rest of the body in a coil behind.',
    pose: grounded(serpentPose(c, coil(c, 0.17, 0.068), reared(c, 0.075, 0.03), { tongue: flick })),
  },
  {
    id: 'cobra-strike',
    body: 'cobra',
    name: 'Ready to strike',
    description: 'Reared and drawn back, leaning over its coils, the hood spread, the mouth open.',
    pose: grounded(serpentPose(c, coil(c, 0.17, 0.068), reared(c, 0.085, 0.04, -0.25), { ...jaws(c, { x: 30, y: 0, z: 0 }), ...tongues(c, flick) })),
  },
  {
    id: 'kaliya-canopy',
    body: 'kaliya',
    name: 'Hoods raised as a canopy',
    start: true,
    description: 'Risen from his coils, his five hoods raised together like a fan, the middle one highest and in front, every head bent forward over what stands below: the canopy the sculptors carve.',
    pose: grounded(serpentPose(k, coil(k, 0.95, 0.34), risen(k, 0.5), { tongue: flick }, canopy(k, 0.5, 0.12, 0.2, 0.3, 0.3))),
  },
  {
    id: 'kaliya-apart',
    body: 'kaliya',
    name: 'Hoods raised apart',
    description: 'Risen and angry, his heads spread wide apart, each turned its own way, the mouths open.',
    pose: grounded(serpentPose(k, coil(k, 0.95, 0.34), risen(k, 0.45), { ...jaws(k, { x: 28, y: 0, z: 0 }), ...tongues(k, flick) }, canopy(k, 0.62, 0.3, 0.1, 1.1, 0.3))),
  },
  {
    id: 'kaliya-rising',
    body: 'kaliya',
    name: 'Rising from the water',
    description: 'Risen from the pool, his body stretched out behind him in long curves (under the water, in the Kaliya pool), his hoods raised as a canopy.',
    pose: grounded(serpentPose(k, wave(k, 0.45, 3.4, 0.15), risen(k, 0.5), {}, canopy(k, 0.5, 0.12, 0.2, 0.3, 0.3))),
  },
];
