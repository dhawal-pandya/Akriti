import { Matrix4, Vector3, type SkinnedMesh } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { findSkinnedMeshes, loadSkeletonFromGlb } from '../../test/glbSkeleton';
import { addRegionWeights, FACE_REGION_ATTRIBUTE, palmNormal, REGION_ATTRIBUTE } from './bodyRegions';
import { addFaceMorphs, type FaceLandmarks } from './faceExpressions';
import { bindRig, type RigBinding } from './rigBinding';
import { UE_MANNEQUIN_MAPPING } from './rigMappings';

interface Body {
  body: SkinnedMesh;
  binding: RigBinding;
  face: FaceLandmarks;
  w: Float32Array;
}
const bodies: Record<string, Body> = {};

beforeAll(async () => {
  for (const id of ['ubc-male', 'ubc-female']) {
    const root = await loadSkeletonFromGlb(`models/${id}.glb`, { meshes: true });
    const binding = bindRig(root, UE_MANNEQUIN_MAPPING);
    const [body, brows, eyes] = findSkinnedMeshes(root).sort((a, b) => b.geometry.getAttribute('position').count - a.geometry.getAttribute('position').count);
    const face = addFaceMorphs(body!, brows!, eyes!, binding, new Matrix4())!;
    const w = addRegionWeights(body!, binding, face, new Matrix4());
    bodies[id] = { body: body!, binding, face, w };
  }
});

const PART = { lips: 0, lids: 1, hands: 2, feet: 3 } as const;
/** A part's weight on a vertex (the soles are stored inverted). */
const weight = (b: Body, part: keyof typeof PART, v: number) => (part === 'feet' ? 1 - b.w[v * 4 + 3]! : b.w[v * 4 + PART[part]]!);

/** Vertices near a point (figure space = mesh space here). */
function near(b: Body, at: Vector3, radius: number): number[] {
  const pos = b.body.geometry.getAttribute('position');
  const p = new Vector3();
  const out: number[] = [];
  for (let v = 0; v < pos.count; v++) if (p.fromBufferAttribute(pos, v).distanceTo(at) < radius) out.push(v);
  return out;
}
const jointAt = (b: Body, id: string) => new Vector3().setFromMatrixPosition(b.binding.restInRoot.get(id as never)!);
const max = (b: Body, part: keyof typeof PART, vs: number[]) => Math.max(0, ...vs.map((v) => weight(b, part, v)));

describe.each(['ubc-male', 'ubc-female'])('part weights on %s', (id) => {
  it('are added once, four per vertex, all between 0 and 1', () => {
    const b = bodies[id]!;
    const attr = b.body.geometry.getAttribute(REGION_ATTRIBUTE);
    expect(attr.itemSize).toBe(4);
    expect(addRegionWeights(b.body, b.binding, b.face, new Matrix4())).toBe(attr.array);
    for (const x of b.w) expect(x >= 0 && x <= 1).toBe(true);
  });

  it('the bare face (Phase 13.5): full round the eyes, nose and mouth; nothing on the scalp, the ears or the neck', () => {
    const b = bodies[id]!;
    const f = b.body.geometry.getAttribute(FACE_REGION_ATTRIBUTE);
    expect(f.itemSize).toBe(1);
    const face = (vs: number[]) => Math.max(0, ...vs.map((v) => f.getX(v)));
    const head = jointAt(b, 'head');
    expect(face(near(b, new Vector3(...b.face.noseTip), 0.006))).toBeGreaterThan(0.9);
    expect(face(near(b, new Vector3(...b.face.mouth), 0.006))).toBeGreaterThan(0.9);
    // Under each eye, on the cheek.
    for (const eye of [b.face.eye.L, b.face.eye.R]) expect(face(near(b, new Vector3(eye[0], eye[1] - 0.02, eye[2] + b.face.eye.radius * 0.6), 0.008))).toBeGreaterThan(0.5);
    // The crown, the back of the head, beside the ears and the front of the neck stay skin.
    const crown = near(b, head.clone().add(new Vector3(0, 0.17, 0)), 0.05);
    const back = near(b, head.clone().add(new Vector3(0, 0.08, -0.1)), 0.03);
    const ears = near(b, new Vector3(b.face.eye.L[0] * 2.4, b.face.eye.L[1] - 0.02, head.z - 0.01), 0.02);
    const throat = near(b, jointAt(b, 'neck').add(new Vector3(0, 0.02, 0.05)), 0.03);
    for (const [name, vs] of Object.entries({ crown, back, ears, throat })) {
      expect(vs.length, name).toBeGreaterThan(0);
      expect(face(vs), name).toBeLessThan(0.05);
    }
  });

  it('the lips: full on the mouth, nothing on the nose tip or the chin', () => {
    const b = bodies[id]!;
    const mouth = new Vector3(...b.face.mouth);
    expect(max(b, 'lips', near(b, mouth, 0.004))).toBeGreaterThan(0.9);
    expect(max(b, 'lips', near(b, new Vector3(...b.face.noseTip), 0.005))).toBe(0);
    expect(max(b, 'lips', near(b, mouth.clone().add(new Vector3(0, -0.035, 0)), 0.006))).toBe(0);
  });

  it('the eyelids: on the upper lid, not on the cheek or the brow', () => {
    const b = bodies[id]!;
    const pos = b.body.geometry.getAttribute('position');
    const p = new Vector3();
    for (const eye of [b.face.eye.L, b.face.eye.R]) {
      const c = new Vector3(...eye);
      const r = b.face.eye.radius;
      // The upper lid: skin a few millimetres off the eyeball, above and in front of its centre.
      let lid = 0;
      for (let v = 0; v < pos.count; v++) {
        const rel = p.fromBufferAttribute(pos, v).sub(c);
        if (rel.length() < r + 0.006 && rel.y > r * 0.3 && rel.z > r * 0.3 && Math.abs(rel.x) < r * 0.5) lid = Math.max(lid, weight(b, 'lids', v));
      }
      expect(lid).toBeGreaterThan(0.5);
      expect(max(b, 'lids', near(b, c.clone().add(new Vector3(0, -0.03, r)), 0.005))).toBe(0);
      expect(max(b, 'lids', near(b, new Vector3(eye[0], b.face.brow.innerL[1] + 0.004, eye[2] + r), 0.004))).toBeLessThan(0.2);
    }
  });

  it('the palms face the thumb side; palms and fingertips take the colour, the back of the hand does not', () => {
    const b = bodies[id]!;
    for (const side of ['L', 'R'] as const) {
      const n = palmNormal(b.binding, side, new Matrix4())!;
      const hand = jointAt(b, `hand.${side}`);
      const palmCentre = hand.clone().lerp(jointAt(b, `middle1.${side}`), 0.5);
      const pos = b.body.geometry.getAttribute('position');
      const p = new Vector3();
      // Of the vertices round the middle of the hand, the palm side is coloured and the back is not.
      let palm = 0;
      let back = 1;
      for (const v of near(b, palmCentre, 0.03)) {
        const d = p.fromBufferAttribute(pos, v).sub(palmCentre).dot(n);
        if (d > 0.008) palm = Math.max(palm, weight(b, 'hands', v));
        if (d < -0.008) back = Math.min(back, weight(b, 'hands', v));
      }
      expect(palm).toBeGreaterThan(0.6);
      expect(back).toBeLessThan(0.1);
      // Every fingertip.
      for (const f of ['thumb', 'index', 'middle', 'ring', 'pinky']) expect(max(b, 'hands', near(b, jointAt(b, `${f}3.${side}`), 0.012))).toBeGreaterThan(0.35);
      // Not the forearm.
      expect(max(b, 'hands', near(b, jointAt(b, `forearm.${side}`).lerp(hand, 0.5), 0.03))).toBe(0);
    }
  });

  it('the soles, not the top of the foot or the shin', () => {
    const b = bodies[id]!;
    const pos = b.body.geometry.getAttribute('position');
    const p = new Vector3();
    for (const side of ['L', 'R'] as const) {
      const foot = jointAt(b, `foot.${side}`);
      let sole = 0;
      let top = 0;
      for (const v of near(b, foot.clone().add(new Vector3(0, -foot.y / 2, 0.05)), 0.09)) {
        p.fromBufferAttribute(pos, v);
        if (p.y < 0.012) sole = Math.max(sole, weight(b, 'feet', v));
        if (p.y > foot.y - 0.01) top = Math.max(top, weight(b, 'feet', v));
      }
      expect(sole).toBeGreaterThan(0.7);
      expect(top).toBeLessThan(0.15);
      expect(max(b, 'feet', near(b, jointAt(b, `shin.${side}`).lerp(foot, 0.5), 0.04))).toBe(0);
    }
  });

  it('no part on the chest, the back or the thighs', () => {
    const b = bodies[id]!;
    for (const joint of ['spine3', 'spine1', 'thigh.L', 'thigh.R']) {
      const vs = near(b, jointAt(b, joint), 0.15);
      for (const part of ['lips', 'lids', 'hands', 'feet'] as const) expect(max(b, part, vs)).toBe(0);
    }
  });
});
