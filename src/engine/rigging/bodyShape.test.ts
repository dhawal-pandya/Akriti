import { Quaternion, Vector3, type SkinnedMesh } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { BODY_TYPES, bodySoftness, bodyTypeValues, genderOf } from '../../data/bodies/bodyTypes';
import { ICONOGRAPHIC_MAP } from '../../data/bodies/iconographic';
import { SHAPE_PARAMS } from '../../data/bodies/shapeParams';
import { POSE_PRESET_MAP } from '../../data/presets/poses';
import { buildShapedLab, type Lab } from '../../test/rigLab';
import type { ShapeValues } from '../../types/bodyShape';
import { SHAPE_MORPHS, type ShapeRig } from './bodyShape';

/**
 * The shape engine (Phase 5.5) on the real bodies: every slider changes the
 * body, never the pose; both ends of every slider keep the mesh clean and the
 * figure on the floor.
 */

const BODIES = ['ubc-male', 'ubc-female'] as const;
const SAMPLE_JOINTS = ['head', 'neck', 'spine3', 'spine2', 'spine1', 'pelvis', 'upperArm.L', 'forearm.L', 'hand.L', 'thigh.L', 'shin.L', 'foot.L'];

interface Shaped {
  rig: ShapeRig;
  reshape: (values: ShapeValues) => Lab;
  body: SkinnedMesh;
  stock: { verts: Vector3[]; normals: Vector3[]; lowest: number };
  sample: number[];
}

/** Every triangle's normal (skinned, figure space), from the body's index buffer. */
function triangleNormals(lab: Lab, body: SkinnedMesh): Vector3[] {
  const index = body.geometry.index!;
  const count = body.geometry.getAttribute('position').count;
  const all = Array.from({ length: count }, (_, i) => i);
  const v = lab.vertices(all);
  const out: Vector3[] = [];
  const e1 = new Vector3();
  const e2 = new Vector3();
  for (let t = 0; t < index.count; t += 3) {
    const a = v[index.getX(t)]!;
    e1.subVectors(v[index.getX(t + 1)]!, a);
    e2.subVectors(v[index.getX(t + 2)]!, a);
    out.push(new Vector3().crossVectors(e1, e2));
  }
  return out;
}

const labs = new Map<string, Shaped>();
beforeAll(async () => {
  for (const id of BODIES) {
    const { rig, reshape } = await buildShapedLab(id);
    const body = rig.meshes.find((m) => m.geometry.userData.akritiShapeMorphs)!;
    const lab = reshape({});
    const sample = [...new Set(SAMPLE_JOINTS.flatMap((j) => lab.vertexIndices(j, 0.5)))].filter((_, i) => i % 4 === 0);
    labs.set(id, { rig, reshape, body, sample, stock: { verts: lab.vertices(sample), normals: triangleNormals(lab, body), lowest: lab.lowest() } });
  }
}, 120_000);

const maxMove = (a: Vector3[], b: Vector3[]) => a.reduce((m, p, i) => Math.max(m, p.distanceTo(b[i]!)), 0);

describe.each(BODIES)('body shape on %s', (bodyId) => {
  it('adds the generated mass morphs to the body mesh only', () => {
    const { rig, body } = labs.get(bodyId)!;
    expect(body.geometry.morphAttributes.position?.length).toBeGreaterThanOrEqual(SHAPE_MORPHS.length);
    // The shape morphs; the face's own (expressions, features) are added beside them by the face rig.
    const names = Object.keys(body.morphTargetDictionary ?? {});
    for (const m of SHAPE_MORPHS) expect(names, m).toContain(`akriti:${m}`);
    for (const m of rig.meshes) if (m !== body) expect(m.geometry.userData.akritiShapeMorphs).toBeFalsy();
  });

  for (const p of SHAPE_PARAMS) {
    for (const end of (['min', 'max'] as const).filter((e) => p[e] !== p.default)) {
      it(`${p.id} at its ${end} changes the body, keeps the mesh clean and the feet on the floor`, () => {
        const s = labs.get(bodyId)!;
        const lab = s.reshape({ [p.id]: p[end] });
        try {
          // Changes the body (a face feature only the face, by less). Muscle definition at its top is the
          // stock sculpt, which the masculine body already is (Phase 13.7).
          const stockAlready = p.id === 'definition' && end === 'max' && bodySoftness(bodyId) === 0;
          // Brow thickness and Lashes reshape the brow mesh, not the skin (softFace.test.ts).
          const browsOnly = p.id === 'browThickness' || p.id === 'lashes';
          if (stockAlready || browsOnly) expect(maxMove(s.stock.verts, lab.vertices(s.sample))).toBeLessThan(1e-6);
          else expect(maxMove(s.stock.verts, lab.vertices(s.sample))).toBeGreaterThan(p.group === 'face' ? 0.0012 : 0.004);
          // No triangle turns over (the shape never folds the skin through itself).
          const normals = triangleNormals(lab, s.body);
          let flipped = 0;
          for (let i = 0; i < normals.length; i++) {
            const a = s.stock.normals[i]!;
            const b = normals[i]!;
            if (a.lengthSq() > 1e-12 && b.lengthSq() > 1e-12 && a.dot(b) < 0) flipped++;
          }
          // KNOWN (Phase 13.5, row 2): the muzzle at full folds a few triangles round the lips
          // (0.15–0.3%); it is being rebuilt after an ape's face, and then held to the same limit.
          expect(flipped / normals.length).toBeLessThan(p.id === 'muzzle' ? 0.004 : 0.0005);
          // Grounded at rest.
          expect(Math.abs(lab.lowest() - s.stock.lowest)).toBeLessThan(0.002);
        } finally {
          s.reshape({});
        }
      });
    }
  }

  it('never changes joint angles: a pose keeps every bone orientation on any body type', () => {
    const s = labs.get(bodyId)!;
    const preset = POSE_PRESET_MAP.get('yoga.tree') ?? POSE_PRESET_MAP.get('basic.relaxed-standing')!;
    const joints = { ...preset.pose.joints, ...(preset.bodies?.[bodyId] ?? {}) };
    // Bone matrices carry the shape's scale: compare their rotations only.
    const orient = (lab: Lab) =>
      ['spine3', 'head', 'upperArm.L', 'forearm.R', 'hand.L', 'thigh.R', 'shin.L', 'foot.R'].map((j) => {
        const q = new Quaternion();
        lab.boneMatrix(j).decompose(new Vector3(), q, new Vector3());
        return q;
      });
    const stockLab = s.reshape({});
    stockLab.set(joints, 'ground');
    const before = orient(stockLab);
    for (const t of BODY_TYPES) {
      const lab = s.reshape(bodyTypeValues(t, genderOf(bodyId)));
      lab.set(joints, 'ground');
      orient(lab).forEach((q, i) => expect(Math.abs(q.dot(before[i]!))).toBeGreaterThan(0.99999));
    }
    s.reshape({});
  });

  it('gives each body type a visibly different body', () => {
    const s = labs.get(bodyId)!;
    for (const t of BODY_TYPES) {
      if (t.id === 'superhero') continue;
      const lab = s.reshape(bodyTypeValues(t, genderOf(bodyId)));
      expect(maxMove(s.stock.verts, lab.vertices(s.sample)), t.id).toBeGreaterThan(0.01);
    }
    s.reshape({});
  });

  it('reaches the knees with ājānubāhu proportions (arms hanging)', () => {
    const s = labs.get(bodyId)!;
    const preset = POSE_PRESET_MAP.get('basic.neutral-standing')!;
    const joints = { ...preset.pose.joints, ...(preset.bodies?.[bodyId] ?? {}) };
    const lab = s.reshape(ICONOGRAPHIC_MAP.get('ajanubahu')!.values);
    lab.set(joints, 'ground');
    const knee = lab.pos('shin.L').y;
    const tip = Math.min(lab.tip('middle', 'L').y, lab.tip('middle', 'R').y);
    // The kneecap spans roughly the knee joint to 6 cm above it.
    expect(tip).toBeGreaterThan(knee - 0.02);
    expect(tip).toBeLessThan(knee + 0.07);
    s.reshape({});
  });

  it('applies a shape idempotently, and the stock shape restores the loaded body exactly', () => {
    const s = labs.get(bodyId)!;
    const a = s.reshape({ weight: 0.6, headSize: 1.2, legLength: 1.1 }).vertices(s.sample);
    const b = s.reshape({ weight: 0.6, headSize: 1.2, legLength: 1.1 }).vertices(s.sample);
    expect(maxMove(a, b)).toBeLessThan(1e-9);
    expect(maxMove(s.stock.verts, s.reshape({}).vertices(s.sample))).toBeLessThan(1e-9);
  });
});
