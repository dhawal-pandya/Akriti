import { BufferAttribute, BufferGeometry, Group, Mesh, MeshBasicMaterial, Quaternion, Skeleton, SkinnedMesh, Bone, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { NECK_BINS, NECK_ROW, NECK_ROWS, NECK_TOP, skullFit } from '../../data/assets/skullFits';
import { measureNeck } from '../fitting/skullMeasure';
import { FUR_POINTS, FUR_SKIN_ATTRIBUTE, NECK_SHARE_ATTRIBUTE, buildApeHead, furCover, furOf } from './apeHead';
import { skinHeadForm } from './apeHeadSkin';

/** Edges used by one triangle only (corners matched by position): holes in a surface that should be closed. */
function openEdges(g: BufferGeometry): number {
  const pos = g.getAttribute('position');
  const index = g.getIndex();
  const n = index ? index.count : pos.count;
  const ids = new Map<string, number>();
  const id = (v: number) => {
    const k = `${pos.getX(v).toFixed(6)},${pos.getY(v).toFixed(6)},${pos.getZ(v).toFixed(6)}`;
    let r = ids.get(k);
    if (r === undefined) ids.set(k, (r = ids.size));
    return r;
  };
  const edges = new Map<string, number>();
  for (let t = 0; t < n; t += 3) {
    const c = [0, 1, 2].map((k) => id(index ? index.getX(t + k) : t + k));
    for (let k = 0; k < 3; k++) {
      const a = c[k]!;
      const b = c[(k + 1) % 3]!;
      const key = a < b ? `${a}-${b}` : `${b}-${a}`;
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
  }
  return [...edges.values()].filter((c) => c === 1).length;
}

describe('the vanara head (Phase 13.5)', () => {
  let head: Mesh;
  let fur: Mesh;
  beforeAll(() => {
    const g = buildApeHead('ubc-male');
    head = g.children.find((o) => o.userData.akritiHeadForm) as Mesh;
    fur = g.children.find((o) => o.userData.akritiFur) as Mesh;
  }, 30000);

  it('is one closed surface, with its colour regions, crease shade and neck shares', () => {
    expect(openEdges(head.geometry)).toBe(0);
    for (const name of ['akritiFace', 'akritiRegion', 'color', NECK_SHARE_ATTRIBUTE]) expect(head.geometry.getAttribute(name), name).toBeDefined();
    // The crown goes with the head; the bottom of the collar with the neck.
    const pos = head.geometry.getAttribute('position');
    const share = head.geometry.getAttribute(NECK_SHARE_ATTRIBUTE);
    let top = 0;
    let bottom = 0;
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) > 0.15) top = Math.max(top, share.getX(i));
      if (pos.getY(i) < -0.05) bottom = Math.max(bottom, share.getX(i));
    }
    expect(top).toBe(0);
    expect(bottom).toBe(1);
  });

  it('is furred on the skull and round the face, not on the bare face', () => {
    const strands = furOf(fur)!;
    expect(strands.count).toBeGreaterThan(5000);
    const skull = skullFit('ubc-male');
    let onFace = 0;
    let finite = true;
    for (let s = 0; s < strands.count; s++) {
      const o = s * FUR_POINTS * 3;
      const [x, y, z] = [strands.points[o]!, strands.points[o + 1]!, strands.points[o + 2]!];
      if (![x, y, z].every(Number.isFinite)) finite = false;
      // The middle of the face: between the eyes and down to the mouth, in front.
      if (Math.abs(x) < 0.02 && y > 0.02 && y < 0.09 && z > skull.centre[2] + 0.08) onFace++;
    }
    expect(finite).toBe(true);
    expect(onFace).toBe(0);
  });

  it('marks its skin furred where the fur grows (Phase 13.7): the crown under full fur, the bare face none, the collar fading into the body', () => {
    // Full cover on furred skin high on the head; none on bare skin or the bottom of the collar.
    expect(furCover(0, 0)).toBe(1);
    expect(furCover(1, 0)).toBe(0);
    expect(furCover(0, 1)).toBe(0);
    // Fading down the collar, never rising.
    for (let n = 0; n < 1; n += 0.05) expect(furCover(0, n + 0.05)).toBeLessThanOrEqual(furCover(0, n));
    const pos = head.geometry.getAttribute('position');
    const furred = head.geometry.getAttribute(FUR_SKIN_ATTRIBUTE);
    expect(furred.count).toBe(pos.count);
    const skull = skullFit('ubc-male');
    let crown = 1;
    let face = 0;
    let bottom = 0;
    for (let i = 0; i < pos.count; i++) {
      const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
      const f = furred.getX(i);
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThanOrEqual(1);
      if (y > 0.15) crown = Math.min(crown, f);
      if (Math.abs(x) < 0.02 && y > 0.02 && y < 0.09 && z > skull.centre[2] + 0.08) face = Math.max(face, f);
      if (y < -0.05) bottom = Math.max(bottom, f);
    }
    expect(crown).toBeGreaterThan(0.9);
    expect(face).toBe(0);
    expect(bottom).toBeLessThan(0.05);
  });
});

describe('the neck measured for a head form (Phase 13.5)', () => {
  it('finds level rings round a tilted cylinder and the line where its weight passes a half', () => {
    // A cylinder of radius 5 cm round the y axis, its head weight rising through a half along a line 2 cm higher at the back.
    const tris: number[] = [];
    const at = (a: number, y: number) => {
      const x = 0.05 * Math.sin(a);
      const z = 0.05 * Math.cos(a);
      const line = 0.01 * -Math.cos(a);
      return [x, y, z, Math.min(1, Math.max(0, 0.5 + (y - line) / 0.04))];
    };
    const A = 48;
    for (let i = 0; i < A; i++)
      for (let y = -0.09; y < 0.07; y += 0.01) {
        const a0 = (i / A) * Math.PI * 2;
        const a1 = ((i + 1) / A) * Math.PI * 2;
        const quad = [at(a0, y), at(a1, y), at(a1, y + 0.01), at(a0, y + 0.01)];
        tris.push(...quad[0]!, ...quad[1]!, ...quad[2]!, ...quad[0]!, ...quad[2]!, ...quad[3]!);
      }
    const neck = measureNeck(Float64Array.from(tris));
    expect(neck.rings).toHaveLength(NECK_ROWS * NECK_BINS);
    expect(neck.centre[2]).toBeCloseTo(0, 3);
    for (const r of neck.rings) expect(r).toBeCloseTo(0.05, 2);
    expect(neck.front).toBeCloseTo(-0.01, 2);
    expect(neck.back).toBeCloseTo(0.01, 2);
    expect(NECK_TOP - (NECK_ROWS - 1) * NECK_ROW).toBeLessThan(neck.front - 0.04);
  });
});

describe('a head form skinned to the body (Phase 13.5)', () => {
  it('sits where it was built at rest; its crown turns with the head, its collar stays on the neck', () => {
    // A neck and a head bone, a one-triangle body bound to them, and a head form hung on the head.
    const root = new Bone();
    const neckBone = new Bone();
    neckBone.position.set(0, 1.5, 0);
    const headBone = new Bone();
    headBone.position.set(0, 0.1, 0);
    root.add(neckBone);
    neckBone.add(headBone);
    const scene = new Group();
    scene.add(root);
    const bodyGeo = new BufferGeometry();
    bodyGeo.setAttribute('position', new BufferAttribute(new Float32Array([0, 1.5, 0, 0.1, 1.5, 0, 0, 1.6, 0]), 3));
    bodyGeo.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(12), 4));
    bodyGeo.setAttribute('skinWeight', new BufferAttribute(new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]), 4));
    const body = new SkinnedMesh(bodyGeo, new MeshBasicMaterial());
    scene.add(body);
    scene.updateMatrixWorld(true);
    body.bind(new Skeleton([root, neckBone, headBone]));

    const formGeo = new BufferGeometry();
    // A crown point (all head) and a collar point (all neck), in the head's frame.
    formGeo.setAttribute('position', new BufferAttribute(new Float32Array([0, 0.2, 0, 0, -0.05, 0.05, 0.05, -0.05, 0]), 3));
    formGeo.setAttribute('normal', new BufferAttribute(new Float32Array([0, 1, 0, 0, 0, 1, 1, 0, 0]), 3));
    formGeo.setAttribute(NECK_SHARE_ATTRIBUTE, new BufferAttribute(new Float32Array([0, 1, 1]), 1));
    const form = new Mesh(formGeo, new MeshBasicMaterial());
    form.userData.akritiHeadForm = true;
    const item = new Group();
    item.add(form);
    headBone.add(item);
    scene.updateMatrixWorld(true);

    skinHeadForm(item, body, headBone, new Quaternion());
    const skinned = item.getObjectByName('akritiHeadFormSkin') as SkinnedMesh;
    expect(skinned).toBeDefined();
    expect(form.visible).toBe(false);
    const world = (i: number) => {
      scene.updateMatrixWorld(true);
      skinned.skeleton.update();
      return skinned.getVertexPosition(i, new Vector3()).applyMatrix4(skinned.matrixWorld);
    };
    const rigid = (i: number) => new Vector3().fromBufferAttribute(formGeo.getAttribute('position') as BufferAttribute, i).applyMatrix4(form.matrixWorld);
    for (let i = 0; i < 3; i++) expect(world(i).distanceTo(rigid(i))).toBeLessThan(1e-5);

    // Turn the head 40° on the neck: the crown goes with it, the collar stays.
    const collarBefore = world(1);
    headBone.quaternion.setFromAxisAngle(new Vector3(0, 1, 0), (40 * Math.PI) / 180);
    scene.updateMatrixWorld(true);
    expect(world(0).distanceTo(rigid(0))).toBeLessThan(1e-5);
    expect(world(1).distanceTo(collarBefore)).toBeLessThan(1e-5);
    expect(rigid(1).distanceTo(collarBefore)).toBeGreaterThan(0.02);
  });
});
