import { Matrix4, Vector3, type SkinnedMesh } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { findSkinnedMeshes, loadSkeletonFromGlb } from '../../test/glbSkeleton';
import { addFaceMorphs, FACE_EXPRESSIONS, FACE_STEPS, faceMorphName, setFaceMorphs, type FaceExpressionId, type FaceLandmarks } from './faceExpressions';
import { bindRig } from './rigBinding';
import { UE_MANNEQUIN_MAPPING } from './rigMappings';

interface Body {
  body: SkinnedMesh;
  brows: SkinnedMesh;
  eyes: SkinnedMesh;
  face: FaceLandmarks;
}

const bodies: Record<string, Body> = {};

/**
 * The displacement of vertex `i` at a strength that ends a step (0.25, 0.5,
 * 0.75 or 1): the steps up to it added together. Figure space is the mesh's
 * space here: the loader's root sits at the origin.
 */
function delta(mesh: SkinnedMesh, expression: FaceExpressionId, i: number, amount = 1): Vector3 {
  const out = new Vector3();
  for (let step = 1; step <= Math.round(amount * FACE_STEPS); step++) {
    const index = mesh.morphTargetDictionary![faceMorphName(expression, step)]!;
    out.add(new Vector3().fromBufferAttribute(mesh.geometry.morphAttributes.position![index]!, i));
  }
  return out;
}

/** The vertex nearest a point. */
function nearest(mesh: SkinnedMesh, at: number[]): number {
  const pos = mesh.geometry.getAttribute('position');
  const p = new Vector3();
  let best = -1;
  let bestD = Infinity;
  for (let i = 0; i < pos.count; i++) {
    const d = p.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld).distanceTo(new Vector3(...at));
    if (d < bestD) [best, bestD] = [i, d];
  }
  return best;
}

beforeAll(async () => {
  for (const id of ['ubc-male', 'ubc-female']) {
    const root = await loadSkeletonFromGlb(`models/${id}.glb`, { meshes: true });
    const binding = bindRig(root, UE_MANNEQUIN_MAPPING);
    // Largest: the body; smallest: the two eyeballs; between: brows and lashes.
    const [body, brows, eyes] = findSkinnedMeshes(root).sort((a, b) => b.geometry.getAttribute('position').count - a.geometry.getAttribute('position').count);
    const face = addFaceMorphs(body!, brows!, eyes!, binding, new Matrix4());
    bodies[id] = { body: body!, brows: brows!, eyes: eyes!, face: face! };
  }
});

describe.each(['ubc-male', 'ubc-female'])('face expressions on %s', (id) => {
  it('measures the face: two eyes either side of the middle, the nose in front of them, the mouth under the nose', () => {
    const { face } = bodies[id]!;
    expect(face).toBeTruthy();
    expect(face.eye.L[0]).toBeCloseTo(-face.eye.R[0], 3);
    expect(face.eye.radius).toBeGreaterThan(0.01);
    expect(face.eye.radius).toBeLessThan(0.02);
    const eyeY = face.eye.L[1];
    expect(face.noseTip[2]).toBeGreaterThan(face.eye.L[2]);
    expect(face.noseTip[1]).toBeLessThan(eyeY - 0.02);
    expect(face.mouth[1]).toBeLessThan(face.noseTip[1] - 0.01);
    expect(face.mouth[1]).toBeGreaterThan(eyeY - 0.12);
    // The corners mirror each other, about under the eyes.
    expect(face.corner.L[0]).toBeCloseTo(-face.corner.R[0], 2);
    expect(Math.abs(face.corner.L[0])).toBeLessThan(Math.abs(face.eye.L[0]) * 1.2);
    expect(face.corner.L[1]).toBeCloseTo(face.mouth[1], 1);
    // The brows are above the eyes, the inner ends nearer the middle.
    for (const [inner, outer] of [[face.brow.innerL, face.brow.outerL], [face.brow.innerR, face.brow.outerR]] as const) {
      expect(inner[1]).toBeGreaterThan(eyeY);
      expect(Math.abs(inner[0])).toBeLessThan(Math.abs(outer[0]));
    }
  });

  it('adds each expression in steps to the body and the brows, once', () => {
    const { body, brows, eyes, face } = bodies[id]!;
    for (const mesh of [body, brows]) for (const e of FACE_EXPRESSIONS) for (let s = 1; s <= FACE_STEPS; s++) expect(mesh.morphTargetDictionary).toHaveProperty(faceMorphName(e, s));
    expect(eyes.morphTargetDictionary ?? {}).not.toHaveProperty(faceMorphName('serene', 1));
    const count = body.geometry.morphAttributes.position!.length;
    expect(addFaceMorphs(body, brows, eyes, bindRig(body.parent!, UE_MANNEQUIN_MAPPING), new Matrix4())).toBe(face);
    expect(body.geometry.morphAttributes.position!.length).toBe(count);
    expect(body.geometry.morphAttributes.normal!.length).toBe(count);
  });

  it('moves only the face: by millimetres at 50%, about twice that at the extreme', () => {
    const { body } = bodies[id]!;
    const pos = body.geometry.getAttribute('position');
    const p = new Vector3();
    for (const e of FACE_EXPRESSIONS) {
      let half = 0;
      let full = 0;
      for (let i = 0; i < pos.count; i++) {
        const d = delta(body, e, i).length();
        full = Math.max(full, d);
        half = Math.max(half, delta(body, e, i, 0.5).length());
        // Nothing below the chin moves (the neck and body stay as they are).
        if (p.fromBufferAttribute(pos, i).y < bodies[id]!.face.mouth[1] - 0.1) expect(d).toBe(0);
      }
      expect(half).toBeGreaterThan(0.003);
      expect(half).toBeLessThan(0.016);
      expect(full).toBeGreaterThan(half * 1.6);
      expect(full).toBeLessThan(0.03);
    }
  });

  it('serene lowers the upper lids over the eyes, never into them at any step; every expression keeps out of the eyes', () => {
    const { body, brows, face } = bodies[id]!;
    const p = new Vector3();
    let lowered = 0;
    for (const centre of [face.eye.L, face.eye.R]) {
      const c = new Vector3(...centre);
      for (const mesh of [body, brows]) {
        const pos = mesh.geometry.getAttribute('position');
        for (let i = 0; i < pos.count; i++) {
          p.fromBufferAttribute(pos, i);
          const rel = p.clone().sub(c);
          if (rel.length() > face.eye.radius + 0.006 || rel.z < 0 || rel.length() < face.eye.radius) continue;
          if (mesh === body && rel.y > 0.002 && delta(body, 'serene', i, 0.5).y < -0.001) lowered++;
          for (const e of FACE_EXPRESSIONS)
            for (let s = 1; s <= FACE_STEPS; s++) {
              const end = delta(mesh, e, i, s / FACE_STEPS);
              // At the end of the step, and halfway through it (where a straight blend sags most).
              const mid = delta(mesh, e, i, (s - 1) / FACE_STEPS).add(end).multiplyScalar(0.5);
              expect(p.clone().add(end).distanceTo(c)).toBeGreaterThan(face.eye.radius);
              expect(p.clone().add(mid).distanceTo(c)).toBeGreaterThan(face.eye.radius);
            }
        }
      }
    }
    expect(lowered).toBeGreaterThan(4);
  });

  it('smile lifts the corners of the mouth; fierce lowers the inner brows and the corners', () => {
    const { body, brows, face } = bodies[id]!;
    for (const corner of [face.corner.L, face.corner.R]) {
      const i = nearest(body, corner);
      expect(delta(body, 'smile', i).y).toBeGreaterThan(0.002);
      expect(delta(body, 'fierce', i).y).toBeLessThan(-0.002);
    }
    for (const inner of [face.brow.innerL, face.brow.innerR]) {
      expect(delta(brows, 'fierce', nearest(brows, inner)).y).toBeLessThan(-0.002);
      // The brow mesh moves with the skin under it (the nearest skin vertex is a few millimetres away, so within a quarter of the move).
      for (const amount of [0.5, 1]) {
        const skin = delta(body, 'fierce', nearest(body, inner), amount);
        expect(delta(brows, 'fierce', nearest(brows, inner), amount).distanceTo(skin)).toBeLessThan(skin.length() * 0.25);
      }
    }
  });

  it('shows one expression at a time, filling its steps in turn', () => {
    const { body } = bodies[id]!;
    const steps = (e: FaceExpressionId) => Array.from({ length: FACE_STEPS }, (_, s) => Math.round(body.morphTargetInfluences![body.morphTargetDictionary![faceMorphName(e, s + 1)]!]! * 100) / 100);
    setFaceMorphs(body, 'smile', 0.4);
    expect(steps('smile')).toEqual([1, 0.6, 0, 0]);
    expect([...steps('serene'), ...steps('fierce')].every((w) => w === 0)).toBe(true);
    setFaceMorphs(body, 'fierce', 3);
    expect(steps('fierce')).toEqual([1, 1, 1, 1]);
    expect(steps('smile')).toEqual([0, 0, 0, 0]);
    setFaceMorphs(body, null, 1);
    expect(steps('fierce')).toEqual([0, 0, 0, 0]);
  });
});
