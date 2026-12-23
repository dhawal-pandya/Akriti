import { BufferAttribute, BufferGeometry, Float32BufferAttribute, Matrix4, Mesh, Object3D, SkinnedMesh, Uint16BufferAttribute, Vector3, type Material } from 'three';
import { GARMENT_MAP, type GarmentDef, type PleatsSpec } from '../../data/garments/garments';
import type { GarmentInstance } from '../../types/figure';
import type { JointHandle } from '../rigging/limbRig';
import type { RigBinding } from '../rigging/rigBinding';
import type { ClothSpec } from './clothSolve';
import { buildFitted, coverage, type FittedBuild, type Landmarks } from './fitted';
import { surfaceOf, type Surface } from './garmentSurface';
import { GARMENT_ATTRIBUTE, textileMaterial } from './textiles';

/**
 * A figure's garments in the scene (Roadmap 2, Phase 10), rebuilt from store
 * data and never the source of truth. Fitted parts are skinned meshes on the
 * body's own skeleton, carrying the body's morphs; hanging parts are cloth
 * sheets on a joint, settled by the drape worker.
 */

interface Sheet {
  id: string;
  anchor: Object3D;
  mesh: Mesh;
  spec: ClothSpec;
  pinned: Float32Array;
  /** The skeleton bone carrying the sheet (index into the body's skeleton), or -1. */
  bone: number;
  /** Pins ride the fitted garment: each pin's garment vertex, and its offset from it (sheet frame). */
  pinOn: { mesh: SkinnedMesh; vertex: Int32Array; offset: Float32Array } | null;
  /** Unchanged for the sheet's life: a drape result for an older sheet is dropped. */
  stamp: object;
}

interface Built {
  key: string;
  fitted: { mesh: SkinnedMesh; morphIndex: number[] }[];
  sheets: Sheet[];
  cover: Float32Array;
  material: Material;
}

export class FigureGarments {
  private readonly built = new Map<string, Built>();
  private base: Surface | null = null;
  private readonly toRoot: Matrix4;
  private readonly marks: Landmarks;

  constructor(
    private readonly body: SkinnedMesh,
    binding: RigBinding,
    private readonly resolve: (jointId: string) => JointHandle | null,
    root: Object3D,
  ) {
    root.updateMatrixWorld(true);
    this.toRoot = new Matrix4().copy(root.matrixWorld).invert().multiply(body.matrixWorld);
    this.marks = (id) => {
      const m = binding.restInRoot.get(id);
      if (!m) throw new Error(`No joint ${id} for a garment`);
      const p = new Vector3().setFromMatrixPosition(m);
      return [p.x, p.y, p.z];
    };
  }

  private surface(): Surface {
    return (this.base ??= surfaceOf(this.body.geometry, this.toRoot));
  }

  /** Builds and drops garments to match the figure's list. Returns whether anything changed. */
  sync(garments: readonly GarmentInstance[]): boolean {
    let changed = false;
    const live = new Set(garments.map((g) => g.id));
    for (const [id, b] of this.built)
      if (!live.has(id)) {
        this.drop(b);
        this.built.delete(id);
        changed = true;
      }
    for (const g of garments) {
      const def = GARMENT_MAP.get(g.garmentId);
      const key = JSON.stringify([g.garmentId, g.colours ?? null]);
      const had = this.built.get(g.id);
      if (had?.key === key) continue;
      if (had) this.drop(had);
      this.built.delete(g.id);
      changed = true;
      if (def) this.built.set(g.id, this.build(g, def, key));
    }
    if (changed) this.syncMorphs();
    return changed;
  }

  private build(g: GarmentInstance, def: GarmentDef, key: string): Built {
    const look = { ...def.look, ...(g.colours?.base ? { base: g.colours.base } : {}), ...(g.colours?.border ? { border: g.colours.border } : {}) };
    const material = textileMaterial(look, `garment:${def.id}`);
    const units = 1 / new Vector3().setFromMatrixScale(this.toRoot).x;
    const fit = buildFitted(this.surface(), def.fitted, this.marks, units);
    const mesh = fittedMesh(fit, this.body, material);
    mesh.name = `garment:${g.id}`;
    mesh.userData.garmentId = g.id;
    this.body.parent?.add(mesh);
    const sheets = def.hanging.map((h, k) => this.sheet(`garment:${g.id}:${k}`, h, fit, material, mesh));
    return { key, fitted: [{ mesh, morphIndex: fit.surface.morphIndex }], sheets, cover: coverage(this.surface(), def.fitted, this.marks), material };
  }

  /** A pleat fan hanging from the front of the fitted waist, carried by the pelvis. */
  private sheet(id: string, spec: PleatsSpec, fit: FittedBuild, material: Material, fitted: SkinnedMesh): Sheet {
    const s = fit.surface;
    // The waist's front centre on the garment (root space at rest).
    let best = -1;
    for (const v of fit.topLoop) {
      const x = s.rest[v * 3]!, z = s.rest[v * 3 + 2]!;
      if (Math.abs(x) < 0.03 && (best < 0 || z > s.rest[best * 3 + 2]!)) best = v;
    }
    const front = new Vector3(s.pos[best * 3]!, s.pos[best * 3 + 1]!, s.pos[best * 3 + 2]!).applyMatrix4(this.toRoot);
    const pelvis = new Vector3(...this.marks('pelvis'));
    const bottomY = this.marks(spec.bottom.from)[1] + (this.marks(spec.bottom.to)[1] - this.marks(spec.bottom.from)[1]) * spec.bottom.t;
    const top = front.clone().add(new Vector3(0, -0.012, 0.004)).sub(pelvis);
    const length = Math.max(0.1, front.y - 0.012 - bottomY);
    const cloth = pleatSheet(spec, [top.x, top.y, top.z], length);

    const anchor = new Object3D();
    anchor.name = `garment-anchor:${id}`;
    const handle = this.resolve('pelvis');
    if (handle) {
      handle.bone.add(anchor);
      anchor.quaternion.copy(handle.anchor).invert();
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(cloth.spec.rest.slice(), 3));
    geometry.setAttribute(GARMENT_ATTRIBUTE, new Float32BufferAttribute(cloth.place, 2));
    geometry.setIndex(gridIndex(cloth.spec.cols, cloth.spec.rows));
    geometry.computeVertexNormals();
    const mesh = new Mesh(geometry, material);
    mesh.name = id;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    anchor.add(mesh);
    const bone = handle ? this.body.skeleton.bones.indexOf(handle.bone) : -1;
    // Each pin hangs from the nearest point of the garment's waist (as it is at rest), at the same offset.
    const pins = cloth.spec.pins.length;
    const vertex = new Int32Array(pins);
    const offset = new Float32Array(pins * 3);
    const at = new Vector3();
    for (let k = 0; k < pins; k++) {
      const pin = new Vector3(cloth.pinned[k * 3]!, cloth.pinned[k * 3 + 1]!, cloth.pinned[k * 3 + 2]!).add(pelvis);
      let near = -1;
      let nearD = Infinity;
      for (const v of fit.topLoop) {
        at.set(s.pos[v * 3]!, s.pos[v * 3 + 1]!, s.pos[v * 3 + 2]!).applyMatrix4(this.toRoot);
        const d = (at.x - pin.x) ** 2 + (at.z - pin.z) ** 2 * 0.2;
        if (d < nearD && at.z > pelvis.z) {
          nearD = d;
          near = v;
        }
      }
      vertex[k] = near;
      at.set(s.pos[near * 3]!, s.pos[near * 3 + 1]!, s.pos[near * 3 + 2]!).applyMatrix4(this.toRoot);
      offset.set([pin.x - at.x, pin.y - at.y, pin.z - at.z], k * 3);
    }
    return { id, anchor, mesh, spec: cloth.spec, pinned: cloth.pinned, bone, pinOn: near0(vertex) ? null : { mesh: fitted, vertex, offset }, stamp: {} };
  }

  /** The body's morph influences (sculpt, face) copied to the fitted parts. */
  syncMorphs(): void {
    const from = this.body.morphTargetInfluences;
    if (!from) return;
    for (const b of this.built.values())
      for (const { mesh, morphIndex } of b.fitted) {
        const to = mesh.morphTargetInfluences;
        if (!to) continue;
        const kept = mesh.userData.morphIndex as number[];
        kept.forEach((m, j) => (to[j] = from[morphIndex[m] ?? m] ?? 0));
      }
  }

  /** How far each body vertex is covered by fitted cloth (m), or null when nothing is worn. */
  cover(): Float32Array | null {
    if (!this.built.size) return null;
    const out = new Float32Array(this.surface().n);
    for (const b of this.built.values()) for (let i = 0; i < out.length; i++) out[i] = Math.max(out[i]!, b.cover[i]!);
    return out;
  }

  /** Identifies what is worn (colliders are built per body and garments). */
  signature(): string {
    return [...this.built.values()].map((b) => b.key).join('|');
  }

  /** Hanging sheets shown, for the drape. */
  sheets(): Sheet[] {
    const out: Sheet[] = [];
    for (const b of this.built.values()) for (const s of b.sheets) if (s.anchor.parent) out.push(s);
    return out;
  }

  /**
   * Where a sheet's pins are now, in its own frame: on the fitted garment as
   * posed (skinned here, with its morphs), so the pleats stay tucked in the
   * waistband whichever way the pelvis and spine turn.
   */
  pinsNow(sheet: Sheet): Float32Array {
    const on = sheet.pinOn;
    if (!on) return sheet.pinned;
    const toSheet = new Matrix4().copy(sheet.mesh.matrixWorld).invert().multiply(on.mesh.matrixWorld);
    const out = new Float32Array(on.vertex.length * 3);
    const v = new Vector3();
    for (let k = 0; k < on.vertex.length; k++) {
      on.mesh.getVertexPosition(on.vertex[k]!, v).applyMatrix4(toSheet);
      out.set([v.x + on.offset[k * 3]!, v.y + on.offset[k * 3 + 1]!, v.z + on.offset[k * 3 + 2]!], k * 3);
    }
    return out;
  }

  /** A settled sheet (points in its own frame), unless the sheet was rebuilt since. */
  apply(id: string, stamp: object, points: Float32Array): void {
    for (const b of this.built.values())
      for (const s of b.sheets) {
        if (s.id !== id || s.stamp !== stamp) continue;
        const attr = s.mesh.geometry.getAttribute('position') as BufferAttribute;
        (attr.array as Float32Array).set(points);
        attr.needsUpdate = true;
        s.mesh.geometry.computeVertexNormals();
        s.mesh.geometry.computeBoundingSphere();
      }
  }

  meshes(): Mesh[] {
    return [...this.built.values()].flatMap((b) => [...b.fitted.map((f) => f.mesh), ...b.sheets.map((s) => s.mesh)]);
  }

  private drop(b: Built): void {
    for (const { mesh } of b.fitted) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
    }
    for (const s of b.sheets) {
      s.anchor.removeFromParent();
      s.mesh.geometry.dispose();
    }
    b.material.dispose();
  }

  dispose(): void {
    for (const b of this.built.values()) this.drop(b);
    this.built.clear();
  }
}

const near0 = (vertex: Int32Array) => vertex.some((v) => v < 0);

/** The fitted surface as a skinned mesh on the body's skeleton. */
function fittedMesh(fit: FittedBuild, body: SkinnedMesh, material: Material): SkinnedMesh {
  const s = fit.surface;
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(s.pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(s.nrm, 3));
  g.setAttribute('skinIndex', new Uint16BufferAttribute(s.bones, 4));
  g.setAttribute('skinWeight', new Float32BufferAttribute(s.weights, 4));
  const place = new Float32Array(s.n * 2);
  for (let i = 0; i < s.n; i++) {
    place[i * 2] = fit.fromHem[i]!;
    place[i * 2 + 1] = fit.fromTop[i]!;
  }
  g.setAttribute(GARMENT_ATTRIBUTE, new Float32BufferAttribute(place, 2));
  g.setIndex(new BufferAttribute(s.index, 1));
  // Only the body's morphs that move this part of the skin.
  const kept: number[] = [];
  s.morphPos.forEach((m, j) => {
    if (m.some((v) => Math.abs(v) > 1e-6)) kept.push(j);
  });
  if (kept.length) {
    g.morphAttributes.position = kept.map((j) => new Float32BufferAttribute(s.morphPos[j]!, 3));
    g.morphAttributes.normal = kept.map((j) => new Float32BufferAttribute(s.morphNrm[j]!, 3));
    g.morphTargetsRelative = true;
  }
  const mesh = new SkinnedMesh(g, material);
  mesh.position.copy(body.position);
  mesh.quaternion.copy(body.quaternion);
  mesh.scale.copy(body.scale);
  mesh.bind(body.skeleton, body.bindMatrix);
  mesh.updateMorphTargets();
  mesh.userData.morphIndex = kept;
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * A pleat fan: columns folded back and forth (an accordion), gathered at the
 * waist and opening towards the bottom. Every fold keeps one width of cloth;
 * where the fan is narrow the folds stand deeper. Rest shape in the anchor's
 * frame (metres from the pelvis, figure axes).
 */
export function pleatSheet(spec: PleatsSpec, top: [number, number, number], length: number): { spec: ClothSpec; pinned: Float32Array; place: Float32Array } {
  const cols = spec.pleats * 2 + 1;
  const rows = Math.max(3, Math.round(length / spec.spacing) + 1);
  const dxBottom = spec.widthBottom / (cols - 1);
  const fold = Math.hypot(dxBottom, spec.depth);
  const rest = new Float32Array(cols * rows * 3);
  const place = new Float32Array(cols * rows * 2);
  const step = length / (rows - 1);
  for (let r = 0; r < rows; r++) {
    const t = r / (rows - 1);
    const w = spec.widthTop + (spec.widthBottom - spec.widthTop) * Math.pow(t, 0.6);
    const dx = w / (cols - 1);
    const deep = Math.sqrt(Math.max(0, fold * fold - dx * dx));
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      rest[i * 3] = top[0] - w / 2 + c * dx;
      rest[i * 3 + 1] = top[1] - r * step;
      rest[i * 3 + 2] = top[2] + (c % 2 ? deep : 0);
      place[i * 2] = (rows - 1 - r) * step;
      place[i * 2 + 1] = c * fold;
    }
  }
  const pins = Array.from({ length: cols }, (_, c) => c);
  const pinned = new Float32Array(cols * 3);
  pins.forEach((p, k) => pinned.set(rest.subarray(p * 3, p * 3 + 3), k * 3));
  return { spec: { cols, rows, rest, pins, radius: 0.004, bend: spec.bend }, pinned, place };
}

function gridIndex(cols: number, rows: number): number[] {
  const out: number[] = [];
  for (let r = 0; r + 1 < rows; r++)
    for (let c = 0; c + 1 < cols; c++) {
      const a = r * cols + c;
      out.push(a, a + cols, a + 1, a + 1, a + cols, a + cols + 1);
    }
  return out;
}
