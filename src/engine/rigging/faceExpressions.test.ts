import { Matrix4, Vector3, type SkinnedMesh } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { findSkinnedMeshes, loadSkeletonFromGlb } from '../../test/glbSkeleton';
import { addFaceMorphs, FACE_EXPRESSIONS, setFaceMorphs, type FaceLandmarks } from './faceExpressions';
import { bindRig } from './rigBinding';
import { UE_MANNEQUIN_MAPPING } from './rigMappings';

interface Body {
  body: SkinnedMesh;
  brows: SkinnedMesh;
  eyes: SkinnedMesh;
  face: FaceLandmarks;
}

const bodies: Record<string, Body> = {};

/** The displacement of vertex `i` for a morph (figure space is the mesh's space here: the loader's root sits at the origin). */
function delta(mesh: SkinnedMesh, expression: string, i: number): Vector3 {
  const index = mesh.morphTargetDictionary![`akriti:face-${expression}`]!;
  return new Vector3().fromBufferAttribute(mesh.geometry.morphAttributes.position![index]!, i);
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

  it('adds one morph per expression to the body and the brows, once', () => {
    const { body, brows, eyes, face } = bodies[id]!;
    for (const mesh of [body, brows]) for (const e of FACE_EXPRESSIONS) expect(mesh.morphTargetDictionary).toHaveProperty(`akriti:face-${e}`);
    expect(eyes.morphTargetDictionary ?? {}).not.toHaveProperty('akriti:face-serene');
    const count = body.geometry.morphAttributes.position!.length;
    expect(addFaceMorphs(body, brows, eyes, bindRig(body.parent!, UE_MANNEQUIN_MAPPING), new Matrix4())).toBe(face);
    expect(body.geometry.morphAttributes.position!.length).toBe(count);
    expect(body.geometry.morphAttributes.normal!.length).toBe(count);
  });

  it('moves only the face, by millimetres', () => {
    const { body } = bodies[id]!;
    const pos = body.geometry.getAttribute('position');
    const p = new Vector3();
    for (const e of FACE_EXPRESSIONS) {
      let largest = 0;
      for (let i = 0; i < pos.count; i++) {
        const d = delta(body, e, i).length();
        largest = Math.max(largest, d);
        // Nothing below the chin moves (the neck and body stay as they are).
        if (p.fromBufferAttribute(pos, i).y < bodies[id]!.face.mouth[1] - 0.1) expect(d).toBe(0);
      }
      expect(largest).toBeGreaterThan(0.002);
      expect(largest).toBeLessThan(0.012);
    }
  });

  it('serene lowers the upper lids over the eyes, never into them', () => {
    const { body, face } = bodies[id]!;
    const pos = body.geometry.getAttribute('position');
    const p = new Vector3();
    let lowered = 0;
    for (const centre of [face.eye.L, face.eye.R]) {
      const c = new Vector3(...centre);
      for (let i = 0; i < pos.count; i++) {
        p.fromBufferAttribute(pos, i);
        const rel = p.clone().sub(c);
        if (rel.length() > face.eye.radius + 0.004 || rel.z < 0 || rel.y < 0.002) continue;
        const d = delta(body, 'serene', i);
        if (d.y < -0.001) lowered++;
        expect(p.clone().add(d).distanceTo(c)).toBeGreaterThan(face.eye.radius);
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
      // The brow mesh moves with the skin under it.
      const skin = delta(body, 'fierce', nearest(body, inner));
      expect(delta(brows, 'fierce', nearest(brows, inner)).distanceTo(skin)).toBeLessThan(0.0015);
    }
  });

  it('shows one expression at a time, at its strength', () => {
    const { body } = bodies[id]!;
    const at = (e: string) => body.morphTargetInfluences![body.morphTargetDictionary![`akriti:face-${e}`]!];
    setFaceMorphs(body, 'smile', 0.4);
    expect([at('serene'), at('smile'), at('fierce')]).toEqual([0, 0.4, 0]);
    setFaceMorphs(body, 'fierce', 3);
    expect([at('serene'), at('smile'), at('fierce')]).toEqual([0, 0, 1]);
    setFaceMorphs(body, null, 1);
    expect([at('serene'), at('smile'), at('fierce')]).toEqual([0, 0, 0]);
  });
});
