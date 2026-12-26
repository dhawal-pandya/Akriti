import { BufferAttribute, BufferGeometry, Float32BufferAttribute, Matrix4, Mesh, Object3D, SkinnedMesh, Uint16BufferAttribute, Vector3, type MeshPhysicalMaterial } from 'three';
import { GARMENT_MAP, type GarmentDef, type PleatsSpec, type StripSpec } from '../../data/garments/garments';
import type { GarmentInstance } from '../../types/figure';
import type { JointHandle } from '../rigging/limbRig';
import type { RigBinding } from '../rigging/rigBinding';
import type { ClothSpec } from './clothSolve';
import { landmarks, type FittedBuild, type GarmentBody, type Landmarks, type Spot } from './fitted';
import { buildGarments, stackKey, type StackItem } from './garmentBuild';
import { surfaceOf } from './garmentSurface';
import { GARMENT_ATTRIBUTE, PUSH_ATTRIBUTE, REST_ATTRIBUTE, recolour, textileMaterial, type TextileLook } from './textiles';
import type { FittedShape, YieldRequest } from './clothYield';

/**
 * A figure's garments in the scene (Roadmap 2, Phase 10), rebuilt from store
 * data and never the source of truth. Fitted parts are skinned meshes on the
 * body's own skeleton, carrying the body's morphs, built in a worker (and
 * kept, per body and layers); hanging parts are cloth sheets on a joint,
 * settled by the drape worker.
 */

type P3 = readonly [number, number, number];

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
  /** The build's identity (body and the garments beneath), and the colours shown. */
  key: string;
  colours: string;
  fitted: { mesh: SkinnedMesh; morphIndex: number[]; shape: FittedShape }[];
  sheets: Sheet[];
  cover: Float32Array;
  material: MeshPhysicalMaterial;
}

const lookOf = (g: GarmentInstance, def: GarmentDef): TextileLook => ({
  ...def.look,
  ...(g.colours?.base ? { base: g.colours.base } : {}),
  ...(g.colours?.border ? { border: g.colours.border } : {}),
  ...(g.colours?.motif && def.look.buti ? { buti: { ...def.look.buti, colour: g.colours.motif } } : {}),
});

export class FigureGarments {
  private readonly built = new Map<string, Built>();
  private body: GarmentBody | null = null;
  private readonly toRoot: Matrix4;
  private readonly marks: Landmarks;
  private readonly joints: Record<string, P3> = {};
  /** Counts syncs: a build that arrives after a newer sync (or a dispose) is dropped. */
  private request = 0;

  constructor(
    private readonly mesh: SkinnedMesh,
    private readonly binding: RigBinding,
    private readonly resolve: (jointId: string) => JointHandle | null,
    root: Object3D,
    /** The body model's id: builds are kept per body. */
    private readonly bodyKey: string,
    /** Called when garments built in the background are put on. */
    private readonly onChange: () => void,
  ) {
    root.updateMatrixWorld(true);
    this.toRoot = new Matrix4().copy(root.matrixWorld).invert().multiply(mesh.matrixWorld);
    for (const [id, m] of binding.restInRoot) {
      const p = new Vector3().setFromMatrixPosition(m);
      this.joints[id] = [p.x, p.y, p.z];
    }
    this.marks = landmarks(this.joints);
  }

  private garmentBody(): GarmentBody {
    if (this.body) return this.body;
    const bones: Record<string, number> = {};
    for (const [id, bone] of this.binding.bones) bones[id] = this.mesh.skeleton.bones.indexOf(bone);
    const unitsPerMetre = 1 / new Vector3().setFromMatrixScale(this.toRoot).x;
    return (this.body = { surface: surfaceOf(this.mesh.geometry, this.toRoot), joints: this.joints, bones, unitsPerMetre });
  }

  /**
   * Matches the figure's list: drops what is no longer worn and recolours in
   * place at once; builds what is new in the background (then `onChange`).
   * Returns whether anything changed now.
   */
  sync(garments: readonly GarmentInstance[]): boolean {
    const req = ++this.request;
    let changed = false;
    const live = new Set(garments.map((g) => g.id));
    for (const [id, b] of this.built)
      if (!live.has(id)) {
        this.drop(b);
        this.built.delete(id);
        changed = true;
      }
    // Layer by layer (then in list order): each garment is built over those beneath it.
    const stack = garments
      .map((g, k) => ({ g, def: GARMENT_MAP.get(g.garmentId), k }))
      .filter((x): x is { g: GarmentInstance; def: GarmentDef; k: number } => !!x.def)
      .sort((a, b) => a.def.layer - b.def.layer || a.k - b.k);
    const items: StackItem[] = stack.map((x) => ({ id: x.def.id, spec: x.def.fitted }));
    const keys = items.map((_, j) => stackKey(this.bodyKey, items, j));
    stack.forEach((x, j) => {
      const b = this.built.get(x.g.id);
      const colours = JSON.stringify(x.g.colours ?? null);
      if (!b || b.key !== keys[j] || b.colours === colours) return;
      recolour(b.material, lookOf(x.g, x.def));
      b.colours = colours;
      changed = true;
    });
    if (stack.some((x, j) => this.built.get(x.g.id)?.key !== keys[j]))
      buildGarments(this.bodyKey, () => this.garmentBody(), items).then(
        (builds) => {
          if (req !== this.request) return;
          stack.forEach((x, j) => {
            const had = this.built.get(x.g.id);
            if (had?.key === keys[j]) return;
            if (had) this.drop(had);
            this.built.set(x.g.id, this.build(x.g, x.def, keys[j]!, builds[j]!));
          });
          this.syncMorphs();
          this.onChange();
        },
        (err: unknown) => console.error('Garments could not be built', err),
      );
    if (changed) this.syncMorphs();
    return changed;
  }

  private build(g: GarmentInstance, def: GarmentDef, key: string, fit: FittedBuild): Built {
    const material = textileMaterial(lookOf(g, def), `garment:${def.id}`);
    const mesh = fittedMesh(fit, this.mesh, material);
    mesh.name = `garment:${g.id}`;
    mesh.userData.garmentId = g.id;
    // Each vertex's own skin point (bind space), for the stress bench's clipping score.
    mesh.userData.garmentSkin = fit.skin;
    this.mesh.parent?.add(mesh);
    const rootOf = this.restInRoot(fit);
    const sheets = def.hanging.map((h, k) => {
      const id = `garment:${g.id}:${k}`;
      return h.kind === 'pleats' ? this.pleats(id, h, fit, rootOf, material, mesh) : this.strip(id, h, fit, rootOf, material, mesh);
    });
    const kept = mesh.userData.morphIndex as number[];
    const shape: FittedShape = {
      key,
      bind: this.mesh.bindMatrix.elements.slice(),
      boneInverses: boneInversesOf(this.mesh),
      pos: fit.surface.pos,
      skin: fit.skin,
      bones: fit.surface.bones,
      weights: fit.surface.weights,
      morphPos: kept.map((j) => fit.surface.morphPos[j]!),
    };
    return { key, colours: JSON.stringify(g.colours ?? null), fitted: [{ mesh, morphIndex: fit.surface.morphIndex, shape }], sheets, cover: fit.cover, material };
  }

  /** The garment's vertices and normals at rest in root space (metres). */
  private restInRoot(fit: FittedBuild): { pos: Float32Array; nrm: Float32Array } {
    const s = fit.surface;
    const pos = new Float32Array(s.n * 3);
    const nrm = new Float32Array(s.n * 3);
    const v = new Vector3();
    for (let i = 0; i < s.n; i++) {
      v.fromArray(s.pos, i * 3).applyMatrix4(this.toRoot).toArray(pos, i * 3);
      v.fromArray(s.nrm, i * 3).transformDirection(this.toRoot).toArray(nrm, i * 3);
    }
    return { pos, nrm };
  }

  /** An anchor on a joint whose axes are the figure's at rest; sheets are built in it (metres from the joint). */
  private anchorOn(jointId: string, id: string): { anchor: Object3D; origin: Vector3; bone: number } {
    const anchor = new Object3D();
    anchor.name = `garment-anchor:${id}`;
    const handle = this.resolve(jointId);
    if (handle) {
      handle.bone.add(anchor);
      anchor.quaternion.copy(handle.anchor).invert();
    }
    return { anchor, origin: new Vector3(...this.marks(jointId)), bone: handle ? this.mesh.skeleton.bones.indexOf(handle.bone) : -1 };
  }

  /** A pleat fan hanging from the garment's top edge at `angle` round the body, carried by the hips. */
  private pleats(id: string, spec: PleatsSpec, fit: FittedBuild, at: { pos: Float32Array; nrm: Float32Array }, material: MeshPhysicalMaterial, fitted: SkinnedMesh): Sheet {
    const { anchor, origin, bone } = this.anchorOn('pelvis', id);
    const a = ((spec.angle ?? 0) * Math.PI) / 180;
    const out = new Vector3(Math.sin(a), 0, Math.cos(a));
    const across = new Vector3(Math.cos(a), 0, -Math.sin(a));
    // The top edge's middle on that side: furthest out, within 3 cm of the line through the body.
    const side = (v: number) => {
      const x = at.pos[v * 3]! - origin.x, z = at.pos[v * 3 + 2]! - origin.z;
      return { out: x * out.x + z * out.z, across: x * across.x + z * across.z };
    };
    let best = -1;
    for (const v of fit.topLoop) {
      const d = side(v);
      if (Math.abs(d.across) < 0.03 && (best < 0 || d.out > side(best).out)) best = v;
    }
    const front = new Vector3().fromArray(at.pos, best * 3);
    const bottomY = this.marks(spec.bottom.from)[1] + (this.marks(spec.bottom.to)[1] - this.marks(spec.bottom.from)[1]) * spec.bottom.t;
    // Tucked in under the waistband, a little out from it.
    const top = front.clone().add(new Vector3(0, -0.012, 0)).addScaledVector(out, 0.004).sub(origin);
    const length = Math.max(0.1, front.y - 0.012 - bottomY);
    const cloth = pleatSheet(spec, [top.x, top.y, top.z], length, spec.angle ?? 0);
    const sheet = this.sheetMesh(id, anchor, cloth, material);
    const candidates = fit.topLoop.filter((v) => side(v).out > 0);
    return { id, anchor, mesh: sheet, spec: cloth.spec, pinned: cloth.pinned, bone, pinOn: this.pinOn(cloth.pinned, origin, candidates, at, fitted), stamp: {} };
  }

  /** An end of cloth hanging from the garment, or a loop pinned at both ends. */
  private strip(id: string, spec: StripSpec, fit: FittedBuild, at: { pos: Float32Array; nrm: Float32Array }, material: MeshPhysicalMaterial, fitted: SkinnedMesh): Sheet {
    const { anchor, origin, bone } = this.anchorOn(spec.bone ?? 'pelvis', id);
    const all = Array.from({ length: fit.surface.n }, (_, i) => i);
    // Each end: the nearest point of the garment to its place, a little out from the cloth.
    const end = (s: Spot) => {
      const p = new Vector3(...this.marks(s.joint)).add(new Vector3(...(s.offset ?? [0, 0, 0])));
      const v = nearest(at.pos, all, p);
      const n = new Vector3().fromArray(at.nrm, v * 3);
      return new Vector3().fromArray(at.pos, v * 3).addScaledVector(n, 0.005).sub(origin);
    };
    const from = end(spec.from);
    const to = spec.to ? end(spec.to) : null;
    const cloth = stripSheet(spec, [from.x, from.y, from.z], to ? [to.x, to.y, to.z] : null);
    const sheet = this.sheetMesh(id, anchor, cloth, material);
    return { id, anchor, mesh: sheet, spec: cloth.spec, pinned: cloth.pinned, bone, pinOn: this.pinOn(cloth.pinned, origin, all, at, fitted), stamp: {} };
  }

  private sheetMesh(id: string, anchor: Object3D, cloth: { spec: ClothSpec; place: Float32Array }, material: MeshPhysicalMaterial): Mesh {
    const geometry = thickSheet(cloth.spec.cols, cloth.spec.rows, cloth.place, cloth.spec.rest);
    layOut(geometry, cloth.spec.cols, cloth.spec.rows, cloth.spec.rest);
    const mesh = new Mesh(geometry, material);
    mesh.name = id;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    anchor.add(mesh);
    return mesh;
  }

  /**
   * Each pin hangs from its nearest garment vertex (of `candidates`, as at
   * rest), at the same offset from it, but never less than 5 mm out from the
   * cloth: a straight pinned edge follows the garment round a curve (the
   * hip) instead of cutting into it.
   */
  private pinOn(pinned: Float32Array, origin: Vector3, candidates: number[], at: { pos: Float32Array; nrm: Float32Array }, mesh: SkinnedMesh): Sheet['pinOn'] {
    const pins = pinned.length / 3;
    const vertex = new Int32Array(pins);
    const offset = new Float32Array(pins * 3);
    const n = new Vector3();
    for (let k = 0; k < pins; k++) {
      const pin = new Vector3().fromArray(pinned, k * 3).add(origin);
      const v = nearest(at.pos, candidates, pin);
      if (v < 0) return null;
      vertex[k] = v;
      const d = pin.sub(new Vector3().fromArray(at.pos, v * 3));
      n.fromArray(at.nrm, v * 3);
      const out = d.dot(n);
      if (out < PIN_CLEAR) d.addScaledVector(n, PIN_CLEAR - out);
      offset.set([d.x, d.y, d.z], k * 3);
      // The sheet starts where it is pinned.
      pinned.set([d.x + at.pos[v * 3]! - origin.x, d.y + at.pos[v * 3 + 1]! - origin.y, d.z + at.pos[v * 3 + 2]! - origin.z], k * 3);
    }
    return { mesh, vertex, offset };
  }

  /** The body's morph influences (sculpt, face) copied to the fitted parts. */
  syncMorphs(): void {
    const from = this.mesh.morphTargetInfluences;
    if (!from) return;
    for (const b of this.built.values())
      for (const { mesh, morphIndex } of b.fitted) {
        const to = mesh.morphTargetInfluences;
        if (!to) continue;
        const kept = mesh.userData.morphIndex as number[];
        kept.forEach((m, j) => (to[j] = from[morphIndex[m] ?? m] ?? 0));
      }
  }

  /** The fitted garments, for the drape to press in where the body comes through them. */
  yields(): { shape: FittedShape; request: YieldRequest }[] {
    const out: { shape: FittedShape; request: YieldRequest }[] = [];
    for (const [id, b] of this.built)
      for (const f of b.fitted) out.push({ shape: f.shape, request: { id: `fitted:${id}`, key: f.shape.key, influences: Array.from(f.mesh.morphTargetInfluences ?? []) } });
    return out;
  }

  /** A fitted garment's give from the drape (null: none), unless it was rebuilt since. */
  applyPush(id: string, key: string, push: Float32Array | null): void {
    const b = this.built.get(id.replace(/^fitted:/, ''));
    const f = b?.fitted.find((x) => x.shape.key === key);
    if (!f) return;
    const attr = f.mesh.geometry.getAttribute(PUSH_ATTRIBUTE) as BufferAttribute;
    const arr = attr.array as Float32Array;
    if (push) arr.set(push);
    else arr.fill(0);
    attr.needsUpdate = true;
  }

  /** How far each body vertex is covered by fitted cloth (m), or null when nothing is worn. */
  cover(): Float32Array | null {
    if (!this.built.size) return null;
    const out = new Float32Array(this.garmentBody().surface.n);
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
   * posed (skinned here, with its morphs), so the cloth stays where it is
   * tucked or tied whichever way the body turns.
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
        layOut(s.mesh.geometry, s.spec.cols, s.spec.rows, points);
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

  /** Takes everything off (a later `sync` puts it back: React may unmount and remount the same figure). */
  dispose(): void {
    this.request++;
    for (const b of this.built.values()) this.drop(b);
    this.built.clear();
  }
}

/** The least a pinned edge stands out from the garment it hangs from (m). */
const PIN_CLEAR = 0.005;

/** The skeleton's inverse bind matrices (B × 16). */
function boneInversesOf(mesh: SkinnedMesh): Float32Array {
  const inv = mesh.skeleton.boneInverses;
  const out = new Float32Array(inv.length * 16);
  inv.forEach((m, i) => out.set(m.elements, i * 16));
  return out;
}

/** The nearest of `candidates` (vertex indices into `pos`) to `p`, or -1. */
function nearest(pos: Float32Array, candidates: readonly number[], p: Vector3): number {
  let best = -1;
  let bestD = Infinity;
  for (const v of candidates) {
    const d = (pos[v * 3]! - p.x) ** 2 + (pos[v * 3 + 1]! - p.y) ** 2 + (pos[v * 3 + 2]! - p.z) ** 2;
    if (d < bestD) {
      bestD = d;
      best = v;
    }
  }
  return best;
}

/** The fitted surface as a skinned mesh on the body's skeleton. */
function fittedMesh(fit: FittedBuild, body: SkinnedMesh, material: MeshPhysicalMaterial): SkinnedMesh {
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
  g.setAttribute(PUSH_ATTRIBUTE, new Float32BufferAttribute(new Float32Array(s.n * 3), 3));
  // At rest, the cloth is where it was built.
  g.setAttribute(REST_ATTRIBUTE, g.getAttribute('position'));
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

interface ClothSheet {
  spec: ClothSpec;
  pinned: Float32Array;
  /** Per point: distance from the cloth's free end, and from its side edge (m), for the borders. */
  place: Float32Array;
}

/** A tiny deterministic scatter in [0, 1) per index. */
const scatter = (k: number) => {
  const x = Math.sin(k * 12.9898 + 4.1414) * 43758.5453;
  return x - Math.floor(x);
};

/**
 * A pleat fan: columns folded back and forth (an accordion), gathered at the
 * top and opening towards the bottom, the middle folds standing a little
 * forward and the folds' ends falling in steps. Every fold keeps one width of
 * cloth; where the fan is narrow the folds stand deeper. Rest shape in the
 * anchor's frame (metres from the joint, figure axes), turned to `angle`.
 */
export function pleatSheet(spec: PleatsSpec, top: P3, length: number, angle = 0): ClothSheet {
  const cols = spec.pleats * 2 + 1;
  const rows = Math.max(3, Math.round(length / spec.spacing) + 1);
  const a = (angle * Math.PI) / 180;
  const out = [Math.sin(a), 0, Math.cos(a)];
  const across = [Math.cos(a), 0, -Math.sin(a)];
  const dxBottom = spec.widthBottom / (cols - 1);
  const fold = Math.hypot(dxBottom, spec.depth);
  const rest = new Float32Array(cols * rows * 3);
  const place = new Float32Array(cols * rows * 2);
  for (let c = 0; c < cols; c++) {
    // The fold this column belongs to: its depth and its length vary a little, fold by fold.
    const f = Math.floor((c + 1) / 2);
    const short = (spec.stagger ?? 0) * scatter(f);
    const depthScale = 0.8 + 0.2 * Math.cos(f * 1.7);
    const reach = length - short;
    const step = reach / (rows - 1);
    const middle = 1 - (2 * c / (cols - 1) - 1) ** 2;
    for (let r = 0; r < rows; r++) {
      const t = r / (rows - 1);
      const w = spec.widthTop + (spec.widthBottom - spec.widthTop) * Math.pow(t, 0.6);
      const dx = w / (cols - 1);
      const deep = Math.sqrt(Math.max(0, fold * fold - dx * dx)) * depthScale;
      const lateral = -w / 2 + c * dx;
      const forward = (c % 2 ? deep : 0) + (spec.bow ?? 0) * middle * Math.min(1, t * 2);
      const i = r * cols + c;
      for (let k = 0; k < 3; k++) rest[i * 3 + k] = top[k]! + across[k]! * lateral + out[k]! * forward;
      rest[i * 3 + 1] = top[1] - r * step;
      place[i * 2] = (rows - 1 - r) * step;
      place[i * 2 + 1] = c * fold;
    }
  }
  const pins = Array.from({ length: cols }, (_, c) => c);
  const pinned = new Float32Array(cols * 3);
  pins.forEach((p, k) => pinned.set(rest.subarray(p * 3, p * 3 + 3), k * 3));
  return { spec: { cols, rows, rest, pins, radius: 0.004, bend: spec.bend }, pinned, place };
}

/**
 * A strip: hanging straight down from `from` (its top edge across it), or a
 * loop from `from` to `to`, sagging by its extra length. Rest shape in the
 * anchor's frame.
 */
export function stripSheet(spec: StripSpec, from: P3, to: P3 | null): ClothSheet {
  const al = Math.hypot(...spec.across) || 1;
  const across = spec.across.map((v) => v / al);
  const cols = Math.max(2, Math.round(spec.width / spec.spacing) + 1);
  const rows = Math.max(3, Math.round(spec.length / spec.spacing) + 1);
  const rest = new Float32Array(cols * rows * 3);
  const place = new Float32Array(cols * rows * 2);
  const chord = to ? Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) : 0;
  const sag = to ? 0.5 * Math.sqrt(Math.max(0, spec.length ** 2 - chord ** 2)) : 0;
  for (let r = 0; r < rows; r++) {
    const t = r / (rows - 1);
    const w = spec.width + ((spec.widthEnd ?? spec.width) - spec.width) * t;
    // The strip's middle line: straight down, or a sagging arc between the ends.
    const centre = to ? [0, 1, 2].map((k) => from[k]! + (to[k]! - from[k]!) * t - (k === 1 ? sag * Math.sin(Math.PI * t) : 0)) : [from[0], from[1] - t * spec.length, from[2]];
    for (let c = 0; c < cols; c++) {
      const lateral = (c / (cols - 1) - 0.5) * w;
      const i = r * cols + c;
      for (let k = 0; k < 3; k++) rest[i * 3 + k] = centre[k]! + across[k]! * lateral;
      place[i * 2] = to ? 1 : (1 - t) * spec.length;
      place[i * 2 + 1] = Math.min(c, cols - 1 - c) * (w / (cols - 1));
    }
  }
  const pins = to ? [...Array.from({ length: cols }, (_, c) => c), ...Array.from({ length: cols }, (_, c) => (rows - 1) * cols + c)] : Array.from({ length: cols }, (_, c) => c);
  const pinned = new Float32Array(pins.length * 3);
  pins.forEach((p, k) => pinned.set(rest.subarray(p * 3, p * 3 + 3), k * 3));
  return { spec: { cols, rows, rest, pins, radius: 0.004, bend: spec.bend }, pinned, place };
}

/** Hanging cloth's thickness (m): its two faces this far apart, joined round the edge. */
const SHEET_THICKNESS = 0.0025;

/**
 * A hanging sheet's mesh, with thickness: the cloth grid twice (front, then
 * back, facing the other way) and a strip joining them round the edge, so an
 * edge seen up close or edge-on is not paper-thin. Positions by `layOut`.
 */
function thickSheet(cols: number, rows: number, place: Float32Array, rest: Float32Array): BufferGeometry {
  const n = cols * rows;
  const g = new BufferGeometry();
  const restBoth = new Float32Array(n * 6);
  restBoth.set(rest);
  restBoth.set(rest, n * 3);
  g.setAttribute(REST_ATTRIBUTE, new Float32BufferAttribute(restBoth, 3));
  g.setAttribute('position', new Float32BufferAttribute(new Float32Array(n * 6), 3));
  const both = new Float32Array(n * 4);
  both.set(place);
  both.set(place, n * 2);
  g.setAttribute(GARMENT_ATTRIBUTE, new Float32BufferAttribute(both, 2));
  g.setAttribute(PUSH_ATTRIBUTE, new Float32BufferAttribute(new Float32Array(n * 6), 3));
  const front = gridIndex(cols, rows);
  const index = [...front];
  for (let t = 0; t < front.length; t += 3) index.push(front[t]! + n, front[t + 2]! + n, front[t + 1]! + n);
  // Round the edge, one way round (so each joining quad faces out): top row, right side, bottom row, left side.
  const loop: number[] = [];
  for (let c = 0; c < cols; c++) loop.push(c);
  for (let r = 1; r < rows; r++) loop.push(r * cols + cols - 1);
  for (let c = cols - 2; c >= 0; c--) loop.push((rows - 1) * cols + c);
  for (let r = rows - 2; r > 0; r--) loop.push(r * cols);
  for (let k = 0; k < loop.length; k++) {
    const a = loop[k]!, b = loop[(k + 1) % loop.length]!;
    index.push(a, b, b + n, a, b + n, a + n);
  }
  g.setIndex(index);
  return g;
}

/** Puts a thick sheet where its cloth `points` (cols × rows) are: each face half the thickness off them. */
function layOut(g: BufferGeometry, cols: number, rows: number, points: ArrayLike<number>): void {
  const n = cols * rows;
  const nrm = new Float32Array(n * 3);
  const tri = gridIndex(cols, rows);
  for (let t = 0; t < tri.length; t += 3) {
    const [a, b, c] = [tri[t]!, tri[t + 1]!, tri[t + 2]!];
    const ux = points[b * 3]! - points[a * 3]!, uy = points[b * 3 + 1]! - points[a * 3 + 1]!, uz = points[b * 3 + 2]! - points[a * 3 + 2]!;
    const vx = points[c * 3]! - points[a * 3]!, vy = points[c * 3 + 1]! - points[a * 3 + 1]!, vz = points[c * 3 + 2]! - points[a * 3 + 2]!;
    const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
    for (const v of [a, b, c]) {
      nrm[v * 3] = nrm[v * 3]! + fx;
      nrm[v * 3 + 1] = nrm[v * 3 + 1]! + fy;
      nrm[v * 3 + 2] = nrm[v * 3 + 2]! + fz;
    }
  }
  const attr = g.getAttribute('position') as BufferAttribute;
  const out = attr.array as Float32Array;
  const half = SHEET_THICKNESS / 2;
  for (let v = 0; v < n; v++) {
    const l = Math.hypot(nrm[v * 3]!, nrm[v * 3 + 1]!, nrm[v * 3 + 2]!) || 1;
    for (let k = 0; k < 3; k++) {
      const d = (nrm[v * 3 + k]! / l) * half;
      out[v * 3 + k] = points[v * 3 + k]! + d;
      out[(v + n) * 3 + k] = points[v * 3 + k]! - d;
    }
  }
  attr.needsUpdate = true;
  g.computeVertexNormals();
  g.computeBoundingSphere();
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
