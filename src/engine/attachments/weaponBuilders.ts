import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  type Group as GroupT,
} from 'three';
import { ASSET_MATERIALS as M, DEG, group, part, tube } from './assetKit';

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
