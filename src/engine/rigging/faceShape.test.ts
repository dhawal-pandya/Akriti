import { Vector3, type SkinnedMesh } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildShapedLab, type Lab } from '../../test/rigLab';
import type { ShapeParamId, ShapeValues } from '../../types/bodyShape';
import { morphInfluences } from './bodyShape';
import type { FaceLandmarks } from './faceExpressions';

/**
 * The rest of the face (Roadmap 2, Phase 13.7), on the real bodies: each
 * slider moves its own part of the face the way its label says, the same on
 * both sides; the eye's own sliders keep the lids on the eyeballs (which grow
 * and slide with them, and with nothing else); Age is young below zero and
 * old above it.
 */

const BODIES = ['ubc-male', 'ubc-female'] as const;
interface Face {
  reshape: (v: ShapeValues) => Lab;
  eyes: SkinnedMesh;
  face: FaceLandmarks;
  head: number[];
}
const labs = new Map<string, Face>();

beforeAll(async () => {
  for (const id of BODIES) {
    const { rig, reshape } = await buildShapedLab(id);
    const size = (m: SkinnedMesh) => m.geometry.getAttribute('position').count;
    const sorted = [...rig.meshes].sort((a, b) => size(b) - size(a));
    const body = sorted[0]!;
    const eyes = sorted.filter((m) => m !== body && !/brow/i.test(m.name)).at(-1)!;
    labs.set(id, { reshape, eyes, face: body.geometry.userData.akritiFace as FaceLandmarks, head: reshape({}).vertexIndices('head', 0.5) });
  }
}, 180_000);

/** The head's vertices at rest and with a shape. */
function heads(id: string, values: ShapeValues): [Vector3[], Vector3[]] {
  const { reshape, head } = labs.get(id)!;
  return [reshape({}).vertices(head), reshape(values).vertices(head)];
}

/** The eyeballs' vertices as shown with a shape. */
function eyeballs(id: string, values: ShapeValues): Vector3[] {
  const { reshape, eyes } = labs.get(id)!;
  reshape(values).root.updateMatrixWorld(true);
  eyes.skeleton.update();
  const n = eyes.geometry.getAttribute('position').count;
  return Array.from({ length: n }, (_, i) => eyes.getVertexPosition(i, new Vector3()).applyMatrix4(eyes.matrixWorld));
}

/** The mean movement of the vertices `pick` chooses (by their rest position), and how many. */
function meanMove(rest: Vector3[], after: Vector3[], pick: (p: Vector3) => boolean): { d: Vector3; n: number } {
  const d = new Vector3();
  let n = 0;
  rest.forEach((p, i) => {
    if (!pick(p)) return;
    d.add(after[i]!.clone().sub(p));
    n++;
  });
  return { d: n ? d.divideScalar(n) : d, n };
}

const NEW_SLIDERS: ShapeParamId[] = [
  'eyeSize', 'eyeSpacing', 'eyeTilt', 'eyeShape', 'lips', 'mouthWidth', 'cheekbones', 'chinLength', 'chinForward', 'chinWidth',
  'faceLength', 'faceWidth', 'forehead', 'noseLength', 'noseBridge', 'noseTip',
];

describe('Age drives two morphs', () => {
  it('young below zero, old above it, neither at zero', () => {
    const at = (age: number) => morphInfluences({ age });
    expect([at(0)['feat-young'], at(0)['feat-old']]).toEqual([0, 0]);
    expect([at(-0.5)['feat-young'], at(-0.5)['feat-old']]).toEqual([0.5, 0]);
    expect([at(0.7)['feat-young'], at(0.7)['feat-old']]).toEqual([0, 0.7]);
  });
});

describe.each(BODIES)('the face sliders on %s', (id) => {
  it.each([...NEW_SLIDERS.flatMap((k) => [[k, 1], [k, -1]] as [ShapeParamId, number][]), ['age', 1], ['age', -1]] as [ShapeParamId, number][])(
    '%s at %d moves the face, the same on both sides',
    (key, v) => {
      const [rest, after] = heads(id, { [key]: v });
      let most = 0;
      const sum = { L: new Vector3(), R: new Vector3() };
      rest.forEach((p, i) => {
        const d = after[i]!.clone().sub(p);
        most = Math.max(most, d.length());
        if (Math.abs(p.x) > 0.002) sum[p.x > 0 ? 'L' : 'R'].add(d);
      });
      expect(most).toBeGreaterThan(0.0012);
      // Mirrored: the sideways movements opposite, the rest alike (the mesh's two halves are not quite twins).
      const scale = Math.max(sum.L.length(), sum.R.length());
      expect(Math.abs(sum.L.x + sum.R.x) / scale, 'x').toBeLessThan(0.15);
      expect(Math.abs(sum.L.y - sum.R.y) / scale, 'y').toBeLessThan(0.15);
      expect(Math.abs(sum.L.z - sum.R.z) / scale, 'z').toBeLessThan(0.15);
    },
  );

  it('the eye sliders keep the lids on the eyeballs, which grow and slide with them and stay put otherwise', () => {
    const { face } = labs.get(id)!;
    const r = face.eye.radius;
    const centres = [new Vector3(...face.eye.L), new Vector3(...face.eye.R)];
    const restBalls = eyeballs(id, {});
    const spread = (vs: Vector3[], c: Vector3) => {
      const near = vs.filter((p) => p.distanceTo(c) < 2 * r);
      return near.reduce((a, p) => a + p.distanceTo(c), 0) / near.length;
    };
    for (const v of [1, -1]) {
      // Eye size: the eyeball grows (or shrinks) by up to an eighth; the lids round it stay outside it.
      const balls = eyeballs(id, { eyeSize: v });
      for (const c of centres) expect(spread(balls, c) / spread(restBalls, c)).toBeCloseTo(1 + 0.12 * v, 1);
      const [rest, after] = heads(id, { eyeSize: v });
      rest.forEach((p, i) => {
        for (const c of centres) {
          const before = p.distanceTo(c);
          if (before < r || before > r + 0.004 || p.z < c.z) continue;
          expect(after[i]!.distanceTo(c), `lid vertex ${i}`).toBeGreaterThan((1 + 0.12 * v) * r - 3e-4);
        }
      });
      // Eye spacing: each eye with its eyeball moves out (or in).
      const wide = eyeballs(id, { eyeSpacing: v });
      const mean = (vs: Vector3[], k: number) => vs.filter((p) => p.x * k > 0).reduce((a, p) => a + p.x, 0) / vs.filter((p) => p.x * k > 0).length;
      expect(Math.sign(mean(wide, 1) - mean(restBalls, 1))).toBe(v);
      expect(Math.sign(mean(wide, -1) - mean(restBalls, -1))).toBe(-v);
    }
    // Nothing else moves the eyeballs (old included); young enlarges them.
    for (const values of [{ eyeTilt: 1 }, { eyeShape: 1 }, { lips: 1 }, { faceWidth: 1 }, { faceLength: 1 }, { age: 1 }] as ShapeValues[]) {
      const balls = eyeballs(id, values);
      balls.forEach((p, i) => expect(p.distanceTo(restBalls[i]!), JSON.stringify(values)).toBeLessThan(1e-6));
    }
    expect(spread(eyeballs(id, { age: -1 }), centres[0]!)).toBeGreaterThan(spread(restBalls, centres[0]!));
  });

  it('Eye tilt raises the outer corners; Eye shape opens the lids at their middle (round) or narrows them (almond)', () => {
    const { face } = labs.get(id)!;
    const r = face.eye.radius;
    for (const [c, k] of [[face.eye.L, 1], [face.eye.R, -1]] as const) {
      const near = (p: Vector3) => Math.hypot(p.x - c[0], p.y - c[1], p.z - c[2]) < r + 0.004 && p.z > c[2];
      const [rest, tilt] = heads(id, { eyeTilt: 1 });
      const outer = meanMove(rest, tilt, (p) => near(p) && (p.x - c[0]) * k > 0.6 * r);
      const inner = meanMove(rest, tilt, (p) => near(p) && (p.x - c[0]) * k < -0.6 * r);
      expect(outer.n).toBeGreaterThan(2);
      expect(outer.d.y).toBeGreaterThan(0.0006);
      expect(inner.d.y).toBeLessThan(-0.0006);
      const upperMiddle = (p: Vector3) => near(p) && p.y - c[1] > 0.3 * r && Math.abs(p.x - c[0]) < 0.4 * r;
      const [rest2, round] = heads(id, { eyeShape: 1 });
      const [, almond] = heads(id, { eyeShape: -1 });
      expect(meanMove(rest2, round, upperMiddle).d.y).toBeGreaterThan(0.0003);
      expect(meanMove(rest2, almond, upperMiddle).d.y).toBeLessThan(-0.0003);
    }
  });

  it('each of the rest moves its own part of the face its own way', () => {
    const { face } = labs.get(id)!;
    const s = (face.eye.L[0] - face.eye.R[0]) / 0.0676;
    const eye = face.eye.L;
    const front = (p: Vector3) => p.z > eye[2] - 0.03 * s;
    const mouthY = face.mouth[1];
    const cornerX = Math.abs(face.corner.L[0]);
    const chin = (p: Vector3) => front(p) && Math.abs(p.x) < 0.012 * s && p.y < mouthY - 0.035 * s && p.y > mouthY - 0.055 * s;
    const tip = new Vector3(...face.noseTip);
    const atTip = (p: Vector3) => p.distanceTo(tip) < 0.006 * s;
    const nearEyes = (p: Vector3) => Math.min(p.distanceTo(new Vector3(...face.eye.L)), p.distanceTo(new Vector3(...face.eye.R))) < face.eye.radius + 0.003;
    const move = (values: ShapeValues, pick: (p: Vector3) => boolean) => {
      const [rest, after] = heads(id, values);
      const m = meanMove(rest, after, pick);
      expect(m.n, JSON.stringify(values)).toBeGreaterThan(2);
      return m.d;
    };
    /** Mean movement outward (away from the middle) of a mirrored pick. */
    const outward = (values: ShapeValues, pick: (p: Vector3) => boolean) => {
      const [rest, after] = heads(id, values);
      let sum = 0;
      let n = 0;
      rest.forEach((p, i) => {
        if (!pick(p)) return;
        sum += (after[i]!.x - p.x) * Math.sign(p.x);
        n++;
      });
      expect(n, JSON.stringify(values)).toBeGreaterThan(2);
      return sum / n;
    };
    // Lips: fuller is taller about the line between them (which stays), and forward.
    const upperLip = (p: Vector3) => front(p) && Math.abs(p.x) < cornerX * 0.4 && p.y > mouthY + 0.002 * s && p.y < mouthY + 0.008 * s && p.z > face.mouth[2] - 0.006 * s;
    const lowerLip = (p: Vector3) => front(p) && Math.abs(p.x) < cornerX * 0.4 && p.y < mouthY - 0.002 * s && p.y > mouthY - 0.009 * s && p.z > face.mouth[2] - 0.006 * s;
    expect(move({ lips: 1 }, upperLip).y).toBeGreaterThan(0.0004);
    expect(move({ lips: 1 }, lowerLip).y).toBeLessThan(-0.0004);
    expect(move({ lips: -1 }, upperLip).y).toBeLessThan(-0.0004);
    expect(move({ lips: 1 }, upperLip).z).toBeGreaterThan(0.0003);
    // Mouth width: the corners out. Cheekbones: high on the cheek, out and forward.
    const corners = (p: Vector3) => front(p) && Math.abs(Math.abs(p.x) - cornerX) < 0.004 * s && Math.abs(p.y - face.corner.L[1]) < 0.004 * s;
    expect(outward({ mouthWidth: 1 }, corners)).toBeGreaterThan(0.002);
    expect(outward({ mouthWidth: -1 }, corners)).toBeLessThan(-0.002);
    const cheekbone = (p: Vector3) => Math.abs(Math.abs(p.x) - (eye[0] + 0.016 * s)) < 0.008 * s && Math.abs(p.y - (eye[1] - 0.024 * s)) < 0.008 * s && p.z > eye[2] - 0.025 * s;
    expect(outward({ cheekbones: 1 }, cheekbone)).toBeGreaterThan(0.0015);
    expect(move({ cheekbones: 1 }, cheekbone).z).toBeGreaterThan(0.001);
    // The chin: longer (down), forward, broader; the face longer below the eyes (the chin down, the eyes still).
    expect(move({ chinLength: 1 }, chin).y).toBeLessThan(-0.002);
    expect(move({ chinLength: -1 }, chin).y).toBeGreaterThan(0.002);
    expect(move({ chinForward: 1 }, chin).z).toBeGreaterThan(0.002);
    expect(move({ chinForward: -1 }, chin).z).toBeLessThan(-0.002);
    const chinSides = (p: Vector3) => front(p) && Math.abs(p.x) > 0.012 * s && Math.abs(p.x) < 0.024 * s && p.y < mouthY - 0.03 * s && p.y > mouthY - 0.05 * s;
    expect(outward({ chinWidth: 1 }, chinSides)).toBeGreaterThan(0.0015);
    expect(move({ faceLength: 1 }, chin).y).toBeLessThan(-0.004);
    expect(move({ faceLength: -1 }, chin).y).toBeGreaterThan(0.004);
    expect(move({ faceLength: 1 }, nearEyes).length()).toBeLessThan(0.0004);
    // The face broader, cheeks to jaw, the eyes left where they are.
    const jaw = (p: Vector3) => Math.abs(p.x) > 0.035 * s && p.y < mouthY && p.y > mouthY - 0.035 * s && p.z > eye[2] - 0.07 * s;
    expect(outward({ faceWidth: 1 }, jaw)).toBeGreaterThan(0.002);
    expect(outward({ faceWidth: -1 }, jaw)).toBeLessThan(-0.002);
    const [rest, narrow] = heads(id, { faceWidth: -1 });
    rest.forEach((p, i) => {
      if (nearEyes(p)) expect(narrow[i]!.distanceTo(p), `eye, vertex ${i}`).toBeLessThan(0.0006);
    });
    // The forehead forward and higher.
    const brow = (p: Vector3) => Math.abs(p.x) < 0.02 * s && p.y > eye[1] + 0.045 * s && p.y < eye[1] + 0.075 * s && p.z > eye[2] - 0.01 * s;
    expect(move({ forehead: 1 }, brow).z).toBeGreaterThan(0.003);
    // The nose: longer (the tip down), the bridge higher, the tip turned up.
    expect(move({ noseLength: 1 }, atTip).y).toBeLessThan(-0.0015);
    expect(move({ noseTip: 1 }, atTip).y).toBeGreaterThan(0.0012);
    expect(move({ noseTip: -1 }, atTip).y).toBeLessThan(-0.0012);
    const bridge = (p: Vector3) => Math.abs(p.x) < 0.004 * s && p.y < eye[1] && p.y > eye[1] - 0.018 * s && p.z > eye[2] + 0.006 * s;
    expect(move({ noseBridge: 1 }, bridge).z).toBeGreaterThan(0.0015);
    expect(move({ noseBridge: -1 }, bridge).z).toBeLessThan(-0.0015);
  });

  it('old: the lips thinner, the nose longer, jowls, the ears longer; young: the nose shorter, the jaw finer', () => {
    const { face } = labs.get(id)!;
    const s = (face.eye.L[0] - face.eye.R[0]) / 0.0676;
    const tip = new Vector3(...face.noseTip);
    const [rest, old] = heads(id, { age: 1 });
    const [, young] = heads(id, { age: -1 });
    const atTip = (p: Vector3) => p.distanceTo(tip) < 0.006 * s;
    expect(meanMove(rest, old, atTip).d.y).toBeLessThan(-0.0015);
    expect(meanMove(rest, young, atTip).d.y).toBeGreaterThan(0.0008);
    const cornerX = Math.abs(face.corner.L[0]);
    const upperLip = (p: Vector3) => Math.abs(p.x) < cornerX * 0.4 && p.y > face.mouth[1] + 0.002 * s && p.y < face.mouth[1] + 0.008 * s && p.z > face.mouth[2] - 0.006 * s;
    expect(meanMove(rest, old, upperLip).d.y).toBeLessThan(-0.0003);
    // Jowls: the lower cheek over the jaw line settles.
    const jowl = (p: Vector3) => Math.abs(Math.abs(p.x) - 0.042 * s) < 0.008 * s && Math.abs(p.y - (face.mouth[1] - 0.03 * s)) < 0.008 * s && p.z > face.mouth[2] - 0.05 * s;
    expect(meanMove(rest, old, jowl).d.y).toBeLessThan(-0.003);
    // The ears: their lowest points come down.
    const ear = (p: Vector3) => Math.abs(p.x) > face.eye.L[0] + 0.035 * s && p.z < face.eye.L[2] - 0.05 * s && p.y < face.eye.L[1] - 0.02 * s && p.y > face.eye.L[1] - 0.05 * s;
    expect(meanMove(rest, old, ear).d.y).toBeLessThan(-0.0005);
    // The young jaw finer: the face narrower 2.5 cm below the mouth.
    const width = (vs: Vector3[]) => Math.max(...vs.filter((p) => Math.abs(p.y - (face.mouth[1] - 0.025)) < 0.004 && p.z > face.eye.L[2] - 0.05).map((p) => Math.abs(p.x)));
    expect(width(young)).toBeLessThan(width(rest) + 0.003);
  });
});
