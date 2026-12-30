import { BufferAttribute, BufferGeometry, Color, Group, Matrix4, Mesh, MeshPhysicalMaterial, ShaderMaterial, Skeleton, SkinnedMesh, SphereGeometry, type Bone } from 'three';
import { strandMesh } from '../attachments/strandHair';
import { withCoatShading } from './coatShading';
import type { MeshData, StrandData } from './creatureBuild';
import { jointRotationToQuaternion } from '../rigging/jointFrames';
import type { Pose, Vec3 } from '../../types/pose';
import { buildBones, REGIONS, type CreatureBoneDef } from './creatureRig';
import type { CreatureData } from './horseBuild';

/**
 * A creature in the scene (Phase 14): its skin bound to its skeleton, its
 * eyes on its head, its mane and tail as strands carried by its bones, and
 * its coat's colours painted on the skin.
 */

export interface Coat {
  body: string;
  /** Lower legs (a bay's black points). */
  points: string;
  muzzle: string;
  hoof: string;
  mane: string;
  /** A white star on the forehead. */
  star?: boolean;
  /** Lighter dapples (a dapple grey). */
  dapple?: string;
}

export const HORSE_COATS: Record<string, Coat> = {
  white: { body: '#ebe6dc', points: '#ddd6c9', muzzle: '#8a7c76', hoof: '#a89a84', mane: '#f1ede5' },
  grey: { body: '#a9a6a1', points: '#55514d', muzzle: '#3d3735', hoof: '#3b3633', mane: '#d6d1c8', dapple: '#dad6cf' },
  bay: { body: '#7a4527', points: '#1e1815', muzzle: '#3d2b22', hoof: '#2c2623', mane: '#17120f', star: true },
  chestnut: { body: '#94511f', points: '#814519', muzzle: '#5c3b2b', hoof: '#4a3a30', mane: '#a25e2a' },
  black: { body: '#221d1a', points: '#161312', muzzle: '#1d1716', hoof: '#1a1715', mane: '#100d0c' },
};

/** The coats of each species, the one a new figure has, and their names. */
export const CREATURE_COATS: Record<string, { coats: Record<string, Coat>; default: string; names: Record<string, string> }> = {
  horse: { coats: HORSE_COATS, default: 'bay', names: { bay: 'Bay', chestnut: 'Chestnut', black: 'Black', grey: 'Dapple grey', white: 'White' } },
};

export interface CreatureModel {
  group: Group;
  /** By bone id (`cannon.L`). */
  bones: Map<string, Bone>;
  /** The skinned skin and ears (what is measured and picked). */
  skinned: SkinnedMesh[];
  /** Poses it: joint ids of its species (`horse.cannon.L`, anatomical values), and the hips' offset from rest. `settle`: lay the hair for it (not for a pose only measured). */
  setPose: (pose: Pose, hips?: Readonly<Vec3>, settle?: boolean) => void;
  setCoat: (coat: Coat) => void;
  dispose: () => void;
}

function meshGeometry(m: MeshData): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(m.position, 3));
  g.setAttribute('normal', new BufferAttribute(m.normal, 3));
  g.setAttribute('skinIndex', new BufferAttribute(m.skinIndex, 4));
  g.setAttribute('skinWeight', new BufferAttribute(m.skinWeight, 4));
  g.setIndex(new BufferAttribute(m.index, 1));
  g.computeBoundingSphere();
  return g;
}

/** Dapples' spacing (m). */
const DAPPLE = 0.1;

/** Distance to the nearest of a scatter of points, one jittered in each unit cell (cellular noise, for round dapples). */
function cellDistance(x: number, y: number, z: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  let best = 9;
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++)
      for (let k = -1; k <= 1; k++) {
        const cx = xi + i;
        const cy = yi + j;
        const cz = zi + k;
        const px = cx + hash3(cx, cy, cz, 1);
        const py = cy + hash3(cx, cy, cz, 2);
        const pz = cz + hash3(cx, cy, cz, 3);
        best = Math.min(best, Math.hypot(px - x, py - y, pz - z));
      }
  return best;
}

function hash3(i: number, j: number, k: number, salt: number): number {
  let n = (i * 374761393 + j * 668265263 + k * 1274126177 + salt * 1442695041) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** The skin's colours for a coat (linear, per vertex). */
function coatColours(data: CreatureData['body'], coat: Coat, out: Float32Array): void {
  const c = (hex: string) => new Color(hex);
  const body = c(coat.body);
  const points = c(coat.points);
  const muzzle = c(coat.muzzle);
  const hoof = c(coat.hoof);
  const mane = c(coat.mane).multiplyScalar(0.7);
  const white = c('#efebe4');
  const dapple = coat.dapple ? c(coat.dapple) : null;
  const tmp = new Color();
  const count = data.position.length / 3;
  for (let v = 0; v < count; v++) {
    const x = data.position[v * 3]!;
    const y = data.position[v * 3 + 1]!;
    const z = data.position[v * 3 + 2]!;
    const r = v * REGIONS;
    const [pts, hf, mz, st, dk] = [data.regions[r]!, data.regions[r + 1]!, data.regions[r + 2]!, data.regions[r + 3]!, data.regions[r + 4]!];
    tmp.copy(body);
    if (dapple) {
      // Round patches of lighter hair in a darker net, over the barrel and quarters; fewer down the legs and on the head.
      const f1 = cellDistance(x / DAPPLE, y / DAPPLE, z / DAPPLE);
      // Soft-edged, lighter at the middle: a dapple rather than a spot.
      const spot = 1 - Math.max(0, Math.min(1, (f1 - 0.12) / 0.42));
      const where = (1 - pts) * (y > 0.85 ? 1 : 0.35) * (1 - mz);
      tmp.lerp(dapple, spot * spot * 0.9 * where);
    }
    // A little darker along the top line, lighter under the belly, as a coat is.
    const shade = 1 + 0.07 * Math.max(0, Math.min(1, (1.1 - y) / 0.3)) * (z < 0.9 ? 1 : 0) - 0.06 * Math.max(0, Math.min(1, (y - 1.42) / 0.12));
    tmp.multiplyScalar(shade);
    tmp.lerp(points, pts);
    tmp.lerp(muzzle, mz);
    if (coat.star) tmp.lerp(white, Math.min(1, st * 1.4));
    tmp.lerp(hoof, hf);
    // The dock's skin in the tail's colour, so none shows through the hair.
    tmp.lerp(mane, dk);
    out.set([tmp.r, tmp.g, tmp.b], v * 3);
  }
}

/**
 * Hair that settles under its own weight. Near its root a strand is carried by
 * the skin it grows from; farther out it falls as it falls at rest (where the
 * strands were grown hanging). So a raised tail lifts at the dock and falls
 * from there, a rearing horse's tail hangs instead of swinging up with the
 * croup like a broom, and a grazing horse's mane hangs from the crest.
 * Worked out on the CPU each time the pose changes.
 */
interface Hair {
  mesh: Mesh;
  data: StrandData;
  /** Arc length (m) over which a strand goes from following its root to falling freely. */
  stiff: readonly [number, number];
  points: Float32Array;
  update: (points: Float32Array) => void;
}

function hair(s: StrandData, colour: string, width: number, gloss: number, stiff: readonly [number, number], taper = 0.8): Hair {
  const m = strandMesh(s.count, s.n, width, s.widths, colour, gloss, 0.7);
  (m.mesh.material as ShaderMaterial).uniforms.uTaper!.value = taper;
  // Strands are drawn by their shader, out of the mesh's place: never hit by a tap.
  m.mesh.raycast = () => {};
  m.mesh.castShadow = true;
  return { mesh: m.mesh, data: s, stiff, points: new Float32Array(s.points.length), update: m.update };
}

/** Each bone's skinning matrix (posed × inverse rest), in the creature's space. */
function skinMatrices(skeleton: Skeleton, group: Group): Matrix4[] {
  const toGroup = new Matrix4().copy(group.matrixWorld).invert();
  return skeleton.bones.map((b, i) => new Matrix4().multiplyMatrices(toGroup, b.matrixWorld).multiply(skeleton.boneInverses[i]!));
}

/** Lays the strands for the pose. `ground`: the floor's height in the creature's space. */
function drape(h: Hair, mats: Matrix4[], ground: number): void {
  const { count, n, points: rest, skinIndex, skinWeight } = h.data;
  const out = h.points;
  const [s0, s1] = h.stiff;
  const M = new Float64Array(16);
  for (let i = 0; i < count; i++) {
    M.fill(0);
    let wsum = 0;
    for (let j = 0; j < 4; j++) {
      const w = skinWeight[i * 4 + j]!;
      if (w <= 0) continue;
      const e = mats[skinIndex[i * 4 + j]!]!.elements;
      for (let k = 0; k < 16; k++) M[k]! += e[k]! * w;
      wsum += w;
    }
    if (wsum > 0) for (let k = 0; k < 16; k++) M[k]! /= wsum;
    const o = i * n * 3;
    const rx = rest[o]!;
    const ry = rest[o + 1]!;
    const rz = rest[o + 2]!;
    out[o] = M[0]! * rx + M[4]! * ry + M[8]! * rz + M[12]!;
    out[o + 1] = Math.max(ground, M[1]! * rx + M[5]! * ry + M[9]! * rz + M[13]!);
    out[o + 2] = M[2]! * rx + M[6]! * ry + M[10]! * rz + M[14]!;
    let arc = 0;
    for (let k = 1; k < n; k++) {
      const a = o + (k - 1) * 3;
      const b = a + 3;
      const dx = rest[b]! - rest[a]!;
      const dy = rest[b + 1]! - rest[a + 1]!;
      const dz = rest[b + 2]! - rest[a + 2]!;
      const len = Math.hypot(dx, dy, dz);
      if (len < 1e-9) {
        out[b] = out[a]!;
        out[b + 1] = out[a + 1]!;
        out[b + 2] = out[a + 2]!;
        continue;
      }
      // Carried by the root: the rest segment turned with it.
      let cx = M[0]! * dx + M[4]! * dy + M[8]! * dz;
      let cy = M[1]! * dx + M[5]! * dy + M[9]! * dz;
      let cz = M[2]! * dx + M[6]! * dy + M[10]! * dz;
      const cl = Math.hypot(cx, cy, cz) || 1;
      cx /= cl;
      cy /= cl;
      cz /= cl;
      arc += len / 2;
      const t = Math.max(0, Math.min(1, (arc - s0) / (s1 - s0)));
      const f = t * t * (3 - 2 * t);
      arc += len / 2;
      // Falling: the segment as it hangs at rest.
      let x = cx + (dx / len - cx) * f;
      let y = cy + (dy / len - cy) * f;
      let z = cz + (dz / len - cz) * f;
      const l = Math.hypot(x, y, z);
      if (l < 1e-3) {
        x = dx / len;
        y = dy / len;
        z = dz / len;
      } else {
        x /= l;
        y /= l;
        z /= l;
      }
      out[b] = out[a]! + x * len;
      // On the ground it lies along the ground.
      out[b + 1] = Math.max(ground, out[a + 1]! + y * len);
      out[b + 2] = out[a + 2]! + z * len;
    }
  }
  h.update(out);
}

/** The creature from its arrays and bones, in a coat. */
export function createCreature(data: CreatureData, defs: readonly CreatureBoneDef[], coat: Coat): CreatureModel {
  const group = new Group();
  group.name = `creature:${data.species}`;
  const { bones, byId } = buildBones(defs);
  group.add(bones[0]!);
  group.updateMatrixWorld(true);
  const skeleton = new Skeleton(bones);

  const colours = new Float32Array(data.body.position.length);
  const skinMaterial = withCoatShading(new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.6, metalness: 0, sheen: 0.45, sheenRoughness: 0.5, sheenColor: new Color('#ffffff') }));
  skinMaterial.name = 'coat';
  const bodyGeo = meshGeometry(data.body);
  bodyGeo.setAttribute('color', new BufferAttribute(colours, 3));
  const body = new SkinnedMesh(bodyGeo, skinMaterial);
  body.name = 'creature-body';
  body.castShadow = true;
  body.receiveShadow = true;
  body.bind(skeleton, new Matrix4());
  group.add(body);

  const earMaterial = withCoatShading(new MeshPhysicalMaterial({ roughness: 0.65, sheen: 0.4, sheenRoughness: 0.5 }));
  const earMeshes = data.ears.map((e) => {
    const m = new SkinnedMesh(meshGeometry(e), earMaterial);
    m.castShadow = true;
    m.bind(skeleton, new Matrix4());
    group.add(m);
    return m;
  });

  // The eyes, dark and wet, carried by the head.
  const head = byId.get('head')!;
  const eyeMaterial = new MeshPhysicalMaterial({ color: '#1b120c', roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.03 });
  const eyeGeo = new SphereGeometry(1, 24, 16);
  const headWorld = new Matrix4().copy(head.matrixWorld).invert();
  for (const e of data.eyes) {
    const eye = new Mesh(eyeGeo, eyeMaterial);
    eye.scale.setScalar(e.radius);
    eye.position.set(...e.centre).applyMatrix4(headWorld);
    // A tap on an eye picks the head.
    eye.userData.boneId = 'head';
    head.add(eye);
  }

  let hairs: Hair[] = [];
  /** The floor in the creature's space (where its hooves stand). */
  const ground = 0;
  const settleHair = () => {
    const mats = skinMatrices(skeleton, group);
    for (const h of hairs) drape(h, mats, ground);
  };
  const setCoat = (c: Coat) => {
    coatColours(data.body, c, colours);
    bodyGeo.getAttribute('color').needsUpdate = true;
    earMaterial.color.set(new Color(c.body).lerp(new Color(c.points), 0.15));
    for (const h of hairs) {
      h.mesh.removeFromParent();
      h.mesh.geometry.dispose();
      (h.mesh.material as ShaderMaterial).dispose();
    }
    // Pale hair lets the light through its gaps, so it is drawn a little thicker to read as a mass.
    const pale = new Color(c.mane).getHSL({ h: 0, s: 0, l: 0 }).l > 0.6 ? 1.6 : 1;
    hairs = [
      hair(data.strands.mane, c.mane, 0.0016 * pale, 0.6, [0.03, 0.2]),
      hair(data.strands.forelock, c.mane, 0.0014 * pale, 0.6, [0.02, 0.12]),
      // The tail's hair lies along the dock before it falls.
      hair(data.strands.tail, c.mane, 0.0016 * pale, 0.6, [0.1, 0.45], 0.45),
    ];
    for (const h of hairs) group.add(h.mesh);
    settleHair();
  };
  setCoat(coat);

  const setPose = (pose: Pose, hips: Readonly<Vec3> = [0, 0, 0], settle = true) => {
    for (const [id, bone] of byId) {
      if (id === 'root') continue;
      const joint = `${data.species}.${id}`;
      const r = pose[joint];
      if (r) jointRotationToQuaternion(joint, r, bone.quaternion);
      else bone.quaternion.identity();
    }
    byId.get('root')!.position.set(hips[0], hips[1], hips[2]);
    group.updateMatrixWorld(true);
    if (settle) settleHair();
  };

  const dispose = () => {
    bodyGeo.dispose();
    skinMaterial.dispose();
    earMaterial.dispose();
    for (const m of earMeshes) m.geometry.dispose();
    eyeGeo.dispose();
    eyeMaterial.dispose();
    for (const h of hairs) {
      h.mesh.geometry.dispose();
      (h.mesh.material as ShaderMaterial).dispose();
    }
  };

  return { group, bones: byId, skinned: [body, ...earMeshes], setPose, setCoat, dispose };
}
