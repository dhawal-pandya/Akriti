import { CatmullRomCurve3, DoubleSide, Group, Mesh, TubeGeometry, Vector3, MeshStandardMaterial, type BufferGeometry, type Material, type Object3D } from 'three';

/**
 * Shared building blocks for procedural assets: one set of materials reused by
 * every asset (few draw-state changes) and helpers to place primitives.
 */

export const mat = (color: string, roughness: number, metalness = 0, side?: typeof DoubleSide): MeshStandardMaterial =>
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
  rudraksha: mat('#5b3421', 0.75),
  marigold: mat('#f08a1c', 0.65),
  hibiscus: mat('#b3242b', 0.6),
  serpent: mat('#46553f', 0.45, 0.1),
  serpentBelly: mat('#b9ae86', 0.55),
  rope: mat('#9a6a3a', 0.85),
  copper: mat('#b06a3b', 0.35, 0.7),
  leather: mat('#5a3a26', 0.8),
  cloth: mat('#b23a2e', 0.75, 0, DoubleSide),
  dark: mat('#221c18', 0.7),
  feather: mat('#1f6f6a', 0.5, 0.15, DoubleSide),
  featherEye: mat('#1b2f8a', 0.4, 0.2, DoubleSide),
  palmLeaf: mat('#d9c79a', 0.8),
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
  g.add(...children);
  return g;
};

export const DEG = Math.PI / 180;


type P3 = [number, number, number];

/** A tube along a smooth curve through `points`. */
export function tube(points: P3[], radius: number, material: Material, closed = false, segments = 48, radial = 8) {
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)), closed, 'centripetal');
  return part(new TubeGeometry(curve, segments, radius, radial, closed), material);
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
