// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { Bone, BoxGeometry, BufferAttribute, BufferGeometry, Color, DataTexture, Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, SkinnedMesh, Vector3, type Object3D } from 'three';
import { GARMENT_ATTRIBUTE, PUSH_ATTRIBUTE, REST_ATTRIBUTE, TEXTILE_REACH, hideAt, textileMaterial, type TextileLook } from '../engine/garments/textiles';
import { loadLab } from '../test/rigLab';
import { POSE_PRESET_MAP, presetPoseData } from '../data/presets/poses';
import { SCENERY_BUILDERS } from '../engine/attachments/sceneryBuilders';
import { bakeScene, rigScene } from './modelExport';
import { strandMesh } from '../engine/attachments/strandHair';
import { CREATURE_BUILDERS } from '../engine/creatures/creatureSpecies';
import { getCreatureBody } from '../engine/creatures/creatureJoints';
import { CREATURE_COATS, createCreature } from '../engine/creatures/creatureModel';
import { buildTrapping } from '../engine/creatures/trappings';
import { creaturePosesFor } from '../data/presets/creaturePoses';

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

  it('thins hair ribbons where they run straight, never at a strand\'s ends or in a curl (Phase 14.5)', () => {
    // Two strands of 13 points 1.5 cm apart: one hanging straight down, one a tight curl (a turn every 6 points).
    const n = 13;
    const { mesh, update } = strandMesh(2, n, 0.0004, new Float32Array([1, 1]), '#222');
    const points = new Float32Array(2 * n * 3);
    for (let k = 0; k < n; k++) {
      points.set([0, -0.015 * k, 0], k * 3);
      const a = (k / 6) * Math.PI * 2;
      points.set([0.2 + 0.01 * Math.cos(a), -0.004 * k, 0.01 * Math.sin(a)], (n + k) * 3);
    }
    update(points);
    const scene = new Group().add(mesh);
    const { root } = bakeScene(scene, { viewFrom: new Vector3(0, 0, 3) });
    let hair: Mesh | undefined;
    root.traverse((o) => o instanceof Mesh && (hair = o));
    const pos = hair!.geometry.getAttribute('position');
    const index = hair!.geometry.getIndex()!;
    // Pairs kept: the straight strand keeps its ends and every fourth point (1, 5, 9, 13); the curl keeps all 13.
    expect(pos.count).toBe((4 + n) * 2);
    expect(index.count).toBe((3 + (n - 1)) * 6);
    const ys = Array.from({ length: 4 }, (_, i) => (pos.getY(i * 2) + pos.getY(i * 2 + 1)) / 2);
    ys.forEach((y, i) => expect(y).toBeCloseTo(-0.015 * 4 * i, 4));
    // Every triangle joins neighbouring pairs of one strand.
    for (let q = 0; q < index.count; q += 3) {
      const pairs = [index.getX(q), index.getX(q + 1), index.getX(q + 2)].map((v) => v >> 1);
      expect(Math.max(...pairs) - Math.min(...pairs)).toBe(1);
      expect(Math.min(...pairs) === 3 && Math.max(...pairs) === 4).toBe(false);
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

describe('the rigged 3D model export (post-roadmap review #14)', () => {
  it('keeps the skeleton, posed as shown: skinned again from it, every part is where it was; items hang from their bones', { timeout: 120_000 }, async () => {
    const lab = await loadLab('ubc-male');
    const data = presetPoseData(POSE_PRESET_MAP.get('deity.mahisha')!, 'ubc-male');
    lab.set(data.joints, data.hips);
    // A morph in use (a body-shape or face target), baked into the exported skin.
    const body = skinned(lab.root).sort((a, b) => b.geometry.getAttribute('position').count - a.geometry.getAttribute('position').count)[0]!;
    const influences = body.morphTargetInfluences ? [...body.morphTargetInfluences] : null;
    if (body.morphTargetInfluences?.length) body.morphTargetInfluences[0] = 0.7;
    // An item held in the right hand (as items hang from their joints in the app).
    const hand = lab.binding.bones.get('hand.R')!;
    const item = new Mesh(new BoxGeometry(0.05, 0.3, 0.05), new MeshStandardMaterial());
    item.name = 'held-item';
    item.position.set(0.02, 0.1, 0);
    hand.add(item);
    const figure = new Group();
    figure.name = 'figure:f1';
    figure.userData.figureId = 'f1';
    figure.position.set(1, 0, -0.5);
    figure.rotation.y = 0.6;
    figure.add(lab.root);
    const scene = new Group().add(figure);
    scene.updateMatrixWorld(true);
    try {
      const { root, meshes } = rigScene(scene, { viewFrom: new Vector3(0, 1.5, 3), figureName: () => 'Hero' });
      expect(meshes).toBeGreaterThan(1);
      root.updateMatrixWorld(true);
      const out = new Map<string, SkinnedMesh>();
      root.traverse((o) => o instanceof SkinnedMesh && out.set(o.name, o));
      expect(root.children[0]!.name).toBe('Hero');
      for (const src of skinned(lab.root)) {
        const m = out.get(src.name)!;
        expect(m, src.name).toBeTruthy();
        // Its own copy of the bones, inside the export; no morph targets; joint indices stay integers.
        expect(m.skeleton.bones.every((b) => b instanceof Bone && !src.skeleton.bones.includes(b))).toBe(true);
        let top: Object3D = m.skeleton.bones[0]!;
        while (top.parent) top = top.parent;
        expect(top).toBe(root);
        expect(Object.keys(m.geometry.morphAttributes)).toHaveLength(0);
        expect(m.geometry.getAttribute('skinIndex').array).not.toBeInstanceOf(Float32Array);
        // Only the vertices its triangles use, in order of first use; skinned by three from the copied bones, each where it was.
        const index = src.geometry.getIndex();
        const used: number[] = [];
        const seen = new Set<number>();
        for (let j = 0; index && j < index.count; j++) if (!seen.has(index.getX(j))) seen.add(index.getX(j)) && used.push(index.getX(j));
        if (!index) for (let i = 0; i < src.geometry.getAttribute('position').count; i++) used.push(i);
        expect(m.geometry.getAttribute('position').count).toBe(used.length);
        const a = new Vector3();
        const b = new Vector3();
        let worst = 0;
        for (let k = 0; k < used.length; k += 7) {
          src.getVertexPosition(used[k]!, a).applyMatrix4(src.matrixWorld);
          m.getVertexPosition(k, b).applyMatrix4(m.matrixWorld);
          worst = Math.max(worst, a.distanceTo(b));
        }
        expect(worst, src.name).toBeLessThan(1e-4);
      }
      // The item hangs from the copy of the hand's bone, where it was.
      let held: Mesh | undefined;
      root.traverse((o) => o instanceof Mesh && o.name === 'held-item' && (held = o));
      expect(held!.parent!.name).toBe(hand.name);
      expect(held!.parent).toBeInstanceOf(Bone);
      const p0 = new Vector3().fromBufferAttribute(item.geometry.getAttribute('position'), 0).applyMatrix4(item.matrixWorld);
      const p1 = new Vector3().fromBufferAttribute(held!.geometry.getAttribute('position'), 0).applyMatrix4(held!.matrixWorld);
      expect(p0.distanceTo(p1)).toBeLessThan(1e-5);
    } finally {
      hand.remove(item);
      figure.remove(lab.root);
      if (influences && body.morphTargetInfluences) influences.forEach((v, i) => (body.morphTargetInfluences![i] = v));
      lab.set({}, 'ground');
      lab.root.updateMatrixWorld(true);
    }
  });
  it('exports a creature with its trappings skinned to its bones, and its rider on its seat, each where it was shown (Phase 14)', { timeout: 120_000 }, async () => {
    const data = CREATURE_BUILDERS.horse!(0.026);
    const body = getCreatureBody('horse')!;
    const coats = CREATURE_COATS.horse!;
    const model = createCreature(data, body.bones, coats.coats[coats.default]!);
    const walk = creaturePosesFor('horse').find((p) => p.id === 'horse-walk')!;
    model.setPose(walk.pose.joints, [0, 0, 0]);
    const bridle = buildTrapping('procedural:horse-bridle', { species: 'horse', data, bones: body.bones, skeleton: model.skeleton, colour: '#8e1b1b' })!;
    bridle.object.userData.assetId = 'horse-bridle';
    model.group.add(bridle.object);
    const horse = new Group();
    horse.name = 'figure:h';
    horse.userData.figureId = 'h';
    horse.position.set(-1, 0, 0.5);
    horse.rotation.y = 0.4;
    horse.add(model.group);
    // A rider as the renderer seats one: a seat group whose matrix is set, a placement, then the figure.
    const lab = await loadLab('ubc-male');
    const seatGroup = new Group();
    seatGroup.matrixAutoUpdate = false;
    seatGroup.matrix.makeRotationY(0.4).setPosition(-1, 1.5, 0.6);
    const rider = new Group();
    rider.name = 'figure:r';
    rider.userData.figureId = 'r';
    rider.position.set(0, -0.9, 0);
    rider.add(lab.root);
    seatGroup.add(new Group().add(rider));
    const scene = new Group().add(horse, seatGroup);
    scene.updateMatrixWorld(true);
    try {
      const { root } = rigScene(scene, { viewFrom: new Vector3(0, 1.5, 3), figureName: (id) => (id === 'h' ? 'Horse' : 'Rider') });
      root.updateMatrixWorld(true);
      const out: SkinnedMesh[] = [];
      root.traverse((o) => o instanceof SkinnedMesh && out.push(o));
      // The export keeps the vertices its triangles use, in order of first use.
      const used = (src: SkinnedMesh) => {
        const index = src.geometry.getIndex();
        const order: number[] = [];
        const seen = new Set<number>();
        for (let j = 0; index && j < index.count; j++) if (!seen.has(index.getX(j))) seen.add(index.getX(j)) && order.push(index.getX(j));
        if (!index) for (let i = 0; i < src.geometry.getAttribute('position').count; i++) order.push(i);
        return order;
      };
      const worstOf = (src: SkinnedMesh, m: SkinnedMesh) => {
        const a = new Vector3();
        const b = new Vector3();
        const order = used(src);
        expect(m.geometry.getAttribute('position').count).toBe(order.length);
        let worst = 0;
        for (let k = 0; k < order.length; k += 11) {
          src.getVertexPosition(order[k]!, a).applyMatrix4(src.matrixWorld);
          m.getVertexPosition(k, b).applyMatrix4(m.matrixWorld);
          worst = Math.max(worst, a.distanceTo(b));
        }
        return worst;
      };
      const sources: SkinnedMesh[] = [];
      bridle.object.traverse((o) => o instanceof SkinnedMesh && sources.push(o));
      expect(sources.length).toBeGreaterThan(0);
      for (const src of sources) {
        const m = out.find((x) => x.name === `horse-bridle:${src.name}`);
        expect(m, src.name).toBeTruthy();
        expect(worstOf(src, m!)).toBeLessThan(1e-4);
      }
      const riderBody = skinned(lab.root).sort((a, b) => b.geometry.getAttribute('position').count - a.geometry.getAttribute('position').count)[0]!;
      const copy = out.find((x) => x.name === riderBody.name)!;
      expect(copy).toBeTruthy();
      expect(worstOf(riderBody, copy)).toBeLessThan(1e-4);
      expect(root.children.map((c) => c.name)).toEqual(['Horse', 'Rider']);
    } finally {
      rider.remove(lab.root);
      lab.root.updateMatrixWorld(true);
      bridle.dispose();
      model.dispose();
    }
  });
});
