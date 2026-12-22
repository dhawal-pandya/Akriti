import { BoxGeometry, ConeGeometry, CylinderGeometry, Group, Quaternion, SphereGeometry, Vector3, type Group as GroupT } from 'three';
import { GARLAND_KINDS, garlandPath, type GarlandKind } from '../../data/assets/garlandFits';
import { ASSET_MATERIALS as M, DEG, group, part, spaced, tube } from './assetKit';

/**
 * Ornaments worn on the chest (Phase 5): garlands and necklaces whose paths
 * were draped on the wearer's body (`garlandFits.ts`, one path per body). They are
 * built in the chest joint's frame: origin at `spine3`, figure axes.
 *
 * Garlands are static shapes: they follow the chest as it moves but do not
 * drape or collide with the arms and legs.
 */

/** Beads (or any repeated object) along a loop, each turned to follow it. */
function threaded(points: [number, number, number][], spacing: number, make: (i: number) => GroupT | ReturnType<typeof part>, from = 0, to = 1) {
  const g = new Group();
  const up = new Vector3(0, 1, 0);
  spaced(points, spacing, true).forEach(({ at, tangent }, i, all) => {
    const u = i / all.length;
    if (u < from || u > to) return;
    const o = make(i);
    o.position.copy(at);
    o.quaternion.copy(new Quaternion().setFromUnitVectors(up, tangent));
    g.add(o);
  });
  return g;
}

/** The lowest point of a loop's front half (where a pendant or guru bead hangs). */
function lowest(loop: P3[]): P3 {
  return loop.slice(Math.floor(loop.length * 0.3), Math.ceil(loop.length * 0.7)).reduce((a, b) => (b[1] < a[1] ? b : a));
}

/** A small stylised skull facing outwards (+Z after placement), about 6 cm tall. */
function skull() {
  const g = group(
    part(new SphereGeometry(0.026, 14, 10), M.bone, [0, 0.008, 0], [0, 0, 0], [1, 1.05, 1.05]),
    part(new BoxGeometry(0.03, 0.016, 0.022), M.bone, [0, -0.018, 0.012]),
    part(new SphereGeometry(0.0065, 8, 6), M.dark, [-0.009, 0.004, 0.024]),
    part(new SphereGeometry(0.0065, 8, 6), M.dark, [0.009, 0.004, 0.024]),
    part(new ConeGeometry(0.003, 0.007, 3), M.dark, [0, -0.006, 0.027], [Math.PI, 0, 0]),
  );
  return g;
}

type P3 = [number, number, number];

/** Each garland built along a loop (spine3 frame): the fitted rest loop, or the loop draped on the posed body (Phase 5.8). */
export const GARLAND_OBJECTS: Record<GarlandKind, (loop: P3[]) => GroupT> = {
  /** Hara: a fine gold chain at the upper chest with a pendant. */
  necklace: (loop) => {
    const low = lowest(loop);
    return group(
      tube(loop, 0.003, M.gold, true, 120),
      part(new CylinderGeometry(0.016, 0.016, 0.005, 20), M.gold, [low[0], low[1] - 0.014, low[2] + 0.002], [90 * DEG, 0, 0]),
      part(new SphereGeometry(0.006, 10, 8), M.hibiscus, [low[0], low[1] - 0.014, low[2] + 0.006]),
    );
  },

  /** Rudraksha mala: brown beads to the lower chest, a larger guru bead and tassel at the bottom. */
  rudraksha: (loop) => {
    const low = lowest(loop);
    const bead = new SphereGeometry(0.0075, 10, 8);
    return group(
      tube(loop, 0.0015, M.rope, true, 120, 4),
      threaded(loop, 0.017, () => part(bead, M.rudraksha)),
      part(new SphereGeometry(0.011, 12, 10), M.rudraksha, [low[0], low[1] - 0.016, low[2]]),
      part(new ConeGeometry(0.008, 0.04, 10), M.cloth, [low[0], low[1] - 0.045, low[2]], [Math.PI, 0, 0]),
    );
  },

  /** Flower garland (vanamala / pushpa-mala): marigolds with a red flower every few, to the belly. */
  flowers: (loop) => {
    const flower = new SphereGeometry(0.015, 10, 8);
    return group(
      tube(loop, 0.004, M.leaf, true, 120, 4),
      threaded(loop, 0.024, (i) => part(flower, i % 6 === 0 ? M.hibiscus : M.marigold, [0, 0, 0], [0, 0, 0], [1, 0.75, 1])),
    );
  },

  /** Mund mala: a garland of skulls hanging to the thighs, a cord behind the neck. */
  mundmala: (loop) => {
    const g = group(tube(loop, 0.004, M.rope, true, 160, 5));
    // Skulls on the front only (from collarbone to collarbone), facing out.
    const s = spaced(loop, 0.062, true);
    const n = s.length;
    s.forEach(({ at }, i) => {
      const u = i / n;
      if (u < 0.2 || u > 0.8) return;
      const k = skull();
      k.position.copy(at);
      k.position.z += 0.012;
      k.rotation.set(0, Math.atan2(at.x, 0.4) * 0.6, 0);
      g.add(k);
    });
    return g;
  },

  /** Vasuki: a serpent coiled once round the neck, its hooded head raised at the right collarbone. */
  serpent: (loop) => {
    const n = loop.length;
    // Open the loop at the front: the tail hangs down the chest on the left,
    // the body runs round the back of the neck, and the head rises from the
    // right end, hood spread and facing forward.
    const coil = [...loop.slice(0, Math.floor(n * 0.44)).reverse(), ...loop.slice(Math.floor(n * 0.6)).reverse()];
    const end = coil.at(-1)!;
    const tail = coil[0]!;
    const head: [number, number, number] = [end[0] - 0.03, end[1] + 0.12, end[2] + 0.05];
    const g = group(
      tube([...coil, [end[0] - 0.01, end[1] + 0.03, end[2] + 0.035], [end[0] - 0.025, end[1] + 0.075, end[2] + 0.05], head], 0.011, M.serpent, false, 140, 10),
      // Tail tapering away on the left (the cap closes the end of the body).
      part(new SphereGeometry(0.011, 12, 8), M.serpent, tail),
      tube([tail, [tail[0] + 0.02, tail[1] - 0.03, tail[2] + 0.004], [tail[0] + 0.035, tail[1] - 0.07, tail[2]]], 0.006, M.serpent, false, 16, 6),
    // Hood and head, facing forward.
      part(new SphereGeometry(1, 16, 10), M.serpent, [head[0], head[1] + 0.02, head[2]], [-10 * DEG, 0, 0], [0.034, 0.045, 0.012]),
      part(new SphereGeometry(1, 12, 8), M.serpentBelly, [head[0], head[1] + 0.012, head[2] + 0.009], [-10 * DEG, 0, 0], [0.018, 0.032, 0.006]),
      part(new SphereGeometry(1, 12, 8), M.serpent, [head[0], head[1] + 0.05, head[2] + 0.012], [-20 * DEG, 0, 0], [0.012, 0.009, 0.02]),
    );
    return g;
  },
};

/** Hair and headwear added in Phase 5 (head joint frame, like the Phase 3 ones). */
/**
 * A peacock feather tucked into the hair, its eye standing just above the
 * head: a quill, a vane of green barbs widening upwards, and the eye (a
 * golden ring round a deep blue centre) facing the front.
 */
export function peacockFeather() {
  const quill: [number, number, number][] = [
    [0, -0.03, 0],
    [0.003, 0.04, -0.002],
    [0.009, 0.11, -0.006],
  ];
  const vane = new SphereGeometry(1, 18, 12);
  return group(
    tube(quill, 0.0016, M.ivory, false, 16, 5),
    // Barbs: a long flat oval along the upper quill.
    part(vane, M.feather, [0.007, 0.085, -0.005], [0, 0, -4 * DEG], [0.02, 0.05, 0.002]),
    // The eye at the tip, facing +Z.
    part(vane, M.feather, [0.0095, 0.122, -0.0055], [0, 0, -4 * DEG], [0.026, 0.034, 0.0024]),
    part(vane, M.marigold, [0.0095, 0.122, -0.0035], [0, 0, -4 * DEG], [0.016, 0.021, 0.002]),
    part(vane, M.featherEye, [0.0095, 0.121, -0.002], [0, 0, -4 * DEG], [0.009, 0.012, 0.002]),
  );
}

/** The fitted builders: each garland on its rest loop for the body. */
export const ORNAMENT_BUILDERS: Record<string, (bodyModelId: string | undefined) => GroupT> = Object.fromEntries(
  GARLAND_KINDS.map((kind) => [kind, (body: string | undefined) => GARLAND_OBJECTS[kind](garlandPath(body, kind))]),
);
