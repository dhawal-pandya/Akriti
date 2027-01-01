import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  Matrix4,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
  type Group as GroupT,
} from 'three';
import { ASSET_MATERIALS as M, DEG, group, part, profiledTube, tube } from './assetKit';
import { ARROW_REST } from '../../data/presets/handShapes';

/**
 * Weapons and held objects (Phase 5). Frame convention for everything held in
 * a hand: origin = where the fist closes, +Y = the shaft / main axis, so the
 * catalogue's shared grip placement fits them all. Flat parts (blades, the
 * bow) lie in the XY plane, their faces towards ±Z.
 */

/** A flat blade from an outline in the XY plane, `thick` deep, centred on Z. */
function blade(outline: [number, number][], thick: number, material = M.steel) {
  const s = new Shape();
  outline.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  s.closePath();
  const g = new ExtrudeGeometry(s, { depth: thick, bevelEnabled: true, bevelThickness: thick * 0.4, bevelSize: 0.002, bevelSegments: 1 });
  g.translate(0, 0, -thick / 2);
  return part(g, material);
}

const shaft = (from: number, to: number, radius: number, material = M.wood) =>
  part(new CylinderGeometry(radius, radius, to - from, 12), material, [0, (from + to) / 2, 0]);

export const WEAPON_BUILDERS: Record<string, () => GroupT> = {
  /** Dhanush: a recurved bow about 1.2 m tall, gripped at its middle, string behind (−Z). */
  bow: () => {
    const limb: [number, number, number][] = [];
    for (let i = 0; i <= 12; i++) {
      const y = -0.6 + (i / 12) * 1.2;
      const u = Math.abs(y) / 0.6;
      // Bulges forward, curving back towards the tips, then recurving forward.
      const z = 0.02 - 0.15 * u * u + 0.05 * Math.max(0, u - 0.85) / 0.15;
      limb.push([0, y, z]);
    }
    const tip = limb.at(-1)!;
    return group(
      tube(limb, 0.011, M.wood, false, 64),
      part(new CylinderGeometry(0.016, 0.016, 0.11, 12), M.leather, [0, 0, 0.02]),
      tube([[0, -tip[1], tip[2] - 0.004], [0, 0, tip[2] - 0.004], [0, tip[1], tip[2] - 0.004]], 0.0016, M.ivory, false, 4, 5),
      part(new SphereGeometry(0.013, 10, 8), M.gold, [0, tip[1], tip[2]]),
      part(new SphereGeometry(0.013, 10, 8), M.gold, [0, -tip[1], tip[2]]),
    );
  },

  /**
   * Dhanush at full draw: the limbs bent back, the string drawn to a point
   * 0.62 m behind the grip with an arrow nocked on it, resting by the grip and
   * pointing forwards (+Z). Held in the bow hand; the drawing hand meets the
   * nock (point `nock`).
   */
  bowDrawn: () => {
    const limb: [number, number, number][] = [];
    for (let i = 0; i <= 12; i++) {
      const y = -0.56 + (i / 12) * 1.12;
      const u = Math.abs(y) / 0.56;
      const z = 0.02 - 0.27 * u * u + 0.06 * Math.max(0, u - 0.85) / 0.15;
      limb.push([0, y, z]);
    }
    const tip = limb.at(-1)!;
    // The arrow lies beside the bow on the index finger of the bow hand (ARROW_REST), not through the fist.
    const [ax, ay] = ARROW_REST;
    const nock: [number, number, number] = [ax, ay, -0.62];
    const strand = (y: number) => tube([[0, y, tip[2] - 0.004], nock], 0.0016, M.ivory, false, 2, 5);
    const arrowShaft = part(new CylinderGeometry(0.005, 0.005, 0.74, 8), M.wood, [ax, ay, -0.25], [90 * DEG, 0, 0]);
    const head = part(new ConeGeometry(0.014, 0.06, 4), M.steel, [ax, ay, 0.15], [90 * DEG, 0, 0], [1, 1, 0.35]);
    const g = group(
      tube(limb, 0.011, M.wood, false, 64),
      part(new CylinderGeometry(0.016, 0.016, 0.11, 12), M.leather, [0, 0, 0.02]),
      strand(tip[1]),
      strand(-tip[1]),
      part(new SphereGeometry(0.013, 10, 8), M.gold, [0, tip[1], tip[2]]),
      part(new SphereGeometry(0.013, 10, 8), M.gold, [0, -tip[1], tip[2]]),
      arrowShaft,
      head,
    );
    for (let i = 0; i < 3; i++) {
      const f = part(new BoxGeometry(0.022, 0.0015, 0.08), M.cloth, [ax, ay, -0.56], [0, 0, (i * 120) * DEG]);
      f.geometry.translate(0, 0.011, 0);
      g.add(f);
    }
    return g;
  },

  /** Bana: an arrow, held about a third of the way up the shaft. */
  arrow: () => {
    const g = group(
      shaft(-0.25, 0.55, 0.005),
      part(new ConeGeometry(0.014, 0.06, 4), M.steel, [0, 0.58, 0], [0, 45 * DEG, 0], [1, 1, 0.35]),
      part(new CylinderGeometry(0.007, 0.007, 0.012, 8), M.dark, [0, -0.25, 0]),
    );
    for (let i = 0; i < 3; i++) {
      const f = part(new BoxGeometry(0.022, 0.08, 0.0015), M.cloth, [0, -0.19, 0], [0, (i * 120) * DEG, 0]);
      f.geometry.translate(0.011, 0, 0);
      g.add(f);
    }
    return g;
  },

  /** Khadga: a straight sword broadening towards the tip, disc pommel, held at the hilt. */
  sword: () =>
    group(
      shaft(-0.055, 0.055, 0.015, M.leather),
      part(new CylinderGeometry(0.03, 0.03, 0.008, 20), M.gold, [0, -0.064, 0]),
      part(new BoxGeometry(0.11, 0.016, 0.026), M.gold, [0, 0.064, 0]),
      blade(
        [
          [-0.021, 0.072],
          [0.021, 0.072],
          [0.026, 0.62],
          [0.022, 0.72],
          [0, 0.8],
          [-0.03, 0.7],
          [-0.03, 0.6],
        ],
        0.005,
      ),
    ),

  /** Khetaka: a round domed shield, held by a handle bar behind its centre (the shield faces +Z). */
  shield: () => {
    const g = new Group();
    const rim = 0.055; // the rim stands clear of the knuckles
    const dome = new SphereGeometry(0.4, 32, 12, 0, Math.PI * 2, 0, 0.6);
    // Spherical cap (rim radius ≈ 0.23 m, 7 cm deep) turned to bulge forward.
    g.add(part(dome, M.leather, [0, 0, rim - 0.4 * Math.cos(0.6)], [90 * DEG, 0, 0]));
    g.add(part(new TorusGeometry(0.4 * Math.sin(0.6), 0.008, 8, 48), M.gold, [0, 0, rim]));
    // Handle bar through the fist, on two brackets standing off the inside of the dome.
    g.add(shaft(-0.06, 0.06, 0.013, M.leather));
    for (const y of [-0.07, 0.07]) g.add(part(new BoxGeometry(0.02, 0.016, 0.1), M.gold, [0, y, 0.05]));
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      g.add(part(new SphereGeometry(0.016, 12, 8), M.gold, [Math.cos(a) * 0.08, Math.sin(a) * 0.08, rim + 0.065]));
    }
    g.add(part(new SphereGeometry(0.022, 12, 8), M.gold, [0, 0, rim + 0.078]));
    return g;
  },

  /** Gada: a mace with a fluted round head, held low on the shaft. */
  gada: () => {
    const g = group(
      shaft(-0.12, 0.5, 0.017, M.gold),
      part(new SphereGeometry(0.025, 12, 8), M.gold, [0, -0.13, 0]),
      part(new SphereGeometry(0.1, 24, 18), M.gold, [0, 0.6, 0], [0, 0, 0], [1, 1.1, 1]),
      part(new TorusGeometry(0.03, 0.01, 8, 20), M.gold, [0, 0.5, 0], [90 * DEG, 0, 0]),
      part(new ConeGeometry(0.025, 0.07, 12), M.gold, [0, 0.74, 0]),
    );
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.add(part(new TorusGeometry(0.102, 0.006, 6, 24, Math.PI), M.gold, [0, 0.6, 0], [0, a, 90 * DEG], [1, 1.1, 1]));
    }
    return g;
  },

  /** Parashu: a battle axe, crescent blade on one side (+X), held low on the haft. */
  parashu: () =>
    group(
      shaft(-0.15, 0.55, 0.013),
      part(new CylinderGeometry(0.02, 0.02, 0.07, 12), M.steel, [0, 0.47, 0]),
      blade(
        [
          [0.01, 0.44],
          [0.06, 0.41],
          [0.15, 0.36],
          [0.17, 0.45],
          [0.165, 0.54],
          [0.14, 0.6],
          [0.06, 0.53],
          [0.01, 0.5],
        ],
        0.006,
      ),
      part(new ConeGeometry(0.012, 0.05, 8), M.steel, [0, 0.53, 0]),
    ),

  /** Vajra: the thunderbolt, held at its middle, with prongs closing to a point at both ends. */
  vajra: () => {
    const g = group(
      part(new CylinderGeometry(0.013, 0.013, 0.05, 12), M.gold),
      part(new SphereGeometry(0.02, 12, 10), M.gold, [0, 0.035, 0]),
      part(new SphereGeometry(0.02, 12, 10), M.gold, [0, -0.035, 0]),
    );
    for (const s of [1, -1]) {
      g.add(part(new TorusGeometry(0.03, 0.005, 6, 20), M.gold, [0, s * 0.055, 0], [90 * DEG, 0, 0]));
      g.add(part(new ConeGeometry(0.008, 0.1, 8), M.gold, [0, s * 0.105, 0], [s > 0 ? 0 : Math.PI, 0, 0]));
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const c = Math.cos(a);
        const d = Math.sin(a);
        g.add(tube([[c * 0.03, s * 0.055, d * 0.03], [c * 0.042, s * 0.1, d * 0.042], [c * 0.02, s * 0.14, d * 0.02], [0, s * 0.158, 0]], 0.0045, M.gold, false, 16, 6));
      }
    }
    return g;
  },

  /** Ankusha: an elephant goad, a straight spike with a hook curving back. */
  ankusha: () =>
    group(
      shaft(-0.15, 0.42, 0.011, M.gold),
      part(new SphereGeometry(0.018, 12, 8), M.gold, [0, -0.15, 0]),
      part(new ConeGeometry(0.011, 0.1, 10), M.steel, [0, 0.47, 0]),
      tube([[0, 0.4, 0], [0.04, 0.41, 0], [0.07, 0.37, 0], [0.06, 0.32, 0], [0.04, 0.31, 0]], 0.007, M.steel, false, 24),
      part(new ConeGeometry(0.007, 0.025, 8), M.steel, [0.032, 0.315, 0], [0, 0, 70 * DEG]),
    ),

  /** Pasha: a noose, its loop above the hand and the rope running through the fist. */
  pasha: () => {
    const loop: [number, number, number][] = [];
    for (let i = 0; i <= 16; i++) {
      const a = -Math.PI / 2 + (i / 16) * Math.PI * 2;
      loop.push([Math.cos(a) * 0.09, 0.2 + Math.sin(a) * 0.1, Math.sin(a * 2) * 0.01]);
    }
    return group(
      tube(loop, 0.006, M.rope, true, 64),
      tube([[0, 0.1, 0], [0.005, 0.05, 0], [0, 0, 0], [-0.01, -0.08, 0.01], [0.01, -0.16, 0.02]], 0.006, M.rope, false, 24),
      part(new TorusGeometry(0.012, 0.006, 6, 12), M.rope, [0, 0.1, 0], [90 * DEG, 0, 0]),
    );
  },

  /** Shakti: a spear with a leaf-shaped blade, held near its balance point. */
  spear: () =>
    group(
      shaft(-0.65, 0.95, 0.012),
      part(new ConeGeometry(0.014, 0.05, 10), M.steel, [0, -0.67, 0], [Math.PI, 0, 0]),
      part(new TorusGeometry(0.016, 0.005, 6, 14), M.gold, [0, 0.95, 0], [90 * DEG, 0, 0]),
      blade(
        [
          [-0.008, 0.95],
          [0.008, 0.95],
          [0.032, 1.04],
          [0.022, 1.12],
          [0, 1.2],
          [-0.022, 1.12],
          [-0.032, 1.04],
        ],
        0.006,
      ),
    ),

  /** Talwar: a sabre whose blade sweeps back towards the wrist (−X), its edge on the finger side (+X); disc pommel (the "Hindu hilt"). */
  talwar: () => {
    const front: [number, number][] = [];
    const back: [number, number][] = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const y = 0.072 + 0.72 * t;
      const x = -0.12 * t * t; // sweeps back towards the wrist; the edge (+X) leads
      const w = 0.017 - 0.004 * t;
      front.push([x + w, y]);
      back.push([x - w, y]);
    }
    return group(
      shaft(-0.05, 0.05, 0.014, M.dark),
      part(new CylinderGeometry(0.034, 0.034, 0.008, 20), M.gold, [0, -0.06, 0]),
      part(new SphereGeometry(0.012, 10, 8), M.gold, [0, -0.07, 0]),
      part(new BoxGeometry(0.12, 0.014, 0.024), M.gold, [0, 0.062, 0]),
      blade([...front, [-0.128, 0.83], ...back.reverse()], 0.005),
    );
  },

  /** Katar: a push dagger. The fist closes on the cross grip (+Y), the blade runs out past the knuckles (+Z). */
  katar: () => {
    const edge = blade(
      [
        [0.03, -0.048],
        [0.03, 0.048],
        [0.12, 0.036],
        [0.26, 0.012],
        [0.32, 0],
        [0.26, -0.012],
        [0.12, -0.036],
      ],
      0.006,
    );
    edge.rotation.y = -90 * DEG; // outline x → +Z, thickness across X
    return group(
      shaft(-0.05, 0.05, 0.011, M.gold),
      part(new BoxGeometry(0.009, 0.012, 0.13), M.gold, [0, 0.062, -0.035]),
      part(new BoxGeometry(0.009, 0.012, 0.13), M.gold, [0, -0.062, -0.035]),
      part(new BoxGeometry(0.014, 0.136, 0.016), M.gold, [0, 0, 0.03]),
      edge,
    );
  },

  /** Danda / lathi: a long staff bound with metal rings at both ends, held a little off its middle. */
  staff: () =>
    group(
      shaft(-0.75, 0.85, 0.014),
      part(new CylinderGeometry(0.016, 0.016, 0.05, 12), M.copper, [0, 0.825, 0]),
      part(new CylinderGeometry(0.016, 0.016, 0.05, 12), M.copper, [0, -0.725, 0]),
    ),

  /** Laddu: a round sweet, about 4 cm across, its surface knobbly with gram-flour pearls. */
  laddu: () => {
    const g = group(part(new SphereGeometry(0.018, 16, 12), M.sweet));
    // Pearls on a golden spiral, so the ball reads as made of many grains.
    for (let i = 0; i < 40; i++) {
      const y = 1 - (2 * (i + 0.5)) / 40;
      const rr = Math.sqrt(1 - y * y);
      const a = i * 2.39996;
      g.add(part(new SphereGeometry(0.0042, 6, 4), M.sweet, [0.018 * rr * Math.cos(a), 0.018 * y, 0.018 * rr * Math.sin(a)]));
    }
    return g;
  },

  /** Agni: a flame standing on the open palm (+Y up out of the palm), as Nataraja carries it. */
  agni: () => {
    const tongue = (h: number, w: number) => {
      const pts: Vector2[] = [];
      for (let i = 0; i <= 12; i++) {
        const t = i / 12;
        pts.push(new Vector2(w * Math.sin(Math.PI * Math.pow(t, 0.7)) * (1 - t * 0.35), h * t));
      }
      return new LatheGeometry(pts, 14);
    };
    return group(
      part(tongue(0.12, 0.03), M.flame, [0, 0.005, 0]),
      part(tongue(0.085, 0.022), M.flame, [0.018, 0.004, 0.008], [0, 0, -18 * DEG]),
      part(tongue(0.08, 0.02), M.flame, [-0.016, 0.004, -0.006], [0, 0, 20 * DEG]),
      part(tongue(0.06, 0.014), M.flameCore, [0, 0.008, 0]),
    );
  },

  /**
   * Prabha mandala: the ring of fire framing a dancing Shiva, about 2 m
   * across, flame tongues all round its rim. Stands upright in its XY plane
   * (seen from ±Z), its centre at the origin.
   */
  prabha: () => {
    const R = 0.98;
    const g = group(part(new TorusGeometry(R, 0.022, 10, 96), M.gold), part(new TorusGeometry(R - 0.07, 0.012, 8, 96), M.gold));
    const n = 33;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      // Three-tongued flames, standing out from the rim.
      for (const [da, len, side] of [[0, 0.13, 0], [0.05, 0.08, 1], [-0.05, 0.08, -1]] as const) {
        const cone = part(new ConeGeometry(0.022, len, 8), M.gold);
        const out = R + 0.01 + len / 2;
        cone.position.set(Math.cos(a + da) * out, Math.sin(a + da) * out, 0);
        cone.rotation.z = a + da - Math.PI / 2 + side * 0.25;
        g.add(cone);
      }
    }
    return g;
  },

  /** Shankha: a conch, held round its body with its spire up. */
  shankha: () => {
    const profile = [
      [0, -0.1],
      [0.008, -0.095],
      [0.016, -0.06],
      [0.04, -0.02],
      [0.047, 0.01],
      [0.044, 0.035],
      [0.032, 0.055],
      [0.02, 0.07],
      [0.01, 0.085],
      [0, 0.095],
    ].map(([r, y]) => new Vector2(r, y));
    const g = group(part(new LatheGeometry(profile, 28), M.ivory, [0, 0, 0], [0, 0, 0], [1, 1, 0.85]));
    // Spiral ridges on the spire, and the lip of the opening.
    const ridges: [number, number][] = [
      [0.045, 0.03],
      [0.034, 0.052],
      [0.022, 0.068],
      [0.012, 0.082],
    ];
    for (const [r, y] of ridges) g.add(part(new TorusGeometry(r, 0.0035, 6, 24), M.ivory, [0, y, 0], [90 * DEG, 0, 0], [1, 0.85, 1]));
    g.add(part(new BoxGeometry(0.01, 0.12, 0.03), M.ivory, [0.04, -0.03, 0.012], [0, 0, 8 * DEG]));
    return g;
  },

  /** Pustaka: a palm-leaf manuscript between wooden boards, tied with a cord. */
  pustaka: () =>
    group(
      part(new BoxGeometry(0.05, 0.28, 0.026), M.palmLeaf),
      part(new BoxGeometry(0.054, 0.284, 0.005), M.wood, [0, 0, 0.0155]),
      part(new BoxGeometry(0.054, 0.284, 0.005), M.wood, [0, 0, -0.0155]),
      part(new TorusGeometry(0.03, 0.002, 6, 16), M.cloth, [0, 0.07, 0], [0, 90 * DEG, 0], [1.1, 1, 1]),
      part(new TorusGeometry(0.03, 0.002, 6, 16), M.cloth, [0, -0.07, 0], [0, 90 * DEG, 0], [1.1, 1, 1]),
    ),

  /** Kalasha: a water pot with mango leaves and a coconut, its base at the origin (on the palm). */
  kalasha: () => {
    const profile = [
      [0, 0],
      [0.03, 0.002],
      [0.055, 0.025],
      [0.062, 0.06],
      [0.05, 0.095],
      [0.026, 0.11],
      [0.024, 0.122],
      [0.034, 0.13],
      [0.03, 0.134],
    ].map(([r, y]) => new Vector2(r, y));
    const g = group(
      part(new LatheGeometry(profile, 28), M.copper),
      part(new SphereGeometry(0.03, 16, 12), M.wood, [0, 0.16, 0], [0, 0, 0], [1, 1.15, 1]),
    );
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const pivot = new Group();
      pivot.position.set(0, 0.13, 0);
      pivot.rotation.set(0, a, 0);
      const leaf = part(new SphereGeometry(1, 10, 6), M.leaf, [0.045, 0.01, 0], [0, 0, -35 * DEG], [0.04, 0.008, 0.014]);
      pivot.add(leaf);
      g.add(pivot);
    }
    return g;
  },
};

/**
 * A long bow gripped at its middle, the string behind (−Z): `half` its half
 * height, `bend` how far the tips come back. Drawn, the string meets a nock
 * `draw` metres behind the grip with an arrow on it. Gold bands bind the
 * bamboo.
 */
function longBow(half: number, bend: number, draw: number | null) {
  const limb: [number, number, number][] = [];
  for (let i = 0; i <= 16; i++) {
    const y = -half + (i / 16) * 2 * half;
    const u = Math.abs(y) / half;
    limb.push([0, y, 0.015 - bend * u * u + 0.035 * Math.max(0, u - 0.88) / 0.12]);
  }
  const tip = limb.at(-1)!;
  const g = group(tube(limb, 0.012, M.bamboo, false, 80, 8), part(new CylinderGeometry(0.017, 0.017, 0.13, 12), M.leather, [0, 0, 0.015]));
  // Gold bands along each limb, and finials at the tips.
  for (const i of [1, 4, 6, 10, 12, 15]) g.add(part(new CylinderGeometry(0.0145, 0.0145, 0.018, 12), M.gold, limb[i]!));
  for (const sgn of [1, -1]) g.add(part(new ConeGeometry(0.012, 0.045, 10), M.gold, [0, sgn * (tip[1] + 0.012), tip[2]], sgn < 0 ? [Math.PI, 0, 0] : [0, 0, 0]));
  if (draw === null) {
    g.add(tube([[0, -tip[1], tip[2] - 0.004], [0, 0, tip[2] - 0.004], [0, tip[1], tip[2] - 0.004]], 0.0016, M.ivory, false, 4, 5));
    return g;
  }
  const [ax, ay] = ARROW_REST;
  const nock: [number, number, number] = [ax, ay, -draw];
  for (const y of [tip[1], -tip[1]]) g.add(tube([[0, y, tip[2] - 0.004], nock], 0.0016, M.ivory, false, 2, 5));
  const length = draw + 0.2;
  g.add(part(new CylinderGeometry(0.005, 0.005, length, 8), M.bamboo, [ax, ay, -draw + length / 2], [90 * DEG, 0, 0]));
  g.add(part(new ConeGeometry(0.014, 0.07, 4), M.steel, [ax, ay, 0.23], [90 * DEG, 0, 0], [1, 1, 0.35]));
  for (let i = 0; i < 3; i++) {
    const f = part(new BoxGeometry(0.024, 0.0015, 0.09), M.cloth, [ax, ay, -draw + 0.07], [0, 0, i * 120 * DEG]);
    f.geometry.translate(0, 0.012, 0);
    g.add(f);
  }
  return g;
}

/** A blade swept along a circular arc: `radius` of the curve, `sweep` degrees, `width(t)` across it (0 hilt … 1 tip). */
function curvedBlade(radius: number, sweep: number, width: (t: number) => number, from = 0.075) {
  const front: [number, number][] = [];
  const back: [number, number][] = [];
  const N = 24;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const a = (t * sweep * Math.PI) / 180;
    // The centre line leaves the hilt straight up and curves towards −X.
    const cx = -radius + radius * Math.cos(a);
    const cy = from + radius * Math.sin(a);
    const w = width(t);
    front.push([cx + Math.cos(a) * w * 0.65, cy + Math.sin(a) * w * 0.65]);
    back.push([cx - Math.cos(a) * w * 0.35, cy - Math.sin(a) * w * 0.35]);
  }
  return blade([...front, ...back.reverse()], 0.005);
}

Object.assign(WEAPON_BUILDERS, {
  /** Kodanda: Rama's great bow, taller than a man's shoulder, bamboo bound with gold. */
  kodanda: () => longBow(0.78, 0.13, null),
  /** Kodanda drawn to the ear: the string 0.7 m behind the grip, an arrow on it. */
  kodandaDrawn: () => longBow(0.74, 0.26, 0.7),

  /**
   * Chandrahas: the sword Shiva gave Ravana, its name "the moon's laughter" —
   * a broad blade curved like the crescent, widest past its middle, on a gold
   * hilt with a ruby in the pommel.
   */
  chandrahas: () =>
    group(
      shaft(-0.055, 0.055, 0.015, M.dark),
      part(new CylinderGeometry(0.036, 0.036, 0.008, 20), M.gold, [0, -0.064, 0]),
      part(new SphereGeometry(0.011, 10, 8), M.ruby, [0, -0.072, 0]),
      part(new BoxGeometry(0.13, 0.016, 0.03), M.gold, [0, 0.064, 0]),
      part(new SphereGeometry(0.012, 10, 8), M.gold, [0.065, 0.064, 0]),
      part(new SphereGeometry(0.012, 10, 8), M.gold, [-0.065, 0.064, 0]),
      curvedBlade(0.6, 72, (t) => Math.max(0.002, 0.034 + 0.085 * Math.sin(Math.PI * Math.min(1, t * 1.1)) - (t > 0.85 ? ((t - 0.85) / 0.15) * 0.034 : 0))),
    ),

  /** Mudgara: a heavy club, its handle swelling to a bulbous head bound with iron and studded. */
  mudgara: () => {
    const profile = [
      [0, -0.12],
      [0.02, -0.12],
      [0.022, -0.1],
      [0.017, -0.08],
      [0.018, 0.12],
      [0.03, 0.35],
      [0.05, 0.55],
      [0.07, 0.68],
      [0.075, 0.76],
      [0.06, 0.84],
      [0.03, 0.88],
      [0, 0.89],
    ].map(([x, y]) => new Vector2(x, y));
    const g = group(part(new LatheGeometry(profile, 20), M.wood), part(new CylinderGeometry(0.02, 0.02, 0.15, 12), M.leather, [0, 0, 0]));
    for (const [y, r] of [
      [0.45, 0.041],
      [0.62, 0.063],
      [0.8, 0.07],
    ] as [number, number][])
      g.add(part(new TorusGeometry(r, 0.006, 6, 24), M.steel, [0, y, 0], [90 * DEG, 0, 0]));
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      for (const [y, r] of [
        [0.7, 0.073],
        [0.56, 0.049],
      ] as [number, number][])
        g.add(part(new ConeGeometry(0.009, 0.03, 6), M.steel, [Math.cos(a) * r, y, Math.sin(a) * r], [0, -a, -90 * DEG]));
    }
    return g;
  },

  /** Parigha: an iron bar banded with gold and set with spikes along its upper half. */
  parigha: () => {
    const g = group(part(new CylinderGeometry(0.026, 0.02, 1.15, 12), M.iron, [0, 0.38, 0]), part(new CylinderGeometry(0.022, 0.022, 0.14, 12), M.leather, [0, 0, 0]));
    for (const y of [-0.12, 0.1, 0.4, 0.7, 0.95]) g.add(part(new CylinderGeometry(0.03, 0.03, 0.02, 12), M.gold, [0, y, 0]));
    for (let i = 0; i < 18; i++) {
      const a = i * 2.4;
      const y = 0.45 + (i / 18) * 0.48;
      g.add(part(new ConeGeometry(0.008, 0.035, 6), M.iron, [Math.cos(a) * 0.035, y, Math.sin(a) * 0.035], [0, -a, -90 * DEG]));
    }
    return g;
  },

  /**
   * Bhindipala: the rakshasas' "harpoon" at Lanka's gates (Yuddha Kanda 42.41,
   * 42.44): a short, heavy javelin, thrown from the hand (Monier-Williams), its
   * front end the heavier (the Nitiprakasika: held in one hand, whirled and
   * flung). A shaft thickening towards an iron weight, a socket, and a broad
   * iron head with two barbs swept back. Held near its balance.
   */
  bhindipala: () =>
    group(
      part(new CylinderGeometry(0.019, 0.013, 0.8, 12), M.wood, [0, 0.05, 0]),
      part(new ConeGeometry(0.014, 0.045, 10), M.iron, [0, -0.372, 0], [Math.PI, 0, 0]),
      part(new CylinderGeometry(0.018, 0.018, 0.12, 12), M.leather, [0, 0, 0]),
      ...[-0.2, 0.2, 0.33].map((y) => part(new CylinderGeometry(0.019 + y * 0.008, 0.019 + y * 0.008, 0.014, 12), M.iron, [0, y, 0])),
      // The weight behind the head, then the socket.
      part(new SphereGeometry(0.034, 14, 10), M.iron, [0, 0.47, 0], [0, 0, 0], [1, 0.8, 1]),
      part(new CylinderGeometry(0.011, 0.018, 0.08, 12), M.iron, [0, 0.52, 0]),
      blade(
        [
          [-0.009, 0.55],
          [0.009, 0.55],
          [0.056, 0.572],
          [0.021, 0.612],
          [0.046, 0.665],
          [0.031, 0.73],
          [0, 0.8],
          [-0.031, 0.73],
          [-0.046, 0.665],
          [-0.021, 0.612],
          [-0.056, 0.572],
        ],
        0.009,
        M.iron,
      ),
    ),

  /** Tomara: a light lance, a long shaft with a slender iron head and a red tassel below it. */
  tomara: () =>
    group(
      shaft(-0.7, 0.95, 0.01),
      part(new ConeGeometry(0.012, 0.04, 8), M.steel, [0, -0.72, 0], [Math.PI, 0, 0]),
      part(new CylinderGeometry(0.013, 0.013, 0.03, 10), M.gold, [0, 0.95, 0]),
      blade(
        [
          [-0.007, 0.96],
          [0.007, 0.96],
          [0.018, 1.06],
          [0, 1.2],
          [-0.018, 1.06],
        ],
        0.006,
      ),
      part(new ConeGeometry(0.03, 0.09, 10, 1, true), M.cloth, [0, 0.9, 0], [0, 0, 0]),
    ),

  /**
   * Shakti with bells: the javelin Ravana hurled at Lakshmana, hung with eight
   * bells, its broad blade like a flame.
   */
  shaktiBells: () => {
    const g = group(
      shaft(-0.55, 0.9, 0.012, M.gold),
      part(new ConeGeometry(0.014, 0.05, 10), M.gold, [0, -0.57, 0], [Math.PI, 0, 0]),
      part(new SphereGeometry(0.024, 14, 10), M.gold, [0, 0.9, 0], [0, 0, 0], [1, 0.7, 1]),
      blade(
        [
          [-0.01, 0.91],
          [0.01, 0.91],
          [0.05, 0.98],
          [0.04, 1.06],
          [0.055, 1.12],
          [0.02, 1.2],
          [0, 1.32],
          [-0.02, 1.2],
          [-0.055, 1.12],
          [-0.04, 1.06],
          [-0.05, 0.98],
        ],
        0.007,
      ),
    );
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const x = Math.cos(a) * 0.03;
      const z = Math.sin(a) * 0.03;
      g.add(tube([[x * 0.6, 0.89, z * 0.6], [x, 0.86, z]], 0.0012, M.gold, false, 2, 4));
      g.add(part(new SphereGeometry(0.009, 10, 8), M.gold, [x, 0.85, z], [0, 0, 0], [1, 1.15, 1]));
    }
    return g;
  },
});

/** How far below the fist the naga-pasha's coil hangs (m), along its +Y. */
export const NAGA_PASHA_DROP = 1.0;
/** How far below the Bengal trishul's middle the fist holds it (m). */
export const TRISHUL_BENGAL_GRIP = 0.5;

/** A cobra's hooded head at `at`, its hood facing `face` and its crown towards `up` (Phase 14.5's naga-pasha). */
function cobraHead(at: [number, number, number], face: [number, number, number], up: [number, number, number]) {
  const z = new Vector3(...face).normalize();
  const x = new Vector3(...up).cross(z).normalize();
  const y = z.clone().cross(x);
  const head = group(
    // The hood: a broad flat shield behind the head, the pale belly scales in front.
    part(new SphereGeometry(1, 16, 10), M.serpent, [0, 0, 0], [0, 0, 0], [0.036, 0.05, 0.012]),
    part(new SphereGeometry(1, 12, 8), M.serpentBelly, [0, -0.006, 0.008], [0, 0, 0], [0.02, 0.036, 0.006]),
    // The head itself, out in front of the hood's top, the jaws a little open.
    part(new SphereGeometry(1, 12, 8), M.serpent, [0, 0.042, 0.016], [-0.35, 0, 0], [0.014, 0.01, 0.024]),
    part(new SphereGeometry(1, 10, 6), M.serpentBelly, [0, 0.034, 0.024], [0.25, 0, 0], [0.011, 0.004, 0.018]),
    part(new SphereGeometry(0.0028, 8, 6), M.dark, [0.009, 0.047, 0.026]),
    part(new SphereGeometry(0.0028, 8, 6), M.dark, [-0.009, 0.047, 0.026]),
  );
  head.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(x, y, z));
  head.position.set(...at);
  return head;
}

Object.assign(WEAPON_BUILDERS, {
  /**
   * Ghanta: a temple hand bell (Phase 14.5, for Durga's ten hands), held by
   * its handle with the bell hanging below the fist, a lotus bud on top.
   */
  ghanta: () => {
    const profile: [number, number][] = [
      [0.0001, -0.047],
      [0.013, -0.048],
      [0.022, -0.054],
      [0.029, -0.066],
      [0.032, -0.085],
      [0.035, -0.108],
      [0.041, -0.128],
      [0.05, -0.142],
      [0.053, -0.147],
      [0.049, -0.148],
      [0.04, -0.137],
      [0.033, -0.12],
    ];
    return group(
      part(new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), 40), M.gold),
      part(new TorusGeometry(0.05, 0.0035, 8, 40), M.gold, [0, -0.144, 0], [90 * DEG, 0, 0]),
      part(new TorusGeometry(0.031, 0.0025, 8, 32), M.gold, [0, -0.083, 0], [90 * DEG, 0, 0]),
      // The clapper inside.
      part(new CylinderGeometry(0.002, 0.002, 0.07, 6), M.iron, [0, -0.09, 0]),
      part(new SphereGeometry(0.009, 10, 8), M.iron, [0, -0.127, 0]),
      // The handle through the fist, ringed, and the bud.
      shaft(-0.046, 0.065, 0.0105, M.gold),
      part(new TorusGeometry(0.012, 0.0028, 6, 16), M.gold, [0, -0.04, 0], [90 * DEG, 0, 0]),
      part(new TorusGeometry(0.012, 0.0028, 6, 16), M.gold, [0, 0.058, 0], [90 * DEG, 0, 0]),
      part(new SphereGeometry(0.017, 14, 10), M.gold, [0, 0.078, 0], [0, 0, 0], [1, 0.75, 1]),
      part(new ConeGeometry(0.012, 0.038, 12), M.gold, [0, 0.106, 0]),
      part(new SphereGeometry(0.004, 8, 6), M.ruby, [0, 0.127, 0]),
    );
  },

  /**
   * The trishul of Bengal's Durga images (Phase 14.5, after Ekdalia
   * Evergreen's, 2017): a long gilt shaft banded in gold, the trident's head
   * a flat gold plate with flame-shaped side prongs, and a spear blade at its
   * foot, the end driven into Mahisha's chest.
   */
  trishulBengal: () => {
    // Built about the shaft's middle, then held high on it (TRISHUL_BENGAL_GRIP below the head), as Bengal's Durga holds it,
    // the long shaft reaching down to Mahisha's chest.
    const g = group(shaft(-0.74, 0.74, 0.0105, M.gold));
    for (let y = -0.6; y < 0.7; y += 0.2) g.add(part(new TorusGeometry(0.0112, 0.003, 6, 16), M.gold, [0, y, 0], [90 * DEG, 0, 0]));
    // The head: a collar and a knob under the plate.
    g.add(part(new CylinderGeometry(0.014, 0.017, 0.04, 14), M.gold, [0, 0.745, 0]));
    g.add(part(new SphereGeometry(0.021, 14, 10), M.gold, [0, 0.776, 0], [0, 0, 0], [1, 0.8, 1]));
    const right: [number, number][] = [
      [0.012, 0.785],
      [0.05, 0.79],
      [0.08, 0.806],
      [0.098, 0.838],
      [0.104, 0.882],
      [0.1, 0.932],
      [0.09, 0.988],
      [0.082, 0.936],
      [0.078, 0.892],
      [0.068, 0.864],
      [0.046, 0.848],
      [0.025, 0.852],
      [0.022, 0.9],
      [0.016, 0.962],
    ];
    const left = right.map(([x, y]) => [-x, y] as [number, number]).reverse();
    g.add(blade([...right, [0, 1.045], ...left], 0.007, M.gold));
    // A ruby on the plate where the prongs part, ringed with pearls.
    g.add(part(new SphereGeometry(0.009, 12, 8), M.ruby, [0, 0.818, 0.006], [0, 0, 0], [1, 1, 0.6]));
    g.add(part(new SphereGeometry(0.009, 12, 8), M.ruby, [0, 0.818, -0.006], [0, 0, 0], [1, 1, 0.6]));
    // The foot: a gold collar and a steel spear blade pointing down.
    g.add(part(new CylinderGeometry(0.016, 0.012, 0.035, 12), M.gold, [0, -0.752, 0]));
    g.add(
      blade(
        [
          [0.008, -0.765],
          [0.03, -0.8],
          [0.036, -0.84],
          [0.024, -0.9],
          [0, -0.97],
          [-0.024, -0.9],
          [-0.036, -0.84],
          [-0.03, -0.8],
          [-0.008, -0.765],
        ],
        0.007,
      ),
    );
    g.position.y = -TRISHUL_BENGAL_GRIP;
    return group(g);
  },

  /**
   * Naga-pasha: the serpent noose (Phase 14.5). Held by the tail, the snake
   * hangs from the fist along +Y and coils once round that axis a metre on, a
   * noose wide enough for a man's neck, its hooded head rising out of the
   * coil and turned in to face what it binds. Held with +Y down, the coil
   * lies level round a neck below the hand.
   */
  nagaPasha: () => {
    const R = 0.125;
    const L = NAGA_PASHA_DROP;
    const pts: [number, number, number][] = [
      [0.012, -0.12, -0.008],
      [-0.004, -0.06, 0],
      [0, 0, 0],
      [0.004, 0.09, 0.012],
      [0.03, 0.2, 0.004],
      [0.018, 0.32, -0.02],
      [0.05, 0.45, -0.01],
      [0.03, 0.6, 0.015],
      [0.07, 0.75, -0.01],
      [R * 0.9, L - 0.09, -0.01],
    ];
    // Once round and a half more, sinking a little as it goes so the coil never meets itself; the head rises on the far side
    // from where the body comes in, beside the neck it binds, not in front of the face.
    const turn = 1.5 * Math.PI * 2;
    for (let i = 0; i <= 28; i++) {
      const a = (i / 28) * turn;
      pts.push([R * Math.cos(a), L + 0.04 * (a / (Math.PI * 2)), R * Math.sin(a)]);
    }
    const a = turn;
    const end = pts[pts.length - 1]!;
    // Inward, towards the coil's middle, and back up out of it.
    const inward: [number, number, number] = [-Math.cos(a), 0, -Math.sin(a)];
    const neck: [number, number, number] = [end[0] + inward[0] * 0.015, end[1] - 0.08, end[2] + inward[2] * 0.015];
    const head: [number, number, number] = [end[0] + inward[0] * 0.03, end[1] - 0.16, end[2] + inward[2] * 0.03];
    pts.push(neck);
    const body = profiledTube([...pts, head], 0.0145, (u) => Math.min(1, 0.22 + u * 6) * (u > 0.94 ? 1 - (u - 0.94) * 4 : 1), M.serpent, 240, 10);
    return group(body, cobraHead(head, inward, [0, -1, 0]));
  },
});
