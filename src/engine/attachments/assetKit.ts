import { CatmullRomCurve3, Color, DoubleSide, Group, Mesh, TubeGeometry, Vector3, MeshPhysicalMaterial, MeshStandardMaterial, type BufferGeometry, type Material, type Object3D } from 'three';

/**
 * Shared building blocks for procedural assets: one set of materials reused by
 * every asset (few draw-state changes) and helpers to place primitives.
 */

export const mat = (color: string, roughness: number, metalness = 0, side?: typeof DoubleSide): MeshStandardMaterial =>
  new MeshStandardMaterial({ color, roughness, metalness, ...(side ? { side } : {}) });

export const ASSET_MATERIALS = {
  hair: Object.assign(mat('#2b221d', 0.85, 0, DoubleSide), { name: 'hair' }),
  // Metals are fully metallic: their colour is what they reflect (Phase 9 gives them surroundings to reflect).
  gold: Object.assign(mat('#dcae55', 0.3, 1, DoubleSide), { name: 'gold' }),
  steel: Object.assign(mat('#c2c7cc', 0.26, 1), { name: 'steel' }),
  wood: mat('#6b4a2b', 0.7),
  ivory: mat('#ece4cf', 0.5),
  bone: mat('#ddd2b8', 0.6, 0, DoubleSide),
  skin: mat('#b98a62', 0.6),
  lotus: mat('#e59ab4', 0.55, 0, DoubleSide),
  leaf: mat('#3f7a3a', 0.7),
  yellow: mat('#e6c44a', 0.5),
  rudraksha: mat('#5b3421', 0.75),
  marigold: mat('#f08a1c', 0.65),
  hibiscus: mat('#b3242b', 0.6),
  serpent: mat('#46553f', 0.45, 0.1),
  serpentBelly: mat('#b9ae86', 0.55),
  rope: mat('#9a6a3a', 0.85),
  copper: Object.assign(mat('#c7835a', 0.35, 1), { name: 'copper' }),
  /** Set stones: polished, under a clear coat that catches the light. */
  ruby: new MeshPhysicalMaterial({ name: 'ruby', color: '#9e0f22', roughness: 0.12, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02, ior: 1.76 }),
  leather: mat('#5a3a26', 0.8),
  cloth: mat('#b23a2e', 0.75, 0, DoubleSide),
  dark: mat('#221c18', 0.7),
  feather: mat('#1f6f6a', 0.5, 0.15, DoubleSide),
  featherEye: mat('#1b2f8a', 0.4, 0.2, DoubleSide),
  palmLeaf: mat('#d9c79a', 0.8),
  sweet: mat('#e9a53a', 0.85),
  horn: mat('#3b3330', 0.42, 0.05),
  flame: Object.assign(mat('#ff9a2e', 0.6, 0, DoubleSide), { emissive: new Color('#ff6a00'), emissiveIntensity: 0.9 }),
  flameCore: Object.assign(mat('#ffe08a', 0.5), { emissive: new Color('#ffc23d'), emissiveIntensity: 1 }),
  missing: new MeshStandardMaterial({ color: '#d9468f', roughness: 0.6, wireframe: true }),
};

export function part(geometry: BufferGeometry, material: Material, position: [number, number, number] = [0, 0, 0], rotation: [number, number, number] = [0, 0, 0], scale?: [number, number, number]) {
  const m = new Mesh(geometry, material);
  m.position.set(...position);
  m.rotation.set(...rotation);
  if (scale) m.scale.set(...scale);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export const group = (...children: Object3D[]) => {
  const g = new Group();
  // add() with nothing logs an error in three.js; builders often start empty.
  if (children.length) g.add(...children);
  return g;
};

export const DEG = Math.PI / 180;


type P3 = [number, number, number];

/** A tube along a smooth curve through `points`. */
export function tube(points: P3[], radius: number, material: Material, closed = false, segments = 48, radial = 8) {
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)), closed, 'centripetal');
  return part(new TubeGeometry(curve, segments, radius, radial, closed), material);
}

/** A tube narrowing from `radius` at the start to `radius × end` at the tip (locks, tails). */
export function taperedTube(points: P3[], radius: number, end: number, material: Material, segments = 32, radial = 7) {
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)), false, 'centripetal');
  const geometry = new TubeGeometry(curve, segments, radius, radial, false);
  const pos = geometry.getAttribute('position');
  const c = new Vector3();
  for (let i = 0; i <= segments; i++) {
    curve.getPointAt(i / segments, c);
    const k = 1 + (end - 1) * (i / segments);
    for (let j = 0; j <= radial; j++) {
      const v = i * (radial + 1) + j;
      pos.setXYZ(v, c.x + (pos.getX(v) - c.x) * k, c.y + (pos.getY(v) - c.y) * k, c.z + (pos.getZ(v) - c.z) * k);
    }
  }
  geometry.computeVertexNormals();
  return part(geometry, material);
}

/** Evenly spaced points along a smooth curve through `points`. */
export function spaced(points: P3[], spacing: number, closed = false): { at: Vector3; tangent: Vector3 }[] {
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)), closed, 'centripetal');
  const n = Math.max(2, Math.round(curve.getLength() / spacing));
  const out: { at: Vector3; tangent: Vector3 }[] = [];
  for (let i = 0; i < (closed ? n : n + 1); i++) {
    const u = i / n;
    out.push({ at: curve.getPointAt(u), tangent: curve.getTangentAt(u) });
  }
  return out;
}

const hairMaterials = new Map<string, MeshStandardMaterial>();
/** Hair material in a colour (shared per colour; never disposed). */
export function hairMaterial(colour: string): MeshStandardMaterial {
  let m = hairMaterials.get(colour);
  if (!m) hairMaterials.set(colour, (m = Object.assign(mat(colour, 0.85, 0, DoubleSide), { name: 'hair' })));
  return m;
}
