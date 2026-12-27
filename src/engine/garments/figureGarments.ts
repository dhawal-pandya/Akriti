import { BufferAttribute, BufferGeometry, Float32BufferAttribute, Matrix4, Mesh, Object3D, SkinnedMesh, Uint16BufferAttribute, Vector3, type MeshPhysicalMaterial } from 'three';
import { GARMENT_MAP, type GarmentDef, type PleatsSpec, type SkirtSpec, type StripSpec } from '../../data/garments/garments';
import type { GarmentInstance } from '../../types/figure';
import type { JointHandle } from '../rigging/limbRig';
import type { RigBinding } from '../rigging/rigBinding';
import type { ClothSpec } from './clothSolve';
import { landmarks, type FittedBuild, type GarmentBody, type Landmarks, type Spot } from './fitted';
import { buildGarments, stackKey, type StackItem } from './garmentBuild';
import { surfaceOf } from './garmentSurface';
import { GARMENT_ATTRIBUTE, PUSH_ATTRIBUTE, REST_ATTRIBUTE, restyle, textileMaterial, type TextileLook } from './textiles';
import { wovenLook } from '../../data/garments/weaves';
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
  /** The build's identity (body and the garments beneath), and the weave and colours shown. */
  key: string;
  colours: string;
  fitted: { mesh: SkinnedMesh; morphIndex: number[]; shape: FittedShape }[];
  sheets: Sheet[];
  cover: Float32Array;
  material: MeshPhysicalMaterial;
  /** The cloth's woven end (a saree's pallu), on the hanging cloth that carries it. */
  end: MeshPhysicalMaterial | null;
}

const lookOf = (g: GarmentInstance, def: GarmentDef): TextileLook => wovenLook(def.look, g.weave, g.colours);
/** The look without the woven end: the end is drawn only on the cloth that carries it. */
const bodyLook = (look: TextileLook): TextileLook => ({ ...look, pallu: undefined });
/** What a garment shows beyond its shape: its weave and colours. */
const styleOf = (g: GarmentInstance) => JSON.stringify([g.weave ?? null, g.colours ?? null]);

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
      const colours = styleOf(x.g);
      if (!b || b.key !== keys[j] || b.colours === colours) return;
      const look = lookOf(x.g, x.def);
      restyle(b.material, bodyLook(look));
      if (b.end) restyle(b.end, look);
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
    const look = lookOf(g, def);
    const material = textileMaterial(bodyLook(look), `garment:${def.id}`);
    // The hanging cloth that carries the woven end has a material of its own (whether or not the end is
    // woven yet, so a weave chosen later shows on it).
    const end = def.hanging.some((h) => h.end) ? textileMaterial(look, `garment:${def.id}:end`) : null;
    // A yoke's lower edge is hidden under the skirt it carries: no border there.
    const mesh = fittedMesh(fit, this.mesh, material, def.hanging.some((h) => h.kind === 'skirt'));
    mesh.name = `garment:${g.id}`;
    mesh.userData.garmentId = g.id;
    // Each vertex's own skin point (bind space), for the stress bench's clipping score.
    mesh.userData.garmentSkin = fit.skin;
    this.mesh.parent?.add(mesh);
    const rootOf = this.restInRoot(fit);
    const sheets = def.hanging.map((h, k) => {
      const id = `garment:${g.id}:${k}`;
      const cloth = h.end && end ? end : material;
      if (h.kind === 'skirt') return this.skirt(id, h, fit, rootOf, cloth, mesh);
      return h.kind === 'pleats' ? this.pleats(id, h, fit, rootOf, cloth, mesh) : this.strip(id, h, fit, rootOf, cloth, mesh);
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
    return { key, colours: styleOf(g), fitted: [{ mesh, morphIndex: fit.surface.morphIndex, shape }], sheets, cover: fit.cover, material, end };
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

  /**
   * A pleat fan hanging from the garment's top edge at `angle` round the body, carried by the hips; or
   * from a place on the garment (`from`: a pallu's fall from the shoulder), carried by `bone`.
   */
  private pleats(id: string, spec: PleatsSpec, fit: FittedBuild, at: { pos: Float32Array; nrm: Float32Array }, material: MeshPhysicalMaterial, fitted: SkinnedMesh): Sheet {
    if (spec.from) return this.pleatsFrom(id, spec, spec.from, fit, at, material, fitted);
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

  /** A pleat fan hung from the garment's nearest point to a place, facing `angle`. */
  private pleatsFrom(id: string, spec: PleatsSpec, from: Spot, fit: FittedBuild, at: { pos: Float32Array; nrm: Float32Array }, material: MeshPhysicalMaterial, fitted: SkinnedMesh): Sheet {
    const { anchor, origin, bone } = this.anchorOn(spec.bone ?? 'pelvis', id);
    const all = Array.from({ length: fit.surface.n }, (_, i) => i);
    const v = nearest(at.pos, all, new Vector3(...this.marks(from.joint)).add(new Vector3(...(from.offset ?? [0, 0, 0]))));
    const p = new Vector3().fromArray(at.pos, v * 3);
    const top = p.clone().addScaledVector(new Vector3().fromArray(at.nrm, v * 3), 0.005).sub(origin);
    const bottomY = this.marks(spec.bottom.from)[1] + (this.marks(spec.bottom.to)[1] - this.marks(spec.bottom.from)[1]) * spec.bottom.t;
    const cloth = pleatSheet(spec, [top.x, top.y, top.z], Math.max(0.1, p.y - bottomY), spec.angle ?? 0);
    const sheet = this.sheetMesh(id, anchor, cloth, material);
    return { id, anchor, mesh: sheet, spec: cloth.spec, pinned: cloth.pinned, bone, pinOn: this.pinOn(cloth.pinned, origin, all, at, fitted), stamp: {} };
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

  /**
   * A skirt: a tube of cloth hanging from the garment's bottom edge (round the hips) to a level hem,
   * carried by the hips and pinned all round that edge.
   */
  private skirt(id: string, spec: SkirtSpec, fit: FittedBuild, at: { pos: Float32Array; nrm: Float32Array }, material: MeshPhysicalMaterial, fitted: SkinnedMesh): Sheet {
    const { anchor, origin, bone } = this.anchorOn('pelvis', id);
    // The edge round the hips: the longest of the bottom edges (there is one, above the legs).
    const loop = fit.hemLoops.reduce<number[]>((a, b) => (b.length > a.length ? b : a), []);
    const ring = loop.map((v): P3 => [at.pos[v * 3]! - origin.x, at.pos[v * 3 + 1]! - origin.y, at.pos[v * 3 + 2]! - origin.z]);
    const hemY = this.marks(spec.bottom.from)[1] + (this.marks(spec.bottom.to)[1] - this.marks(spec.bottom.from)[1]) * spec.bottom.t - origin.y;
    const joint = (id: string): P3 => {
      const p = this.marks(id);
      return [p[0] - origin.x, p[1] - origin.y, p[2] - origin.z];
    };
    const legs: Legs = { hip: [joint('thigh.L'), joint('thigh.R')], knee: [joint('shin.L'), joint('shin.R')], ankle: [joint('foot.L'), joint('foot.R')] };
    const cloth = skirtSheet(spec, ring, hemY, legs);
    const sheet = this.sheetMesh(id, anchor, cloth, material);
    // Its top lies on the yoke, not clear of it: the skirt goes on from the yoke's edge without a step.
    return { id, anchor, mesh: sheet, spec: cloth.spec, pinned: cloth.pinned, bone, pinOn: this.pinOn(cloth.pinned, origin, loop, at, fitted, SKIRT_PIN_CLEAR), stamp: {} };
  }

  private sheetMesh(id: string, anchor: Object3D, cloth: { spec: ClothSpec; place: Float32Array }, material: MeshPhysicalMaterial): Mesh {
    const geometry = thickSheet(cloth.spec.cols, cloth.spec.rows, cloth.place, cloth.spec.rest, cloth.spec.seam);
    layOut(geometry, cloth.spec.cols, cloth.spec.rows, cloth.spec.rest, cloth.spec.seam);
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
  private pinOn(pinned: Float32Array, origin: Vector3, candidates: number[], at: { pos: Float32Array; nrm: Float32Array }, mesh: SkinnedMesh, clear = PIN_CLEAR): Sheet['pinOn'] {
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
      if (out < clear) d.addScaledVector(n, clear - out);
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
        layOut(s.mesh.geometry, s.spec.cols, s.spec.rows, points, s.spec.seam);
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
    b.end?.dispose();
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
/** A skirt's top edge: just its half-thickness off the yoke, so its inside lies on it. */
const SKIRT_PIN_CLEAR = 0.0015;
/** Pleats tucked in at the waist lie pressed flat (this share of their depth), opening fully this far (m) below the tuck. */
const PLEAT_FLAT = 0.15;
const PLEAT_OPEN = 0.2;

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
function fittedMesh(fit: FittedBuild, body: SkinnedMesh, material: MeshPhysicalMaterial, hemless = false): SkinnedMesh {
  const s = fit.surface;
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(s.pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(s.nrm, 3));
  g.setAttribute('skinIndex', new Uint16BufferAttribute(s.bones, 4));
  g.setAttribute('skinWeight', new Float32BufferAttribute(s.weights, 4));
  const place = new Float32Array(s.n * 2);
  for (let i = 0; i < s.n; i++) {
    place[i * 2] = hemless ? 1 : fit.fromHem[i]!;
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
      // Pinned pleats lie pressed flat where they are pinned, opening below.
      const open = spec.pressed ? Math.min(1, (r * step) / spec.pressed) : 1;
      const pressed = PLEAT_FLAT + (1 - PLEAT_FLAT) * open * open * (3 - 2 * open);
      const deep = Math.sqrt(Math.max(0, fold * fold - dx * dx)) * depthScale * pressed;
      const lateral = -w / 2 + c * dx;
      const forward = (c % 2 ? deep : 0) + (spec.bow ?? 0) * middle * Math.min(1, t * 2);
      const i = r * cols + c;
      for (let k = 0; k < 3; k++) rest[i * 3 + k] = top[k]! + across[k]! * lateral + out[k]! * forward;
      rest[i * 3 + 1] = top[1] - r * step;
      place[i * 2] = (rows - 1 - r) * step;
      // From the cloth's edge: the outer fold's; both long edges of a cloth pleated across its width (a pallu's).
      place[i * 2 + 1] = (spec.end ? Math.min(c, cols - 1 - c) : c) * fold;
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

/** An uneven edge along the cloth (−1 … 1, the same every time): a few waves of different lengths. */
const ragged = (s: number) => 0.5 * Math.sin(s * 37.1) + 0.3 * Math.sin(s * 91.7 + 1.3) + 0.2 * Math.sin(s * 13.3 + 0.7);

/**
 * How a skirt's girth grows down from the hips (an exponent of the way down): quickly, or, for one
 * that hugs the hips, slowly at first, so the cloth goes on over the hips from the yoke's edge (the
 * drape lays it on them) and flares out below them instead of leaving the body in a cone that squares
 * the hips off.
 */
const SKIRT_FLARE = 0.8;
const SKIRT_FLARE_HUGGING = 1.6;

/** How far a wrapped cloth's outer layer lies outside the inner one (m). */
const WRAP_LAYER = 0.006;

/**
 * A skirt's cloth, in the anchor's frame (metres from the joint, figure axes). `ring` is the edge it
 * hangs from (the hips, as at rest). A tube starts at the seam, goes once round and ends where it
 * began (the last column is the first again, welded in the solve). A wrapped cloth goes round once
 * and on by `wrap`, its outer layer a little further out, and both ends hang free. Each column falls
 * to the level hem; the girth grows by `flare` towards it, and gathers stand out in folds from the
 * top, opening as the girth grows. Columns are spaced at the hem, so a full skirt is gathered in at
 * the top. Every column is pinned at the top.
 */
/** The legs at rest, in the sheet's frame: each side's hip, knee and ankle joints (left, then right). */
export interface Legs {
  hip: [P3, P3];
  knee: [P3, P3];
  ankle: [P3, P3];
}

export function skirtSheet(spec: SkirtSpec, ring: readonly P3[], hemY: number, legs?: Legs): ClothSheet {
  const m = ring.length;
  // Round the body the same way (anticlockwise seen from above: from the front towards the figure's
  // left), whichever way the edge was found.
  let area = 0;
  for (let k = 0; k < m; k++) {
    const a = ring[k]!, b = ring[(k + 1) % m]!;
    area += a[2] * b[0] - a[0] * b[2];
  }
  const round = area < 0 ? [...ring].reverse() : [...ring];
  const cx = round.reduce((s, p) => s + p[0], 0) / m;
  const cz = round.reduce((s, p) => s + p[2], 0) / m;
  const along = [0];
  for (let k = 0; k < m; k++) {
    const a = round[k]!, b = round[(k + 1) % m]!;
    along.push(along[k]! + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
  }
  const girth = along[m]!;
  // The seam: the edge's point nearest the seam's direction round the body.
  const seamDir = (spec.seam * Math.PI) / 180;
  let start = 0;
  let best = -Infinity;
  for (let k = 0; k < m; k++) {
    const d = Math.cos(Math.atan2(round[k]![0] - cx, round[k]![2] - cz) - seamDir);
    if (d > best) {
      best = d;
      start = along[k]!;
    }
  }
  const at = (s: number): P3 => {
    const u = ((s % girth) + girth) % girth;
    let k = 0;
    while (k < m - 1 && along[k + 1]! < u) k++;
    const a = round[k]!, b = round[(k + 1) % m]!;
    const t = (u - along[k]!) / Math.max(1e-9, along[k + 1]! - along[k]!);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  };
  const wrap = spec.wrap ?? 0;
  // The cloth's length round: once, and on over itself if wrapped. A wrapped cloth starts under its
  // outer end, so that end comes back over it and stops at the seam.
  const length = girth + wrap;
  const from = start - wrap;
  const g = spec.gathers;
  // Columns: one every `spacing` of cloth at the hem, at least four to a gathered fold, a whole number
  // of folds; each at a place along the edge (`arcs`, from the cloth's start) and standing out from it
  // by a fold (`folds`).
  const arcs: number[] = [];
  const folds: number[] = [];
  const pleats = spec.pleats;
  // Where the pleats fan out (the panel's middle, its half-width round the body; radians).
  let fan: { centre: number; half: number; spread: number } | null = null;
  if (pleats) {
    // Plain cloth to the panel, the panel's folds (four columns to a fold), plain cloth after it.
    const dir = (pleats.angle * Math.PI) / 180;
    let centre = 0;
    let near = -Infinity;
    for (let k = 0; k < m; k++) {
      const d = Math.cos(Math.atan2(round[k]![0] - cx, round[k]![2] - cz) - dir);
      if (d > near) {
        near = d;
        centre = along[k]!;
      }
    }
    const mid = (((centre - from) % girth) + girth) % girth;
    const a = Math.max(0, mid - pleats.width / 2), b = Math.min(length, mid + pleats.width / 2);
    if (pleats.spread && pleats.spread > 1) {
      const c = at(centre);
      fan = { centre: Math.atan2(c[0] - cx, c[2] - cz), half: (pleats.width / 2 / girth) * 2 * Math.PI, spread: pleats.spread };
    }
    const plain = (s0: number, s1: number, last: boolean) => {
      const k = Math.max(1, Math.round(((s1 - s0) * spec.flare) / spec.spacing));
      for (let i = 0; i < k + (last ? 1 : 0); i++) {
        arcs.push(s0 + ((s1 - s0) * i) / k);
        folds.push(0);
      }
    };
    plain(0, a, false);
    const steps = pleats.count * 4;
    for (let i = 0; i < steps; i++) {
      arcs.push(a + ((b - a) * i) / steps);
      // Knife pleats: each fold's face rises out across its width and turns sharply back under at its
      // edge, so the folds lie over one another to one side.
      folds.push(pleats.depth * ((i % 4) / 3));
    }
    plain(b, length, true);
  } else {
    let n = Math.max(16, Math.round((length * spec.flare) / spec.spacing));
    if (g) n = Math.ceil(Math.max(n, g.count * 4) / g.count) * g.count;
    for (let c = 0; c <= n; c++) {
      arcs.push((length * c) / n);
      folds.push(g ? g.depth * (0.5 - 0.5 * Math.cos((2 * Math.PI * g.count * c) / n)) : 0);
    }
  }
  const n = arcs.length - 1;
  const cols = n + 1;
  const top = arcs.map((s) => at(from + s));
  if (spec.kaccha) {
    if (!legs) throw new Error('A dhoti worn kaccha needs the legs');
    return kacchaSheet(spec, top, [cx, cz], girth, hemY, legs);
  }
  // The outer layer: the columns past once round.
  const outer = (c: number) => wrap > 0 && arcs[c]! > girth + 1e-6;
  const drop = top.reduce((s, p) => s + (p[1] - hemY), 0) / cols;
  const rows = Math.max(3, Math.round(drop / spec.spacing) + 1);
  const rest = new Float32Array(cols * rows * 3);
  const place = new Float32Array(cols * rows * 2);
  const clear = wrap > 0 ? new Float32Array(cols * rows) : undefined;
  // How far round each column turns by the hem as the pleats fan out: the panel's columns spread apart,
  // and the plain cloth either side makes room, less and less round to the back.
  const turn = (p: P3) => {
    if (!fan) return 0;
    let d = Math.atan2(p[0] - cx, p[2] - cz) - fan.centre;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    const opened = fan.half * (fan.spread - 1);
    if (Math.abs(d) <= fan.half) return (d / fan.half) * opened;
    return Math.sign(d) * opened * Math.max(0, (Math.PI - Math.abs(d)) / (Math.PI - fan.half));
  };
  for (let c = 0; c < cols; c++) {
    const p = top[c]!;
    const spin = turn(p);
    const ol = Math.hypot(p[0] - cx, p[2] - cz) || 1;
    const fold = folds[c]!;
    const lift = outer(c) ? WRAP_LAYER : 0;
    const fall = Math.max(0.05, p[1] - hemY + (spec.ragged ? spec.ragged * ragged(arcs[c]!) : 0));
    for (let r = 0; r < rows; r++) {
      const t = r / (rows - 1);
      const grow = 1 + (spec.flare - 1) * Math.pow(t, spec.hugsHips ? SKIRT_FLARE_HUGGING : SKIRT_FLARE);
      // Gathers open as the girth grows. Pressed pleats lie flat where they are tucked in and open below,
      // then keep their depth to the hem; so do the gathers of a skirt that hugs the hips (gathered tight
      // into its band, they would stand out from it in a shelf and widen the waist).
      const open = Math.min(1, (t * fall) / PLEAT_OPEN);
      const opening = PLEAT_FLAT + (1 - PLEAT_FLAT) * open * open * (3 - 2 * open);
      const out = fold * (pleats ? opening : (spec.hugsHips ? opening : 1) * (1 + t)) + lift;
      const q = spin * Math.pow(t, 0.8);
      const ox = (p[0] - cx) * Math.cos(q) + (p[2] - cz) * Math.sin(q);
      const oz = (p[2] - cz) * Math.cos(q) - (p[0] - cx) * Math.sin(q);
      const i = r * cols + c;
      rest[i * 3] = cx + ox * grow + (ox / ol) * out;
      rest[i * 3 + 1] = p[1] - t * fall;
      rest[i * 3 + 2] = cz + oz * grow + (oz / ol) * out;
      place[i * 2] = (1 - t) * fall;
      // Distance from the cloth's ends, for the border down its edge; far from any edge without one.
      place[i * 2 + 1] = spec.edgeBorder ? Math.min(arcs[c]!, length - arcs[c]!) * grow : 10;
      if (clear && lift) clear[i] = WRAP_LAYER;
    }
  }
  const pins = Array.from({ length: cols }, (_, c) => c);
  const pinned = new Float32Array(cols * 3);
  pins.forEach((p, k) => pinned.set(rest.subarray(p * 3, p * 3 + 3), k * 3));
  if (!wrap) return { spec: { cols, rows, rest, pins, radius: 0.004, bend: spec.bend, seam: true, base: true }, pinned, place };
  // Each point of the outer layer lies over the point once round before it.
  const pairs: number[] = [];
  for (let c = 0; c < cols; c++) {
    if (!outer(c)) continue;
    let under = 0;
    for (let u = 1; u < c; u++) if (Math.abs(arcs[u]! - (arcs[c]! - girth)) < Math.abs(arcs[under]! - (arcs[c]! - girth))) under = u;
    for (let r = 0; r < rows; r++) pairs.push(r * cols + c, r * cols + under);
  }
  return { spec: { cols, rows, rest, pins, radius: 0.004, bend: spec.bend, clear, over: { pairs: Int32Array.from(pairs), gap: WRAP_LAYER }, base: true }, pinned, place };
}

/**
 * A skirt worn kaccha, as a dhoti is: the cloth's columns hang from the edge round the hips as a
 * skirt's do, but its hem goes round each leg. The hem's middle at the front and at the back is drawn
 * up between the legs to a point under the crotch, where the two are joined, so each half of the
 * cloth wraps a leg, its edge rising up the inside of the leg to that point. Each column curves from
 * the hips down the body and in to its place on the hem.
 */
function kacchaSheet(spec: SkirtSpec, top: P3[], [cx, cz]: [number, number], girth: number, hemY: number, legs: Legs): ClothSheet {
  const cols = top.length;
  const mid = (a: P3, b: P3): P3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  const hips = mid(legs.hip[0], legs.hip[1]);
  const crotch: P3 = [hips[0], hips[1] - spec.kaccha!.drop, hips[2]];
  // Each leg's middle at the hem's height (between hip and knee, or knee and ankle).
  const legAt = (side: 0 | 1): P3 => {
    const [h, k, a] = [legs.hip[side], legs.knee[side], legs.ankle[side]];
    const [p, q] = hemY > k[1] ? [h, k] : [k, a];
    const t = Math.min(1, Math.max(0, (p[1] - hemY) / Math.max(1e-6, p[1] - q[1])));
    return [p[0] + (q[0] - p[0]) * t, hemY, p[2] + (q[2] - p[2]) * t];
  };
  const centre = [legAt(0), legAt(1)];
  // Round each leg as loose as the cloth's flare allows: half the waist's radius, times the flare.
  const loop = (girth / (2 * Math.PI)) * 0.5 * spec.flare;
  const smooth = (a: number, b: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  // The columns at the front middle and the back middle: their hems are joined under the crotch.
  const angle = (c: number) => Math.abs(Math.atan2(top[c]![0] - cx, top[c]![2] - cz));
  let front = 0, back = 0;
  for (let c = 0; c < cols; c++) {
    if (angle(c) < angle(front)) front = c;
    if (angle(c) > angle(back)) back = c;
  }
  const hems: P3[] = top.map((p, c) => {
    if (c === front || c === back) return crotch;
    const theta = Math.atan2(p[0] - cx, p[2] - cz);
    // 0 at the front middle, 1 at the back middle, on either side.
    const u = Math.abs(theta) / Math.PI;
    const side = theta >= 0 ? 0 : 1;
    const sign = side === 0 ? 1 : -1;
    // Round the leg from its inside at the front, by the front, the outside and the back, to its inside at the back.
    const phi = ((-60 + 300 * u) * Math.PI) / 180;
    const leg = centre[side]!;
    const onLeg: P3 = [leg[0] + sign * Math.sin(phi) * loop, hemY, leg[2] + Math.cos(phi) * loop];
    const w = smooth(0, 0.25, u) * smooth(0, 0.25, 1 - u);
    return [crotch[0] + (onLeg[0] - crotch[0]) * w, crotch[1] + (onLeg[1] - crotch[1]) * w, crotch[2] + (onLeg[2] - crotch[2]) * w];
  });
  // Each column: from the hips straight down the body to the hem's height, then in to its place.
  const path = (c: number, t: number): P3 => {
    const a = top[c]!, b = hems[c]!;
    const ctrl: P3 = [a[0], b[1] + (a[1] - b[1]) * 0.2, a[2]];
    const s = 1 - t;
    const at = (k: 0 | 1 | 2) => s * s * a[k] + 2 * s * t * ctrl[k] + t * t * b[k];
    return [at(0), at(1), at(2)];
  };
  const lengthOf = (c: number) => {
    let l = 0;
    for (let k = 1; k <= 16; k++) {
      const p = path(c, (k - 1) / 16), q = path(c, k / 16);
      l += Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
    }
    return l;
  };
  const lengths = top.map((_, c) => lengthOf(c));
  const rows = Math.max(3, Math.round(Math.max(...lengths) / spec.spacing) + 1);
  const rest = new Float32Array(cols * rows * 3);
  const place = new Float32Array(cols * rows * 2);
  for (let c = 0; c < cols; c++)
    for (let r = 0; r < rows; r++) {
      const t = r / (rows - 1);
      const i = r * cols + c;
      rest.set(path(c, t), i * 3);
      place[i * 2] = (1 - t) * lengths[c]!;
      place[i * 2 + 1] = 10;
    }
  const pins = Array.from({ length: cols }, (_, c) => c);
  const pinned = new Float32Array(cols * 3);
  pins.forEach((p, k) => pinned.set(rest.subarray(p * 3, p * 3 + 3), k * 3));
  // The hem's middle at the front and at the back, joined under the crotch.
  const joins = Int32Array.from([(rows - 1) * cols + front, (rows - 1) * cols + back]);
  return { spec: { cols, rows, rest, pins, radius: 0.004, bend: spec.bend, seam: true, joins, base: true }, pinned, place };
}

/** Hanging cloth's thickness (m): its two faces this far apart, joined round the edge. */
const SHEET_THICKNESS = 0.0025;

/**
 * A hanging sheet's mesh, with thickness: the cloth grid twice (front, then
 * back, facing the other way) and a strip joining them round the edge, so an
 * edge seen up close or edge-on is not paper-thin. Positions by `layOut`.
 */
function thickSheet(cols: number, rows: number, place: Float32Array, rest: Float32Array, seam = false): BufferGeometry {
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
  // A tube has no sides: only its top and its hem are joined.
  const edges: { loop: number[]; closed: boolean }[] = [];
  if (seam) {
    edges.push({ loop: Array.from({ length: cols }, (_, c) => c), closed: false });
    edges.push({ loop: Array.from({ length: cols }, (_, k) => (rows - 1) * cols + cols - 1 - k), closed: false });
  } else {
    const loop: number[] = [];
    for (let c = 0; c < cols; c++) loop.push(c);
    for (let r = 1; r < rows; r++) loop.push(r * cols + cols - 1);
    for (let c = cols - 2; c >= 0; c--) loop.push((rows - 1) * cols + c);
    for (let r = rows - 2; r > 0; r--) loop.push(r * cols);
    edges.push({ loop, closed: true });
  }
  for (const { loop, closed } of edges)
    for (let k = 0; k < loop.length - (closed ? 0 : 1); k++) {
      const a = loop[k]!, b = loop[(k + 1) % loop.length]!;
      index.push(a, b, b + n, a, b + n, a + n);
    }
  g.setIndex(index);
  return g;
}

/** Puts a thick sheet where its cloth `points` (cols × rows) are: each face half the thickness off them. */
function layOut(g: BufferGeometry, cols: number, rows: number, points: ArrayLike<number>, seam = false): void {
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
  // A tube's seam: its first and last columns are one point, with one normal.
  const seamRows = seam ? rows : 0;
  for (let r = 0; r < seamRows; r++) {
    const a = r * cols, b = r * cols + cols - 1;
    for (let k = 0; k < 3; k++) nrm[a * 3 + k] = nrm[b * 3 + k] = nrm[a * 3 + k]! + nrm[b * 3 + k]!;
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
  if (seamRows) {
    const normals = g.getAttribute('normal') as BufferAttribute;
    const na = normals.array as Float32Array;
    for (const face of [0, n])
      for (let r = 0; r < seamRows; r++) {
        const a = (face + r * cols) * 3, b = (face + r * cols + cols - 1) * 3;
        const x = na[a]! + na[b]!, y = na[a + 1]! + na[b + 1]!, z = na[a + 2]! + na[b + 2]!;
        const l = Math.hypot(x, y, z) || 1;
        na[a] = na[b] = x / l;
        na[a + 1] = na[b + 1] = y / l;
        na[a + 2] = na[b + 2] = z / l;
      }
    normals.needsUpdate = true;
  }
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
