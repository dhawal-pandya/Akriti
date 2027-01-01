import type { Pose } from '../../types/pose';
import type { P3 } from '../../engine/creatures/creatureRig';
import { byArc, joined, layChain, line, serpentChains, type Centreline } from '../../engine/creatures/serpentPose';
import { COBRA, rootArc, serpentRadius, BELLY, type SerpentDef } from '../../engine/creatures/serpentRig';
import type { CreaturePosePreset } from './creaturePoses';

/**
 * Serpents' poses (Roadmap 2, Phase 16), made from curves (serpentPose.ts)
 * and stored as ordinary joint values. After photographs of Indian cobras
 * (docs/references/serpents.md): lying in loose curves; coiled, the head
 * resting on the coils; reared, a third of the body upright, the hood spread
 * and facing forward, the head level, the rest in a coil behind.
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

/**
 * A neck reared: up from the ground through a bend of radius `bend` (m), straight on leaning `lean` (radians,
 * forward +), then over a bend of radius `nod` to the head, level. Each bend turns just as far as it must to meet
 * the next piece, so the curve has no corners.
 */
function reared(def: SerpentDef, bend: number, nod: number, lean = 0): Centreline {
  const neck = rootArc(def) - def.head;
  const turn = Math.PI / 2 - lean;
  const upright = Math.max(0, neck - bend * turn - nod * turn);
  const tilt: P3 = [0, Math.cos(lean), Math.sin(lean)];
  const over: P3 = [0, -Math.sin(lean), Math.cos(lean)];
  return joined([
    { length: bend * turn, at: line.arc(FWD, UP, bend) },
    { length: upright, at: line.straight(tilt) },
    { length: nod * turn, at: line.arc(tilt, over, nod) },
    { length: def.head * 2, at: line.straight(FWD) },
  ]);
}

/** A neck lying on the ground ahead, in a gentle curve `bend` to the side. */
function lying(def: SerpentDef, bend: number): Centreline {
  return byArc((u) => [bend * (1 - Math.cos((u / (rootArc(def) * 1.3)) * Math.PI)), 0, u], 0, rootArc(def) * 1.4, 400);
}


/** A serpent's pose from its body's and its neck's curves, with some joints set by hand over them. */
function serpentPose(def: SerpentDef, body: Centreline, neck: Centreline, extra: Pose = {}): Pose {
  const chains = serpentChains(def);
  const out: Pose = {};
  layChain(def.id, chains.body, body, out);
  const head = chains.heads[0]!;
  layChain(def.id, [...chains.neck, ...head.neck, head.head], neck, out);
  for (const [k, v] of Object.entries(extra)) out[`${def.id}.${k}`] = v;
  return out;
}

const fold = { x: 0, y: 0, z: 100 };
const c = COBRA;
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
    pose: grounded(serpentPose(c, coil(c, 0.17, 0.068), reared(c, 0.075, 0.03))),
  },
  {
    id: 'cobra-strike',
    body: 'cobra',
    name: 'Ready to strike',
    description: 'Reared and drawn back, leaning over its coils, the hood spread, the mouth open.',
    pose: grounded(serpentPose(c, coil(c, 0.17, 0.068), reared(c, 0.085, 0.04, -0.25), { jaw: { x: 30, y: 0, z: 0 } })),
  },
];

