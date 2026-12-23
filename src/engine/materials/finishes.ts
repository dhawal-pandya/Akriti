import {
  CanvasTexture,
  Color,
  DoubleSide,
  FrontSide,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  RepeatWrapping,
  ShaderMaterial,
  SRGBColorSpace,
  type Material,
  type Mesh,
  type Object3D,
  type Side,
} from 'three';

/**
 * A finish for the whole composition (Phase 9): as it is, or as a *murti*
 * cast in bronze or carved in stone. Bodies, hair, ornaments and held
 * objects all take the finish, as in a single casting; the floor and the
 * studio's helpers do not.
 */
export type Finish = 'natural' | 'bronze' | 'stone';
export const FINISHES: readonly Finish[] = ['natural', 'bronze', 'stone'];

interface FinishLook {
  /** Strand hair keeps its own shader; it takes this colour. */
  strand: string;
  make: (side: Side) => MeshStandardMaterial;
}

let speckle: CanvasTexture | null | undefined;
/** Fine light flecks in dark stone (granite), drawn once; null without a DOM (tests). */
function stoneSpeckle(): CanvasTexture | null {
  if (speckle !== undefined) return speckle;
  if (typeof document === 'undefined') return (speckle = null);
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return (speckle = null);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);
  // Deterministic, so every render and export is the same.
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 2600; i++) {
    const v = 150 + Math.floor(rand() * 105);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(Math.floor(rand() * size), Math.floor(rand() * size), 1 + Math.floor(rand() * 2), 1 + Math.floor(rand() * 2));
  }
  const t = new CanvasTexture(canvas);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(6, 6);
  t.colorSpace = SRGBColorSpace;
  t.name = 'akriti-stone-speckle';
  return (speckle = t);
}

const LOOKS: Record<Exclude<Finish, 'natural'>, FinishLook> = {
  // Chola bronze: warm brown metal, polished where hands and light fall on it.
  bronze: {
    strand: '#6e4a28',
    make: (side) => new MeshStandardMaterial({ name: 'akriti-finish-bronze', color: '#8c6842', metalness: 1, roughness: 0.4, side }),
  },
  // Dark temple stone (granite), oiled from worship: a soft sheen over a matte stone.
  stone: {
    strand: '#3a3835',
    make: (side) =>
      new MeshPhysicalMaterial({
        name: 'akriti-finish-stone',
        color: '#3d3b38',
        map: stoneSpeckle(),
        metalness: 0,
        roughness: 0.62,
        clearcoat: 0.6,
        clearcoatRoughness: 0.32,
        side,
      }),
  },
};

const made = new Map<string, MeshStandardMaterial>();
const finishSet = new WeakSet<Material>();

/** The finish's material for a side (shared: few materials, few draw-state changes). */
export function finishMaterial(finish: Exclude<Finish, 'natural'>, side: Side): MeshStandardMaterial {
  const key = `${finish}:${side === FrontSide ? 'front' : 'double'}`;
  let m = made.get(key);
  if (!m) {
    m = LOOKS[finish].make(side === FrontSide ? FrontSide : DoubleSide);
    finishSet.add(m);
    made.set(key, m);
  }
  return m;
}

/** Every finish material made so far (for reflections). */
export function finishMaterials(): MeshStandardMaterial[] {
  for (const f of ['bronze', 'stone'] as const) for (const s of [FrontSide, DoubleSide]) finishMaterial(f, s);
  return [...made.values()];
}

export const isFinishMaterial = (m: Material) => finishSet.has(m);

const isStrand = (m: Material): m is ShaderMaterial => m instanceof ShaderMaterial && m.name === 'strand-hair';

/** The mesh's own material when a finish is showing in its place. */
export function naturalMaterial(mesh: Mesh): Material | Material[] {
  return (mesh.userData.akritiNatural as Material | Material[] | undefined) ?? mesh.material;
}

/**
 * Shows `finish` on every mesh under `root` (or its own materials again, for
 * `natural`). Run it each frame before drawing: it only swaps what changed,
 * and picks up meshes added since (a new item, an extra arm). Returns
 * whether anything changed.
 */
export function applyFinish(root: Object3D, finish: Finish): boolean {
  let changed = false;
  root.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    const current = mesh.material;
    if (Array.isArray(current)) return; // none of ours are multi-material
    if (isStrand(current)) {
      const colour = current.uniforms.uColor!.value as Color;
      const natural = current.userData.akritiNaturalColour as Color | undefined;
      if (finish === 'natural') {
        if (natural) {
          colour.copy(natural);
          delete current.userData.akritiNaturalColour;
          changed = true;
        }
      } else {
        if (!natural) current.userData.akritiNaturalColour = colour.clone();
        const want = new Color(LOOKS[finish].strand);
        if (!colour.equals(want)) {
          colour.copy(want);
          changed = true;
        }
      }
      return;
    }
    if (current instanceof ShaderMaterial) return; // helpers and effects
    if (finish === 'natural') {
      if (isFinishMaterial(current)) {
        const natural = mesh.userData.akritiNatural as Material | undefined;
        if (natural) mesh.material = natural;
        delete mesh.userData.akritiNatural;
        changed = true;
      }
      return;
    }
    const want = finishMaterial(finish, current.side);
    if (current === want) return;
    // Another finish was showing: keep the natural material from before.
    if (!isFinishMaterial(current)) mesh.userData.akritiNatural = current;
    mesh.material = want;
    changed = true;
  });
  return changed;
}

/** Whether an object belongs to the composition (a figure or the scene's items), as opposed to the floor or a helper. */
export const isCompositionRoot = (o: Object3D) => o.name.startsWith('figure:') || o.name === 'scene-objects';
