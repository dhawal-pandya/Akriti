// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { SkinnedMesh, Vector3, type Object3D } from 'three';
import { loadLab } from '../test/rigLab';
import { POSE_PRESET_MAP, presetPoseData } from '../data/presets/poses';
import { bakeScene } from './modelExport';

const skinned = (root: Object3D) => {
  const out: SkinnedMesh[] = [];
  root.traverse((o) => o instanceof SkinnedMesh && out.push(o));
  return out;
};

describe('3D model export bakes the posed figure', () => {
  for (const body of ['ubc-male', 'ubc-female'])
    it(`matches three's own skinning on ${body}`, { timeout: 120_000 }, async () => {
      const lab = await loadLab(body);
      const data = presetPoseData(POSE_PRESET_MAP.get('deity.mahisha')!, body);
      lab.set(data.joints, data.hips);
      lab.root.updateMatrixWorld(true);
      const { root, meshes } = bakeScene(lab.root, { viewFrom: new Vector3(0, 1.5, 3) });
      expect(meshes).toBeGreaterThan(0);
      const sources = skinned(lab.root);
      const baked: { name: string; p: ArrayLike<number> }[] = [];
      root.traverse((o) => 'geometry' in o && baked.push({ name: o.name, p: (o as SkinnedMesh).geometry.getAttribute('position').array }));
      for (const src of sources) {
        const b = baked.find((x) => x.name === src.name);
        expect(b, src.name).toBeTruthy();
        const v = new Vector3();
        const count = src.geometry.getAttribute('position').count;
        let worst = 0;
        // The baker keeps the vertices the triangles use, in order of first use.
        const index = src.geometry.getIndex();
        const used: number[] = [];
        const seen = new Set<number>();
        for (let j = 0; index && j < index.count; j++) if (!seen.has(index.getX(j))) seen.add(index.getX(j)) && used.push(index.getX(j));
        if (!index) for (let i = 0; i < count; i++) used.push(i);
        for (let k = 0; k < used.length; k += 7) {
          src.getVertexPosition(used[k]!, v).applyMatrix4(src.matrixWorld);
          worst = Math.max(worst, Math.hypot(v.x - b!.p[k * 3]!, v.y - b!.p[k * 3 + 1]!, v.z - b!.p[k * 3 + 2]!));
        }
        expect(worst, src.name).toBeLessThan(1e-4);
      }
    });
});
