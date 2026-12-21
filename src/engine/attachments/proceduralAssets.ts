import {
  BoxGeometry,
  CapsuleGeometry,
  CatmullRomCurve3,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  Shape,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  type BufferGeometry,
  type Material,
  type Object3D,
} from 'three';

/**
 * Procedural attachment assets (Phase 3 starter set). Each builder returns a
 * Group in the asset's own frame:
 *  - head assets: the head joint's frame (figure axes at the head bone,
 *    metres) — sized for the bundled bodies (skull top ≈ +0.21 m);
 *  - held objects: origin = grip point, +Y = shaft / main axis.
 * Builders run once per asset; instances are clones sharing geometry and the
 * shared materials below (cheap, few draw calls).
 */

const mat = (color: string, roughness: number, metalness = 0, side?: typeof DoubleSide): MeshStandardMaterial =>
  new MeshStandardMaterial({ color, roughness, metalness, ...(side ? { side } : {}) });

export const ASSET_MATERIALS = {
  hair: mat('#2b221d', 0.85, 0, DoubleSide),
  gold: mat('#c9a24a', 0.35, 0.75, DoubleSide),
  steel: mat('#aeb4bd', 0.3, 0.8),
  wood: mat('#6b4a2b', 0.7),
  ivory: mat('#ece4cf', 0.5),
  bone: mat('#ddd2b8', 0.6, 0, DoubleSide),
  skin: mat('#b98a62', 0.6),
  lotus: mat('#e59ab4', 0.55, 0, DoubleSide),
  leaf: mat('#3f7a3a', 0.7),
  yellow: mat('#e6c44a', 0.5),
  missing: new MeshStandardMaterial({ color: '#d9468f', roughness: 0.6, wireframe: true }),
};

function part(geometry: BufferGeometry, material: Material, position: [number, number, number] = [0, 0, 0], rotation: [number, number, number] = [0, 0, 0], scale?: [number, number, number]) {
  const m = new Mesh(geometry, material);
  m.position.set(...position);
  m.rotation.set(...rotation);
  if (scale) m.scale.set(...scale);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/**
 * A crescent: the outer disc minus a disc shifted upwards, so it is thickest
 * at the bottom and tapers to two horns pointing up (the moon in Shiva's
 * hair). Lies in the XY plane, facing +Z, centred on its depth.
 */
function crescentGeometry(outer = 0.045, inner = 0.0411, shift = 0.0081, depth = 0.007): BufferGeometry {
  // Where the two circles cross: the horn tips.
  const hornY = (outer * outer - inner * inner + shift * shift) / (2 * shift);
  const hornX = Math.sqrt(outer * outer - hornY * hornY);
  const shape = new Shape();
  const a = Math.atan2(hornY, hornX);
  shape.absarc(0, 0, outer, a, Math.PI - a, true); // underside, right horn → left horn
  const b = Math.atan2(hornY - shift, -hornX);
  shape.absarc(0, shift, inner, b, 3 * Math.PI - b, false); // inner edge back to the right horn
  const g = new ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.0015, bevelSegments: 2, curveSegments: 32 });
  // Origin just above the belly, so the mount point sits it on the skull.
  g.translate(0, outer - 0.018, -depth / 2);
  return g;
}

const group = (...children: Object3D[]) => {
  const g = new Group();
  g.add(...children);
  return g;
};

const DEG = Math.PI / 180;

/** Hair cap over the skull, tilted back so it clears the forehead and covers the occiput. */
function hairCap(thetaLength = 0.56 * Math.PI) {
  return part(new SphereGeometry(0.108, 32, 16, 0, Math.PI * 2, 0, thetaLength), ASSET_MATERIALS.hair, [0, 0.104, 0.004], [-30 * DEG, 0, 0], [1.03, 1.05, 1.16]);
}

const BUILDERS: Record<string, () => Group> = {
  'hair-short': () => group(hairCap()),

  'hair-long': () =>
    group(
      hairCap(),
      // Open half-tube down the back, flaring slightly.
      part(new CylinderGeometry(0.1, 0.125, 0.34, 24, 1, true, Math.PI - 1.75, 3.5), ASSET_MATERIALS.hair, [0, -0.06, -0.025], [-8 * DEG, 0, 0]),
    ),

  'hair-jata': () => {
    const g = group(hairCap(0.6 * Math.PI));
    // Coiled topknot: stacked rings narrowing upwards.
    const rings: [number, number, number][] = [
      [0.052, 0.022, 0.215],
      [0.045, 0.021, 0.245],
      [0.036, 0.019, 0.272],
      [0.025, 0.016, 0.295],
    ];
    for (const [r, tube, y] of rings) g.add(part(new TorusGeometry(r, tube, 10, 28), ASSET_MATERIALS.hair, [0, y, -0.01], [Math.PI / 2, 0, 0]));
    g.add(part(new SphereGeometry(0.022, 14, 10), ASSET_MATERIALS.hair, [0, 0.312, -0.01]));
    // Locks falling down the back.
    for (let i = -2; i <= 2; i++) {
      g.add(part(new CapsuleGeometry(0.012, 0.24, 4, 8), ASSET_MATERIALS.hair, [i * 0.03, -0.04, -0.095 + Math.abs(i) * 0.008], [-12 * DEG, 0, i * 4 * DEG]));
    }
    return g;
  },

  'crown-mukut': () =>
    group(
      // Tapering body over an oval head, band at the hairline, stepped top and finial.
      part(new CylinderGeometry(0.056, 0.094, 0.16, 28, 1, true), ASSET_MATERIALS.gold, [0, 0.215, 0.012], [0, 0, 0], [1, 1, 1.12]),
      part(new TorusGeometry(0.095, 0.01, 8, 36), ASSET_MATERIALS.gold, [0, 0.14, 0.012], [Math.PI / 2, 0, 0], [1, 1.12, 1]),
      part(new TorusGeometry(0.057, 0.007, 8, 32), ASSET_MATERIALS.gold, [0, 0.295, 0.012], [Math.PI / 2, 0, 0], [1, 1.12, 1]),
      part(new CylinderGeometry(0.03, 0.05, 0.035, 20), ASSET_MATERIALS.gold, [0, 0.313, 0.012]),
      part(new ConeGeometry(0.02, 0.075, 16), ASSET_MATERIALS.gold, [0, 0.367, 0.012]),
      // Front medallion.
      part(new CylinderGeometry(0.026, 0.026, 0.007, 20), ASSET_MATERIALS.gold, [0, 0.205, 0.1], [Math.PI / 2 - 0.24, 0, 0]),
    ),

  headband: () => group(part(new TorusGeometry(0.1, 0.008, 8, 36), ASSET_MATERIALS.gold, [0, 0.135, 0.008], [Math.PI / 2 + 0.17, 0, 0], [1, 1.1, 1])),

  'crescent-moon': () => group(part(crescentGeometry(), ASSET_MATERIALS.ivory)),

  trishul: () => {
    const g = group(
      part(new CylinderGeometry(0.011, 0.011, 1.5, 12), ASSET_MATERIALS.wood, [0, 0.2, 0]),
      part(new SphereGeometry(0.016, 12, 8), ASSET_MATERIALS.steel, [0, -0.55, 0]),
      part(new BoxGeometry(0.05, 0.024, 0.024), ASSET_MATERIALS.steel, [0, 0.95, 0]),
      part(new CylinderGeometry(0.014, 0.02, 0.06, 12), ASSET_MATERIALS.steel, [0, 0.99, 0]),
      part(new ConeGeometry(0.018, 0.2, 12), ASSET_MATERIALS.steel, [0, 1.12, 0]),
    );
    for (const s of [-1, 1]) {
      const curve = new CatmullRomCurve3([
        new Vector3(0, 0.96, 0),
        new Vector3(s * 0.06, 0.98, 0),
        new Vector3(s * 0.085, 1.05, 0),
        new Vector3(s * 0.075, 1.15, 0),
      ]);
      g.add(part(new TubeGeometry(curve, 16, 0.009, 8), ASSET_MATERIALS.steel));
      g.add(part(new ConeGeometry(0.0095, 0.04, 8), ASSET_MATERIALS.steel, [s * 0.072, 1.17, 0], [0, 0, s * 0.15]));
    }
    return g;
  },

  damaru: () =>
    group(
      part(new CylinderGeometry(0.05, 0.012, 0.065, 24), ASSET_MATERIALS.wood, [0, 0.0325, 0]),
      part(new CylinderGeometry(0.012, 0.05, 0.065, 24), ASSET_MATERIALS.wood, [0, -0.0325, 0]),
      part(new CylinderGeometry(0.051, 0.051, 0.004, 24), ASSET_MATERIALS.ivory, [0, 0.066, 0]),
      part(new CylinderGeometry(0.051, 0.051, 0.004, 24), ASSET_MATERIALS.ivory, [0, -0.066, 0]),
      part(new TorusGeometry(0.014, 0.004, 6, 16), ASSET_MATERIALS.gold, [0, 0, 0], [Math.PI / 2, 0, 0]),
    ),

  lotus: () => {
    const g = group(
      part(new CylinderGeometry(0.005, 0.006, 0.26, 8), ASSET_MATERIALS.leaf, [0, 0.03, 0]),
      part(new SphereGeometry(0.018, 14, 10), ASSET_MATERIALS.yellow, [0, 0.175, 0], [0, 0, 0], [1, 0.6, 1]),
    );
    const petals = (count: number, tilt: number, len: number, offset: number) => {
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + offset;
        const p = part(new SphereGeometry(1, 12, 8), ASSET_MATERIALS.lotus, [0, 0, 0], [0, 0, 0], [0.018, len, 0.008]);
        const pivot = new Group();
        pivot.position.set(0, 0.165, 0);
        pivot.rotation.set(0, a, 0);
        const tiltG = new Group();
        tiltG.rotation.set(tilt, 0, 0);
        p.position.set(0, len, 0);
        tiltG.add(p);
        pivot.add(tiltG);
        g.add(pivot);
      }
    };
    petals(9, 1.05, 0.045, 0);
    petals(7, 0.55, 0.04, 0.4);
    return g;
  },

  chakra: () => {
    const g = group(
      part(new TorusGeometry(0.085, 0.01, 10, 40), ASSET_MATERIALS.gold),
      part(new CylinderGeometry(0.02, 0.02, 0.016, 20), ASSET_MATERIALS.gold, [0, 0, 0], [Math.PI / 2, 0, 0]),
    );
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.add(part(new BoxGeometry(0.006, 0.07, 0.006), ASSET_MATERIALS.gold, [Math.sin(a) * 0.05, Math.cos(a) * 0.05, 0], [0, 0, -a]));
    }
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      g.add(part(new ConeGeometry(0.008, 0.024, 6), ASSET_MATERIALS.gold, [Math.sin(a) * 0.104, Math.cos(a) * 0.104, 0], [0, 0, -a]));
    }
    return g;
  },

  kapala: () => {
    // Bowl opening towards +Y, its base at the origin (rests on the palm).
    const profile = [
      new Vector2(0, 0),
      new Vector2(0.03, 0.004),
      new Vector2(0.055, 0.02),
      new Vector2(0.068, 0.045),
      new Vector2(0.07, 0.06),
      new Vector2(0.066, 0.062),
    ];
    return group(part(new LatheGeometry(profile, 28), ASSET_MATERIALS.bone, [0, 0, 0], [0, 0, 0], [1, 1, 1.15]));
  },
};

const MISSING = () => group(part(new BoxGeometry(0.08, 0.08, 0.08), ASSET_MATERIALS.missing));

const cache = new Map<string, Group>();

/** A new instance of an asset (geometry shared with other instances). Unknown sources give a visible placeholder. */
export function instantiateAsset(source: string | undefined): { object: Group; missing: boolean } {
  const key = source?.startsWith('procedural:') ? source.slice('procedural:'.length) : '';
  const builder = BUILDERS[key];
  const cacheKey = builder ? key : '__missing__';
  let proto = cache.get(cacheKey);
  if (!proto) {
    proto = (builder ?? MISSING)();
    cache.set(cacheKey, proto);
  }
  return { object: proto.clone(), missing: !builder };
}

export const PROCEDURAL_BUILDERS = Object.keys(BUILDERS);
