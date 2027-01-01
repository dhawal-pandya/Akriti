import { BufferAttribute, BufferGeometry, Color, Group, Matrix4, Mesh, MeshPhysicalMaterial, ShaderMaterial, Skeleton, SkinnedMesh, SphereGeometry, Vector3, type Bone } from 'three';
import { strandMesh } from '../attachments/strandHair';
import { defaultLie, withCoatShading } from './coatShading';
import type { Coat, HairLook, SpeciesLook } from './coat';
import type { CreatureData, MeshData, StrandData } from './creatureBuild';
import { CREATURE_LOOKS } from './creatureLooks';
import { jointRotationToQuaternion, jointScale } from '../rigging/jointFrames';
import type { Pose, Vec3 } from '../../types/pose';
import { buildBones, type CreatureBoneDef } from './creatureRig';

export type { Coat } from './coat';
export { CREATURE_COATS } from './creatureLooks';
export { HORSE_COATS } from './horseLook';

/**
 * A creature in the scene (Phase 14): its skin bound to its skeleton, its
 * eyes on its head, its parts (ears, horns, tusks), its long hair as strands
 * carried by its bones, and its coat's colours painted on the skin. What a
 * species looks like (its coats, how they are painted, its hair and parts)
 * is its look (creatureLooks.ts).
 */

export interface CreatureModel {
  group: Group;
  /** By bone id (`cannon.L`). */
  bones: Map<string, Bone>;
  /** The skinned skin and parts (what is measured and picked). */
  skinned: SkinnedMesh[];
  /** Its skeleton (trappings are bound to it). */
  skeleton: Skeleton;
  /** Poses it: joint ids of its species (`horse.cannon.L`, anatomical values), and the hips' offset from rest. `settle`: lay the hair for it (not for a pose only measured). */
  setPose: (pose: Pose, hips?: Readonly<Vec3>, settle?: boolean) => void;
  /** The scene's wind in the creature's space (1 pushes as hard as gravity pulls): the mane and tail lean with it. */
  setWind: (blow: Readonly<Vec3>) => void;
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
  /** How far the wind moves its free part. */
  wind: number;
}

function hair(s: StrandData, look: HairLook, colour: string, thicker: number): Hair {
  const m = strandMesh(s.count, s.n, look.width * thicker, s.widths, colour, 0.6, 0.7);
  (m.mesh.material as ShaderMaterial).uniforms.uTaper!.value = look.taper ?? 0.8;
  const stiff = look.stiff;
  // Strands are drawn by their shader, out of the mesh's place: never hit by a tap.
  m.mesh.raycast = () => {};
  m.mesh.castShadow = true;
  return { mesh: m.mesh, data: s, stiff, points: new Float32Array(s.points.length), update: m.update, wind: look.wind ?? 1 };
}

/** Each bone's skinning matrix (posed × inverse rest), in the creature's space. */
function skinMatrices(skeleton: Skeleton, group: Group): Matrix4[] {
  const toGroup = new Matrix4().copy(group.matrixWorld).invert();
  return skeleton.bones.map((b, i) => new Matrix4().multiplyMatrices(toGroup, b.matrixWorld).multiply(skeleton.boneInverses[i]!));
}

/** A strand's own share of the wind, 0–1, the same every time (a hash of its index). */
function strandShare(i: number): number {
  const x = Math.sin(i * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Lays the strands for the pose. `ground`: the floor's height in the creature's space; `blow`:
 * the wind there (1 pushes as hard as gravity pulls), leaning each strand's free part, every
 * strand by a little more or less than the next so they don't move as one block.
 */
function drape(h: Hair, mats: Matrix4[], ground: number, blow: Readonly<Vec3> = [0, 0, 0]): void {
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
    const gust = h.wind * (0.7 + 0.6 * strandShare(i));
    const [bx, by, bz] = [blow[0] * gust, blow[1] * gust, blow[2] * gust];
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
      // Falling: the segment as it hangs at rest, leaning with the wind.
      let fx = dx / len + bx;
      let fy = dy / len + by;
      let fz = dz / len + bz;
      const fl = Math.hypot(fx, fy, fz) || 1;
      fx /= fl;
      fy /= fl;
      fz /= fl;
      let x = cx + (fx - cx) * f;
      let y = cy + (fy - cy) * f;
      let z = cz + (fz - cz) * f;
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

/** Bones whose hair lies along them, root to tip: tails and trunks. */
const ALONG = /^(tail|trunk)\d/;

/**
 * The hair's lie at each vertex of the skin, in rest space: back along the
 * body and down the legs, but along a tail or a trunk, by how much of the
 * vertex those bones carry (so a hanging tail is streaked down its length,
 * not ringed across it).
 */
function hairLie(body: CreatureData['body'], defs: readonly CreatureBoneDef[], legTop: number): Float32Array {
  const dirs = defs.map((d) => {
    if (!ALONG.test(d.id)) return null;
    const child = defs.find((c) => c.parent === d.id && ALONG.test(c.id));
    const to = child?.head ?? d.tail;
    if (!to) return null;
    const v = [to[0] - d.head[0], to[1] - d.head[1], to[2] - d.head[2]];
    const n = Math.hypot(v[0]!, v[1]!, v[2]!) || 1;
    return [v[0]! / n, v[1]! / n, v[2]! / n];
  });
  const count = body.position.length / 3;
  const out = new Float32Array(count * 3);
  for (let v = 0; v < count; v++) {
    const lie = defaultLie(body.position[v * 3 + 1]!, legTop);
    let w = 0;
    const along = [0, 0, 0];
    for (let j = 0; j < 4; j++) {
      const d = dirs[body.skinIndex[v * 4 + j]!];
      const wj = body.skinWeight[v * 4 + j]!;
      if (!d || wj <= 0) continue;
      w += wj;
      for (let k = 0; k < 3; k++) along[k]! += d[k]! * wj;
    }
    if (w > 0) {
      const t = Math.min(1, w * 1.5);
      const n = Math.hypot(along[0]!, along[1]!, along[2]!) || 1;
      for (let k = 0; k < 3; k++) lie[k] = lie[k]! * (1 - t) + (along[k]! / n) * t;
    }
    out.set(lie, v * 3);
  }
  return out;
}

/** The creature from its arrays and bones, in a coat. */
export function createCreature(data: CreatureData, defs: readonly CreatureBoneDef[], coat: Coat): CreatureModel {
  const look: SpeciesLook = CREATURE_LOOKS[data.species]!;
  const group = new Group();
  group.name = `creature:${data.species}`;
  const { bones, byId } = buildBones(defs);
  group.add(bones[0]!);
  group.updateMatrixWorld(true);
  const skeleton = new Skeleton(bones);

  const colours = new Float32Array(data.body.position.length);
  const texture = (m: MeshPhysicalMaterial) => withCoatShading(m, look.texture);
  const kind = look.texture.kind;
  // Scales are smooth and a little glossy; a hide is dull; hair has a sheen.
  const skinMaterial = withCoatShading(
    new MeshPhysicalMaterial({ vertexColors: true, roughness: kind === 'hide' ? 0.85 : kind === 'scales' ? 0.4 : 0.6, metalness: 0, sheen: kind === 'hide' ? 0.1 : kind === 'scales' ? 0 : 0.45, sheenRoughness: 0.5, sheenColor: new Color('#ffffff'), clearcoat: kind === 'scales' ? 0.25 : 0, clearcoatRoughness: 0.35 }),
    look.texture,
    true,
  );
  skinMaterial.name = 'coat';
  const bodyGeo = meshGeometry(data.body);
  bodyGeo.setAttribute('color', new BufferAttribute(colours, 3));
  // A serpent's skin knows where each point lies for its scales (along, round, the belly).
  const scales = (data.body as { scales?: Float32Array }).scales;
  if (scales) bodyGeo.setAttribute('akritiScale', new BufferAttribute(scales, 3));
  // And where a drawn mark lies (a cobra's hood: along it, across it, how much).
  const marks = (data.body as { marks?: Float32Array }).marks;
  if (marks) bodyGeo.setAttribute('akritiMark', new BufferAttribute(marks, 3));
  bodyGeo.setAttribute('akritiLie', new BufferAttribute(hairLie(data.body, defs, look.texture.legTop), 3));
  const body = new SkinnedMesh(bodyGeo, skinMaterial);
  body.name = 'creature-body';
  body.castShadow = true;
  body.receiveShadow = true;
  body.bind(skeleton, new Matrix4());
  group.add(body);

  // Ears take the coat's texture; horns, tusks and claws are smooth.
  const partMaterials = data.parts.map((p) => {
    const l = look.part(p.kind, coat);
    const m = new MeshPhysicalMaterial({ roughness: l.roughness, clearcoat: l.clearcoat ?? 0, clearcoatRoughness: 0.4, sheen: l.coated ? 0.4 : 0, sheenRoughness: 0.5 });
    return l.coated ? texture(m) : m;
  });
  const partMeshes = data.parts.map((p, i) => {
    const m = new SkinnedMesh(meshGeometry(p), partMaterials[i]!);
    m.name = `creature-${p.kind}`;
    m.castShadow = true;
    m.bind(skeleton, new Matrix4());
    group.add(m);
    return m;
  });

  // The eyes, wet, carried by the head (a many-headed serpent's, each by its own); a light eye has its pupil.
  const eyeMaterial = new MeshPhysicalMaterial({ roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.03 });
  const pupilMaterial = new MeshPhysicalMaterial({ color: '#0b0806', roughness: 0.05, clearcoat: 1 });
  const eyeGeo = new SphereGeometry(1, 24, 16);
  const pupils: Mesh[] = [];
  for (const e of data.eyes) {
    const head = byId.get(e.bone ?? 'head')!;
    const headWorld = new Matrix4().copy(head.matrixWorld).invert();
    const eye = new Mesh(eyeGeo, eyeMaterial);
    eye.scale.setScalar(e.radius);
    eye.position.set(...e.centre).applyMatrix4(headWorld);
    // A tap on an eye picks the head.
    eye.userData.boneId = e.bone ?? 'head';
    head.add(eye);
    if (e.look) {
      // The pupil: a dark lens at the front of the eye, where it looks.
      const pupil = new Mesh(eyeGeo, pupilMaterial);
      const dir = new Vector3(...e.look).normalize();
      pupil.scale.set(e.radius * 0.5, e.radius * 0.5, e.radius * 0.5);
      pupil.position.set(...e.centre).addScaledVector(dir, e.radius * 0.62).applyMatrix4(headWorld);
      pupil.userData.boneId = e.bone ?? 'head';
      head.add(pupil);
      pupils.push(pupil);
    }
  }

  let hairs: Hair[] = [];
  /** The floor in the creature's space (where its feet stand). */
  const ground = 0;
  /** The wind in the creature's space. */
  let blow: Vec3 = [0, 0, 0];
  const settleHair = () => {
    const mats = skinMatrices(skeleton, group);
    for (const h of hairs) drape(h, mats, ground, blow);
  };
  const setWind = (wind: Readonly<Vec3>) => {
    if (wind.every((v, k) => Math.abs(v - blow[k]!) < 1e-4)) return;
    blow = [...wind];
    settleHair();
  };
  const setCoat = (c: Coat) => {
    look.paint(data.body, c, colours);
    bodyGeo.getAttribute('color').needsUpdate = true;
    const mark = skinMaterial.userData.akritiMark as { pale: Color; ring: Color } | undefined;
    if (mark && look.mark) {
      mark.pale.set(look.mark(c).pale);
      mark.ring.set(look.mark(c).ring);
    }
    data.parts.forEach((p, i) => partMaterials[i]!.color.set(look.part(p.kind, c).color));
    const eye = look.eye(c);
    eyeMaterial.color.set(eye.iris);
    for (const p of pupils) p.visible = !!eye.pupil;
    for (const h of hairs) {
      h.mesh.removeFromParent();
      h.mesh.geometry.dispose();
      (h.mesh.material as ShaderMaterial).dispose();
    }
    // Pale hair lets the light through its gaps, so it is drawn a little thicker to read as a mass.
    hairs = Object.entries(data.strands).flatMap(([key, strands]) => {
      const h = look.hair[key];
      if (!h) return [];
      const colour = h.colour?.(c) ?? c.mane;
      const pale = new Color(colour).getHSL({ h: 0, s: 0, l: 0 }).l > 0.6 ? 1.6 : 1;
      return [hair(strands, h, colour, pale)];
    });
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
      // A squashing joint (a cobra's hood folding, a tongue drawn in) sizes its bone.
      if (r) bone.scale.set(...jointScale(joint, r));
      else bone.scale.set(1, 1, 1);
    }
    byId.get('root')!.position.set(hips[0], hips[1], hips[2]);
    group.updateMatrixWorld(true);
    if (settle) settleHair();
  };

  const dispose = () => {
    bodyGeo.dispose();
    skinMaterial.dispose();
    for (const m of partMaterials) m.dispose();
    for (const m of partMeshes) m.geometry.dispose();
    eyeGeo.dispose();
    eyeMaterial.dispose();
    pupilMaterial.dispose();
    for (const h of hairs) {
      h.mesh.geometry.dispose();
      (h.mesh.material as ShaderMaterial).dispose();
    }
  };

  return { group, bones: byId, skinned: [body, ...partMeshes], skeleton, setPose, setCoat, setWind, dispose };
}
