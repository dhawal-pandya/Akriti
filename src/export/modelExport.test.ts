// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { BufferAttribute, BufferGeometry, Color, DataTexture, Group, Mesh, MeshPhysicalMaterial, SkinnedMesh, Vector3, type Object3D } from 'three';
import { GARMENT_ATTRIBUTE, PUSH_ATTRIBUTE, TEXTILE_REACH, textileMaterial } from '../engine/garments/textiles';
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

describe('3D model export keeps the cloth as shown', () => {
  const look = { base: '#e2a72c', border: '#f0c45a', line: '#a3161c', hemBorder: 0.07, topBorder: 0.03, silk: 0.9 };

  it('paints the border into a texture: gold from the edge, the line inside it, then plain cloth', () => {
    // A strip of cloth 30 cm tall: the hem at the bottom, the top edge at the top.
    const g = new BufferGeometry();
    const ys = [0, 0.005, 0.03, 0.05, 0.15, 0.3];
    const pos: number[] = [];
    const place: number[] = [];
    for (const y of ys)
      for (const x of [0, 0.1]) {
        pos.push(x, y, 0);
        place.push(y, 0.3 - y);
      }
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute(GARMENT_ATTRIBUTE, new BufferAttribute(new Float32Array(place), 2));
    const index: number[] = [];
    for (let r = 0; r + 1 < ys.length; r++) index.push(r * 2, r * 2 + 1, r * 2 + 2, r * 2 + 1, r * 2 + 3, r * 2 + 2);
    g.setIndex(index);
    const scene = new Group().add(new Mesh(g, textileMaterial(look, 'garment:test')));
    const { root } = bakeScene(scene, { viewFrom: new Vector3(0, 0, 3) });
    let baked: Mesh | null = null;
    root.traverse((o) => o instanceof Mesh && (baked = o));
    const mesh = baked as unknown as Mesh;
    expect(mesh.geometry.getAttribute(GARMENT_ATTRIBUTE)).toBeUndefined();
    const uv = mesh.geometry.getAttribute('uv');
    const m = mesh.material as MeshPhysicalMaterial;
    const map = m.map as DataTexture;
    expect(map).toBeTruthy();
    expect(m.metalnessMap).toBe(m.roughnessMap);
    // The texel under a vertex, as sRGB.
    const texel = (v: number) => {
      const n = map.image.width;
      const x = Math.min(n - 1, Math.floor(uv.getX(v) * n));
      const y = Math.min(n - 1, Math.floor(uv.getY(v) * n));
      const o = (y * n + x) * 4;
      const d = map.image.data as Uint8Array;
      return new Color(d[o]! / 255, d[o + 1]! / 255, d[o + 2]! / 255);
    };
    const near = (a: Color, hex: string) => {
      const b = new Color(hex).convertLinearToSRGB();
      return Math.max(Math.abs(a.r - b.r), Math.abs(a.g - b.g), Math.abs(a.b - b.b));
    };
    // Rows: 0.005 m up (the darker rim), 0.03 (gold), 0.05 (the line), 0.15 (plain cloth).
    expect(near(texel(4), look.border)).toBeLessThan(0.02);
    expect(near(texel(6), look.line)).toBeLessThan(0.02);
    expect(near(texel(8), look.base)).toBeLessThan(0.02);
    expect(near(texel(2), look.base)).toBeGreaterThan(0.05);
    // Past the reach the cloth is plain: uv clamps there.
    expect(uv.getY(0)).toBeCloseTo(TEXTILE_REACH / TEXTILE_REACH);
  });

  it('bakes the give: fitted cloth pressed in by the body is exported where it is shown', { timeout: 120_000 }, async () => {
    // Posed (kneeling), where skinning twice or not at all would show.
    const lab = await loadLab('ubc-male');
    const data = presetPoseData(POSE_PRESET_MAP.get('everyday.kneeling')!, 'ubc-male');
    lab.set(data.joints, data.hips);
    lab.root.updateMatrixWorld(true);
    const body = lab.body as SkinnedMesh;
    const n = body.geometry.getAttribute('position').count;
    const bake = () => {
      const { root } = bakeScene(lab.root, { viewFrom: new Vector3(0, 1.5, 3) });
      let p: ArrayLike<number> = [];
      root.traverse((o) => o instanceof Mesh && o.name === body.name && (p = o.geometry.getAttribute('position').array));
      return Float32Array.from(p);
    };
    const before = bake();
    const push = new Float32Array(n * 3);
    try {
      // No give: exactly three's own skinning, as before.
      body.geometry.setAttribute(PUSH_ATTRIBUTE, new BufferAttribute(push, 3));
      const still = bake();
      for (let k = 0; k < before.length; k += 31) expect(Math.abs(still[k]! - before[k]!)).toBeLessThan(1e-5);
      // A give of 1 cm (in the mesh's bind space) moves each point by 1 cm, scaled into the world, however the bone is turned.
      for (let i = 0; i < n; i++) push[i * 3 + 1] = 0.01;
      body.geometry.setAttribute(PUSH_ATTRIBUTE, new BufferAttribute(push, 3));
      const after = bake();
      const scale = new Vector3().setFromMatrixScale(body.matrixWorld).y * new Vector3().setFromMatrixScale(body.bindMatrix).y;
      let moved = 0;
      let worst = 0;
      for (let k = 0; k < before.length / 3; k += 97) {
        const d = Math.hypot(after[k * 3]! - before[k * 3]!, after[k * 3 + 1]! - before[k * 3 + 1]!, after[k * 3 + 2]! - before[k * 3 + 2]!);
        worst = Math.max(worst, Math.abs(d - 0.01 * scale));
        moved++;
      }
      expect(moved).toBeGreaterThan(50);
      // Blended bones shorten a move where they disagree (a bent knee); never by half.
      expect(worst).toBeLessThan(0.004 * scale);
    } finally {
      body.geometry.deleteAttribute(PUSH_ATTRIBUTE);
      lab.set({}, [0, 0, 0]);
    }
  });
});
