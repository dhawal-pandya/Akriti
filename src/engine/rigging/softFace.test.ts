import { Vector3, type SkinnedMesh } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildShapedLab, type Lab } from '../../test/rigLab';
import type { ShapeValues } from '../../types/bodyShape';
import { weldedNeighbours } from '../geometry/smoothing';
import type { FaceLandmarks } from './faceExpressions';

/**
 * The soft face (Roadmap 2, Phase 13.7), on the real bodies: Soft face
 * rounds the lower face and leaves the eyes, nose and lips; Eyes open
 * raises the upper lids; Brow thickness and Lashes thin the brow mesh's
 * brows and lash lines.
 */

const BODIES = ['ubc-male', 'ubc-female'] as const;
interface Face {
  reshape: (v: ShapeValues) => Lab;
  brows: SkinnedMesh;
  face: FaceLandmarks;
  head: number[];
}
const labs = new Map<string, Face>();

beforeAll(async () => {
  for (const id of BODIES) {
    const { rig, reshape } = await buildShapedLab(id);
    const size = (m: SkinnedMesh) => m.geometry.getAttribute('position').count;
    const body = [...rig.meshes].sort((a, b) => size(b) - size(a))[0]!;
    const brows = rig.meshes.find((m) => /brow/i.test(m.name))!;
    labs.set(id, { reshape, brows, face: body.geometry.userData.akritiFace as FaceLandmarks, head: reshape({}).vertexIndices('head', 0.5) });
  }
}, 120_000);

/** The head's vertices at rest and with a shape. */
function heads(id: string, values: ShapeValues): [Vector3[], Vector3[]] {
  const { reshape, head } = labs.get(id)!;
  return [reshape({}).vertices(head), reshape(values).vertices(head)];
}

/** The brow mesh's vertices as shown with a shape (its morphs and skin applied). */
function browsWith(id: string, values: ShapeValues): Vector3[] {
  const { reshape, brows } = labs.get(id)!;
  reshape(values).root.updateMatrixWorld(true);
  brows.skeleton.update();
  const n = brows.geometry.getAttribute('position').count;
  return Array.from({ length: n }, (_, i) => brows.getVertexPosition(i, new Vector3()).applyMatrix4(brows.matrixWorld));
}

/** Summed height of a piece across slivers 1.5 mm wide: how thick a brow or lash line is along its length. */
function thickness(points: Vector3[]): number {
  const lo = new Map<number, number>();
  const hi = new Map<number, number>();
  for (const p of points) {
    const k = Math.round(p.x / 0.0015);
    lo.set(k, Math.min(lo.get(k) ?? Infinity, p.y));
    hi.set(k, Math.max(hi.get(k) ?? -Infinity, p.y));
  }
  let sum = 0;
  for (const [k, l] of lo) sum += hi.get(k)! - l;
  return sum;
}

describe.each(BODIES)('the soft face on %s', (id) => {
  it('Soft face rounds the lower face (the jaw line fills out) and leaves the eyes, nose tip and lips', () => {
    const { face } = labs.get(id)!;
    const [rest, soft] = heads(id, { softFace: 1 });
    // The face's half-width 2.5 cm below the mouth, in front of the ears.
    const width = (vs: Vector3[]) =>
      Math.max(...vs.filter((p) => Math.abs(p.y - (face.mouth[1] - 0.025)) < 0.004 && p.z > face.eye.L[2] - 0.05).map((p) => Math.abs(p.x)));
    expect(width(soft) - width(rest)).toBeGreaterThan(0.002);
    const eyes = [new Vector3(...face.eye.L), new Vector3(...face.eye.R)];
    const tip = new Vector3(...face.noseTip);
    const cornerX = Math.abs(face.corner.L[0]);
    rest.forEach((p, i) => {
      // The fuller cheeks lift the lower lid a little (as the Cheeks slider does): up to a millimetre.
      if (eyes.some((e) => p.distanceTo(e) < face.eye.radius + 0.003)) expect(p.distanceTo(soft[i]!), `eye, vertex ${i}`).toBeLessThan(0.0012);
      const nearNose = p.distanceTo(tip) < 0.01;
      const onLips = Math.abs(p.x) < cornerX - 0.006 && Math.abs(p.y - face.mouth[1]) < 0.004 && p.z > face.mouth[2] - 0.008;
      if (nearNose || onLips) expect(p.distanceTo(soft[i]!), `vertex ${i}`).toBeLessThan(0.0008);
    });
  });

  it('Eyes open raises the upper lids and keeps the skin off the eyeballs', () => {
    const { face } = labs.get(id)!;
    const [rest, open] = heads(id, { eyesOpen: 1 });
    const eyes = [new Vector3(...face.eye.L), new Vector3(...face.eye.R)];
    let rise = 0;
    let lid = 0;
    rest.forEach((p, i) => {
      for (const e of eyes) {
        const rel = p.clone().sub(e);
        if (rel.length() < face.eye.radius + 0.003 && rel.y > 0.002 && rel.z > 0 && Math.abs(rel.x) < face.eye.radius * 0.6) {
          rise += open[i]!.y - p.y;
          lid++;
        }
        if (p.distanceTo(e) >= face.eye.radius) expect(open[i]!.distanceTo(e), `vertex ${i}`).toBeGreaterThan(face.eye.radius - 1e-4);
      }
    });
    expect(lid).toBeGreaterThan(4);
    expect(rise / lid).toBeGreaterThan(0.0006);
  });

  it('Brow thickness thins the brows and Lashes the lash lines (the wing shorter); each leaves the other', () => {
    const { face, brows } = labs.get(id)!;
    const rest = browsWith(id, {});
    // The mesh's pieces (connected parts): a brow's sits well above its eye, a lash line's at it.
    const index = brows.geometry.index ? (brows.geometry.index.array as ArrayLike<number>) : null;
    const { weld, neighbours } = weldedNeighbours(rest.flatMap((p) => [p.x, p.y, p.z]), index);
    const piece = new Int32Array(neighbours.length).fill(-1);
    for (let v = 0, n = 0; v < neighbours.length; v++) {
      if (piece[v]! >= 0) continue;
      const stack = [v];
      piece[v] = n;
      while (stack.length) for (const u of neighbours[stack.pop()!]!) if (piece[u]! < 0) (piece[u] = n), stack.push(u);
      n++;
    }
    const meanY = new Map<number, [number, number]>();
    rest.forEach((p, i) => {
      const m = meanY.get(piece[weld[i]!]!) ?? [0, 0];
      meanY.set(piece[weld[i]!]!, [m[0] + p.y, m[1] + 1]);
    });
    const isBrow = rest.map((_, i) => {
      const [sum, n] = meanY.get(piece[weld[i]!]!)!;
      return sum / n > face.eye.L[1] + 0.009;
    });
    expect(new Set(isBrow).size, 'brows and lash lines both found').toBe(2);
    const brow = (vs: Vector3[]) => vs.filter((_, i) => isBrow[i]);
    const lash = (vs: Vector3[]) => vs.filter((_, i) => !isBrow[i]);
    const side = (vs: Vector3[], k: number) => vs.filter((p) => p.x * k > 0);
    const thin = browsWith(id, { browThickness: -1 });
    const light = browsWith(id, { lashes: -1 });
    for (const k of [1, -1]) {
      expect(thickness(side(brow(thin), k)) / thickness(side(brow(rest), k)), `brows, side ${k}`).toBeLessThan(0.6);
      expect(thickness(side(lash(light), k)) / thickness(side(lash(rest), k)), `lashes, side ${k}`).toBeLessThan(0.7);
      // The wing: the lash line's outermost reach comes in.
      const reach = (vs: Vector3[]) => Math.max(...side(lash(vs), k).map((p) => p.x * k));
      expect(reach(rest) - reach(light), `wing, side ${k}`).toBeGreaterThan(0.001);
    }
    // Each slider leaves the other's piece where it was.
    lash(thin).forEach((p, i) => expect(p.distanceTo(lash(rest)[i]!)).toBeLessThan(1e-5));
    brow(light).forEach((p, i) => expect(p.distanceTo(brow(rest)[i]!)).toBeLessThan(1e-5));
  });
});
