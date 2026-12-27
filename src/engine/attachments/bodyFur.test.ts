import { Bone, Euler, Group, Mesh, Quaternion, Skeleton, SkinnedMesh, Vector3, BufferAttribute, type ShaderMaterial } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildLab, type Lab } from '../../test/rigLab';
import { bakeScene } from '../../export/modelExport';
import { FUR_SKIN_ATTRIBUTE } from './apeHead';
import { BODY_FUR_COUNT, BODY_FUR_POINTS, bodyFurStrands, furCoverage, growBodyFur } from './bodyFur';
import { strandMaterial, strandMesh } from './strandHair';

/**
 * A vanara's fur over the body (Phase 13.7, a follow-up): on the back above
 * the waist, the shoulders and the arms but for their inner side; never the
 * chest, belly, hands or legs. The strands lie down the back and down the
 * arms, take the skin weights where they are rooted, and are skinned to the
 * body's skeleton, so they stay on the skin as it is posed.
 */

type Region = 'back' | 'chest' | 'hand' | 'leg' | 'armTop' | 'armUnder';

/** Body regions in the bind frame (+Y up, +Z front; the bind pose is a T: arms along X). */
function regions(lab: Lab) {
  const at = (id: string) => {
    const bone = lab.binding.bones.get(id)!;
    const i = lab.body.skeleton.bones.indexOf(bone as Bone);
    return new Vector3().setFromMatrixPosition(lab.body.skeleton.boneInverses[i]!.clone().invert());
  };
  const pelvis = at('pelvis');
  const spine1 = at('spine1');
  const spine3 = at('spine3');
  const shoulder = at('upperArm.L');
  const elbow = at('forearm.L');
  const hand = at('hand.L');
  return (p: Vector3): Region | null => {
    if (Math.abs(p.x) < 0.1 && p.y > spine1.y + 0.1 && p.y < spine3.y) return p.z < spine3.z - 0.06 ? 'back' : p.z > spine3.z + 0.07 ? 'chest' : null;
    if (p.x > hand.x + 0.03) return 'hand';
    if (p.y < pelvis.y - 0.12) return 'leg';
    if (p.x > shoulder.x + 0.08 && p.x < elbow.x - 0.04 && Math.abs(p.z - shoulder.z) < 0.03) return p.y > shoulder.y + 0.025 ? 'armTop' : p.y < shoulder.y - 0.025 ? 'armUnder' : null;
    return null;
  };
}

describe('a vanara’s fur over the body (Phase 13.7)', () => {
  const labs: Record<string, Lab> = {};
  beforeAll(async () => {
    labs.male = await buildLab('ubc-male');
    labs.female = await buildLab('ubc-female');
  }, 120000);

  it('grows on the back, the shoulders and the arms; never the chest, the hands or the legs, nor the arms’ underside', () => {
    for (const lab of Object.values(labs)) {
      const cover = furCoverage(lab.body, lab.binding)!;
      // The skin is marked furred where it grows, for the skin shader.
      expect(lab.body.geometry.getAttribute(FUR_SKIN_ATTRIBUTE).array).toBe(cover);
      const region = regions(lab);
      const pos = lab.body.geometry.getAttribute('position');
      const by: Record<Region, number[]> = { back: [], chest: [], hand: [], leg: [], armTop: [], armUnder: [] };
      const p = new Vector3();
      for (let i = 0; i < pos.count; i++) {
        const r = region(p.fromBufferAttribute(pos, i).applyMatrix4(lab.body.bindMatrix));
        if (r) by[r].push(cover[i]!);
      }
      const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
      for (const r of Object.keys(by) as Region[]) expect(by[r].length, `${lab.bodyId} ${r}`).toBeGreaterThan(3);
      expect(mean(by.back), lab.bodyId).toBeGreaterThan(0.8);
      expect(mean(by.armTop), lab.bodyId).toBeGreaterThan(0.6);
      expect(mean(by.armUnder), lab.bodyId).toBeLessThan(0.25);
      expect(Math.max(...by.chest), lab.bodyId).toBeLessThan(0.05);
      expect(Math.max(...by.hand), lab.bodyId).toBeLessThan(0.05);
      expect(Math.max(...by.leg), lab.bodyId).toBe(0);
    }
  });

  it('roots its strands there, lying down the back and down the arms, each on its skin’s bones; the same each time', () => {
    const lab = labs.male!;
    const region = regions(lab);
    const fur = bodyFurStrands(lab.body, lab.binding, 6000)!;
    expect(fur.count).toBe(6000);
    expect(fur.points.every(Number.isFinite)).toBe(true);
    const n = BODY_FUR_POINTS;
    const root = new Vector3();
    const tip = new Vector3();
    const seen: Partial<Record<Region, number>> = {};
    let backDown = 0;
    let armOut = 0;
    for (let s = 0; s < fur.count; s++) {
      root.fromArray(fur.points, s * n * 3).applyMatrix4(lab.body.bindMatrix);
      tip.fromArray(fur.points, (s * n + n - 1) * 3).applyMatrix4(lab.body.bindMatrix);
      const r = region(root);
      if (r) seen[r] = (seen[r] ?? 0) + 1;
      if (r === 'back' && tip.y < root.y) backDown++;
      if ((r === 'armTop' || r === 'armUnder') && tip.x > root.x) armOut++;
      const w = fur.skinWeight.slice(s * 4, s * 4 + 4);
      expect(w.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 4);
    }
    // None on the chest, hands or legs; plenty on the back and arms.
    expect(seen.chest ?? 0).toBe(0);
    expect(seen.hand ?? 0).toBe(0);
    expect(seen.leg ?? 0).toBe(0);
    expect(seen.back ?? 0).toBeGreaterThan(100);
    expect((seen.armTop ?? 0) + (seen.armUnder ?? 0)).toBeGreaterThan(50);
    // Down the back; down the (left) arm towards the hand.
    expect(backDown / seen.back!).toBeGreaterThan(0.9);
    expect(armOut / ((seen.armTop ?? 0) + (seen.armUnder ?? 0))).toBeGreaterThan(0.85);
    expect(bodyFurStrands(lab.body, lab.binding, 6000)!.points).toEqual(fur.points);
  });

  it('is skinned to the body’s skeleton: posed, each strand’s root stays where it was on the skin', () => {
    const lab = labs.female!;
    const item = new Group();
    growBodyFur(item, lab.body, lab.binding, 'low', '#a8743f', 'test');
    const fur = item.children.find((o) => (o as SkinnedMesh).isSkinnedMesh) as SkinnedMesh;
    expect(fur.skeleton).toBe(lab.body.skeleton);
    const verts = fur.geometry.getAttribute('position').count;
    expect(verts).toBe(BODY_FUR_COUNT.low * BODY_FUR_POINTS * 2);
    // Strands on the left arm, and the body's vertex nearest each root at rest.
    const body = lab.body;
    const bodyPos = body.geometry.getAttribute('position');
    // In world space (the fur is not in the scene: its frame back from the bind; the body's from its place).
    const rootOf = (s: number, out: Vector3) => fur.applyBoneTransform(s * BODY_FUR_POINTS * 2, out.fromBufferAttribute(fur.geometry.getAttribute('position'), s * BODY_FUR_POINTS * 2)).applyMatrix4(fur.bindMatrix);
    // (A skinned mesh's vertex position is already skinned, its morphs too.)
    const skinAt = (i: number, out: Vector3) => body.getVertexPosition(i, out).applyMatrix4(body.matrixWorld);
    lab.root.updateMatrixWorld(true);
    const picked: { s: number; i: number; d: number; at: Vector3 }[] = [];
    const r = new Vector3();
    const v = new Vector3();
    for (let s = 0; s < BODY_FUR_COUNT.low && picked.length < 150; s += 7) {
      rootOf(s, r);
      if (r.x < 0.45) continue;
      let best = -1;
      let bd = Infinity;
      for (let i = 0; i < bodyPos.count; i++) {
        const d = skinAt(i, v).distanceTo(r);
        if (d < bd) [bd, best] = [d, i];
      }
      picked.push({ s, i: best, d: bd, at: r.clone() });
    }
    expect(picked.length).toBeGreaterThan(50);
    // The left arm raised and bent.
    const upper = lab.binding.bones.get('upperArm.L')!;
    const fore = lab.binding.bones.get('forearm.L')!;
    const was = [upper.quaternion.clone(), fore.quaternion.clone()];
    upper.quaternion.multiply(new Quaternion().setFromEuler(new Euler(0.4, 0.2, 0.9)));
    fore.quaternion.multiply(new Quaternion().setFromEuler(new Euler(0, 0.9, 0)));
    lab.root.updateMatrixWorld(true);
    let moved = 0;
    const off: number[] = [];
    for (const p of picked) {
      rootOf(p.s, r);
      if (r.distanceTo(p.at) > 0.05) moved++;
      off.push(Math.abs(r.distanceTo(skinAt(p.i, v)) - p.d));
    }
    upper.quaternion.copy(was[0]!);
    fore.quaternion.copy(was[1]!);
    lab.root.updateMatrixWorld(true);
    expect(moved / picked.length).toBeGreaterThan(0.9);
    off.sort((a, b) => a - b);
    expect(off[Math.floor(off.length * 0.95)]!).toBeLessThan(0.004);
  });

  it('grows again only for a new body or detail; drawn Solid, the skin alone carries it', () => {
    const lab = labs.male!;
    const item = new Group();
    growBodyFur(item, lab.body, lab.binding, 'low', '#a8743f', 'a');
    const first = item.children[0] as SkinnedMesh;
    growBodyFur(item, lab.body, lab.binding, 'low', '#808080', 'a');
    expect(item.children).toEqual([first]);
    expect((first.material as ShaderMaterial).uniforms.uColor!.value.getHexString()).toBe('808080');
    // Never picked (the body under it is).
    const hits: unknown[] = [];
    first.raycast({} as never, hits as never);
    expect(hits).toHaveLength(0);
    growBodyFur(item, lab.body, lab.binding, 'solid', '#808080', 'a');
    expect(item.children).toHaveLength(0);
    growBodyFur(item, lab.body, lab.binding, 'medium', '#808080', 'b');
    expect((item.children[0] as Mesh).geometry.getAttribute('position').count).toBe(BODY_FUR_COUNT.medium * BODY_FUR_POINTS * 2);
  });

  it('strands skin on the graphics card, and the model export carries them by their bones', () => {
    const vertex = strandMaterial('#fff').vertexShader;
    expect(vertex).toContain('#ifdef USE_SKINNING');
    expect(vertex).toContain('#include <skinning_vertex>');
    // One strand on one bone, the bone moved up 1 m: the exported strand moves with it.
    const strands = strandMesh(1, 2, 0.001, new Float32Array([1]), '#a8743f', 0.15, 0.75);
    strands.update(new Float32Array([0, 0, 0, 0, 0.1, 0]));
    const g = strands.mesh.geometry;
    g.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(16), 4));
    g.setAttribute('skinWeight', new BufferAttribute(new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]), 4));
    const bone = new Bone();
    const mesh = new SkinnedMesh(g, strands.mesh.material);
    const scene = new Group().add(bone, mesh);
    scene.updateMatrixWorld(true);
    mesh.bind(new Skeleton([bone]));
    bone.position.y = 1;
    scene.updateMatrixWorld(true);
    const { root } = bakeScene(scene, { viewFrom: new Vector3(0, 1, 3) });
    let baked: Mesh | undefined;
    root.traverse((o) => {
      if ((o as Mesh).isMesh) baked = o as Mesh;
    });
    const ys = Array.from({ length: 4 }, (_, i) => baked!.geometry.getAttribute('position').getY(i));
    expect(Math.min(...ys)).toBeGreaterThan(0.99);
    expect(Math.max(...ys)).toBeLessThan(1.11);
  });
});
