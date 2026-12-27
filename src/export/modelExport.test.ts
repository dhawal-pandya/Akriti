// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { BufferAttribute, BufferGeometry, Color, DataTexture, Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, SkinnedMesh, Vector3, type Object3D } from 'three';
import { GARMENT_ATTRIBUTE, PUSH_ATTRIBUTE, REST_ATTRIBUTE, TEXTILE_REACH, hideAt, textileMaterial, type TextileLook } from '../engine/garments/textiles';
import { loadLab } from '../test/rigLab';
import { POSE_PRESET_MAP, presetPoseData } from '../data/presets/poses';
import { SCENERY_BUILDERS } from '../engine/attachments/sceneryBuilders';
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

  it('keeps shades painted into vertex colours (a bush), and adds none where the material ignores them', () => {
    const bush = SCENERY_BUILDERS.bush!();
    const plain = new Mesh(new BufferGeometry(), new MeshStandardMaterial());
    plain.geometry.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), 3));
    plain.geometry.setAttribute('color', new BufferAttribute(new Float32Array(9).fill(0.2), 3));
    plain.name = 'plain';
    const scene = new Group().add(bush, plain);
    scene.updateMatrixWorld(true);
    const { root } = bakeScene(scene, { viewFrom: new Vector3(0, 1, 3) });
    const out = new Map<string, Mesh>();
    root.traverse((o) => o instanceof Mesh && out.set(o.name || (o.material as MeshStandardMaterial).name, o));
    let source: Mesh | undefined;
    bush.traverse((o) => o instanceof Mesh && (o.material as MeshStandardMaterial).name === 'foliage' && (source = o));
    const leaves = [...out.values()].find((m) => (m.material as MeshStandardMaterial).name === 'foliage')!;
    const col = leaves.geometry.getAttribute('color');
    expect(col).toBeTruthy();
    expect((leaves.material as MeshStandardMaterial).vertexColors).toBe(true);
    // The first vertex the leaves' triangles use keeps its green.
    const first = source!.geometry.getIndex() ? source!.geometry.getIndex()!.getX(0) : 0;
    const was = source!.geometry.getAttribute('color');
    for (let c = 0; c < 3; c++) expect(col.getComponent(0, c)).toBeCloseTo(was.getComponent(first, c), 5);
    expect(col.getY(0)).toBeGreaterThan(col.getX(0));
    expect(out.get('plain')!.geometry.getAttribute('color')).toBeUndefined();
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

  it("keeps a hide's marks: a tiger's stripes in the vertices' colours, as the shader draws them, over a white texture", () => {
    const tiger: TextileLook = { base: '#c97a26', border: '#c97a26', line: '#c97a26', hemBorder: 0, topBorder: 0, silk: 0.15, hide: { pattern: 'stripes', colour: '#17100a' } };
    // A ring of cloth round the hips (radius 0.16 m), 20 cm tall, 2 cm apart.
    const g = new BufferGeometry();
    const pos: number[] = [];
    const place: number[] = [];
    const cols = 50, rows = 11;
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const a = (c / cols) * Math.PI * 2;
        pos.push(Math.sin(a) * 0.16, 1 - r * 0.02, Math.cos(a) * 0.16);
        place.push(0.2 - r * 0.02, r * 0.02);
      }
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute(GARMENT_ATTRIBUTE, new BufferAttribute(new Float32Array(place), 2));
    g.setAttribute(REST_ATTRIBUTE, new BufferAttribute(new Float32Array(pos), 3));
    const index: number[] = [];
    for (let r = 0; r + 1 < rows; r++) for (let c = 0; c + 1 < cols; c++) index.push(r * cols + c, (r + 1) * cols + c, r * cols + c + 1, (r + 1) * cols + c, (r + 1) * cols + c + 1, r * cols + c + 1);
    g.setIndex(index);
    const { root } = bakeScene(new Group().add(new Mesh(g, textileMaterial(tiger, 'garment:tiger'))), { viewFrom: new Vector3(0, 1, 3) });
    let baked: Mesh | null = null;
    root.traverse((o) => o instanceof Mesh && (baked = o));
    const mesh = baked as unknown as Mesh;
    expect(mesh.geometry.getAttribute(REST_ATTRIBUTE)).toBeUndefined();
    const colour = mesh.geometry.getAttribute('color');
    expect(colour.count).toBe(cols * rows);
    const m = mesh.material as MeshPhysicalMaterial;
    expect(m.vertexColors).toBe(true);
    const d = (m.map as DataTexture).image.data as Uint8Array;
    expect(Math.min(d[0]!, d[1]!, d[2]!)).toBeGreaterThan(250);
    // Each vertex as the pattern has it there: orange, black, or between.
    const base = new Color(tiger.base), marks = new Color(tiger.hide!.colour);
    let striped = 0;
    const at = mesh.geometry.getAttribute('position');
    for (let v = 0; v < colour.count; v++) {
      // The cloth is where it was at rest (nothing moved it).
      const f = hideAt(tiger.hide!, [at.getX(v), at.getY(v), at.getZ(v)]);
      const want = base.clone().lerp(marks, f);
      expect(colour.getX(v)).toBeCloseTo(want.r, 4);
      expect(colour.getZ(v)).toBeCloseTo(want.b, 4);
      if (f > 0.9) striped++;
    }
    // Striped, not all one colour.
    expect(striped / colour.count).toBeGreaterThan(0.05);
    expect(striped / colour.count).toBeLessThan(0.6);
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
