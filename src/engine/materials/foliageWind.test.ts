import { afterEach, describe, expect, it } from 'vitest';
import { Box3, BufferGeometry, Float32BufferAttribute, Group, InstancedMesh, Mesh, MeshStandardMaterial, ShaderLib, Vector3, type WebGLProgramParametersWithUniforms, type WebGLRenderer } from 'three';
import { SET_MAP } from '../../data/sets/sets';
import { TREE_MAP } from '../../data/sets/trees';
import { bakeScene } from '../../export/modelExport';
import { SCENERY_BUILDERS } from '../attachments/sceneryBuilders';
import { BATTLE_BUILDERS } from '../attachments/battleBuilders';
import { SET_GROUP } from '../rendering/capture';
import { groundHeight } from '../sets/ground';
import { groveMeshes, grovePlan } from '../sets/grove';
import { bakeSet } from '../sets/setExport';
import { treeParts } from '../sets/trees';
import { SCENE_WIND, setSceneWind, SWAY_ATTRIBUTE, swayFromHeight, windShift, windSway } from './foliageWind';

/** Phase 15.5: the wind in the leaves, a frozen moment like the hair's and the cloth's. */

afterEach(() => void setSceneWind(null));

const meshes = (root: Group) => {
  const out: Mesh[] = [];
  root.traverse((o) => o instanceof Mesh && out.push(o));
  return out;
};

describe('how far each part of a tree may move', () => {
  it('grows with the square of the height above its foot, nothing below it; a leaf flutters, less near the ground', () => {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute([0, -1, 0, 0, 0, 0, 0, 5, 0, 0, 10, 0, 0, 12, 0], 3));
    swayFromHeight(g, { foot: 0, top: 10, lean: 0.4, flutter: 0.1 });
    const s = g.getAttribute(SWAY_ATTRIBUTE);
    expect([0, 1, 2, 3, 4].map((i) => s.getX(i))).toEqual([0, 0, 0.1, 0.4, 0.4].map((v) => expect.closeTo(v, 6)));
    expect(s.getY(1)).toBeCloseTo(0.035, 6);
    expect(s.getY(3)).toBeCloseTo(0.1, 6);
  });

  it('is given to every tree, the bushes and the uprooted tree’s crown, still at the foot, most at the top', () => {
    for (const sp of TREE_MAP.values()) {
      const parts = treeParts(sp, 1, 'light');
      const leaves = parts.leaves.getAttribute(SWAY_ATTRIBUTE);
      expect(leaves, sp.id).toBeTruthy();
      const wood = parts.wood.getAttribute(SWAY_ATTRIBUTE);
      const pos = parts.wood.getAttribute('position');
      let low = 0;
      let high = 0;
      for (let i = 0; i < pos.count; i++) {
        if (pos.getY(i) < 0.5) low = Math.max(low, wood.getX(i));
        high = Math.max(high, wood.getX(i));
      }
      expect(low, sp.id).toBeLessThan(0.002);
      expect(high, sp.id).toBeGreaterThan(parts.height * 0.02);
    }
    const bush = meshes(SCENERY_BUILDERS.bush!() as Group);
    expect(bush.filter((m) => m.geometry.getAttribute(SWAY_ATTRIBUTE)).length).toBe(2);
    const tree = meshes(BATTLE_BUILDERS['uprooted-tree']!() as Group);
    const swaying = tree.filter((m) => m.geometry.getAttribute(SWAY_ATTRIBUTE)).map((m) => (m.material as MeshStandardMaterial).name);
    expect(swaying).toContain('foliage');
    // The trunk, in the hands, stays put.
    expect(tree.find((m) => (m.material as MeshStandardMaterial).name === 'bark')!.geometry.getAttribute(SWAY_ATTRIBUTE)).toBeUndefined();
  });
});

describe('the wind’s push', () => {
  it('leans downwind, as far as the wind is strong; nothing in still air', () => {
    const out = new Vector3();
    const at = new Vector3(0.3, 4, -0.2);
    expect(windShift(at, 0.5, 0.1, new Vector3(), out).length()).toBe(0);
    setSceneWind({ direction: 90, strength: 1 });
    expect(SCENE_WIND.value.x).toBeCloseTo(1);
    expect(SCENE_WIND.value.z).toBeCloseTo(0);
    // Wood: only the lean, straight downwind.
    windShift(at, 0.5, 0, SCENE_WIND.value, out);
    expect(out.x).toBeCloseTo(0.5);
    expect(out.y).toBeCloseTo(0);
    expect(out.z).toBeCloseTo(0);
    setSceneWind({ direction: 90, strength: 0.5 });
    expect(windShift(at, 0.5, 0, SCENE_WIND.value, out).x).toBeCloseTo(0.25);
    // A leaf: downwind on the whole, ruffled across and lifted a little.
    let along = 0;
    for (let i = 0; i < 200; i++) along += windShift(new Vector3(i * 0.13, i * 0.07, i * 0.11), 0, 0.1, SCENE_WIND.value, out).x;
    expect(along / 200).toBeGreaterThan(0.02);
    expect(setSceneWind({ direction: 90, strength: 0.5 })).toBe(false);
  });

  it('is patched into the material at three’s own places, its geometry without a sway still', () => {
    const m = windSway(new MeshStandardMaterial(), true);
    const shader = { vertexShader: ShaderLib.standard.vertexShader, fragmentShader: ShaderLib.standard.fragmentShader, uniforms: {} } as unknown as WebGLProgramParametersWithUniforms;
    m.onBeforeCompile(shader, {} as WebGLRenderer);
    expect(shader.vertexShader).toContain('attribute vec2 windSway;');
    expect(shader.vertexShader).toContain('transformed += inverse( akritiM ) * akritiShift;');
    expect(shader.fragmentShader).toContain('akritiUnder');
    expect(shader.uniforms.uSceneWind).toBe(SCENE_WIND);
    expect(m.customProgramCacheKey()).toContain('akriti-wind-leaves');
    expect((m as unknown as { defaultAttributeValues: Record<string, number[]> }).defaultAttributeValues[SWAY_ATTRIBUTE]).toEqual([0, 0]);
  });
});

describe('the wind in the 3D model', () => {
  it('leans a bush in the model as it is drawn', () => {
    const leaves = (root: Group) => {
      let foliage: Mesh | undefined;
      root.traverse((o) => o instanceof Mesh && (o.material as MeshStandardMaterial).name === 'foliage' && (foliage = o));
      return foliage!.geometry.getAttribute('position');
    };
    const still = leaves(bakeScene(new Group().add(SCENERY_BUILDERS.bush!()), { viewFrom: new Vector3(0, 1, 3) }).root);
    setSceneWind({ direction: 90, strength: 1 });
    const blown = leaves(bakeScene(new Group().add(SCENERY_BUILDERS.bush!()), { viewFrom: new Vector3(0, 1, 3) }).root);
    const box = new Box3().setFromBufferAttribute(still as Float32BufferAttribute);
    // Its upper leaves blown downwind (+X) on the whole; its lowest hardly moved.
    let upper = 0;
    let n = 0;
    let low = 0;
    for (let i = 0; i < still.count; i++) {
      const dx = blown.getX(i) - still.getX(i);
      if (still.getY(i) > box.max.y * 0.8) {
        upper += dx;
        n++;
      }
      if (still.getY(i) < box.min.y + 0.05) low = Math.max(low, Math.abs(dx));
    }
    expect(upper / n).toBeGreaterThan(0.06);
    expect(low).toBeLessThan(0.03);
  });

  it('leans a set’s forest downwind, whichever way each tree is turned', () => {
    const forest = SET_MAP.get('kishkindha-forest')!;
    const plan = grovePlan(forest, forest.seed, 0, true, []);
    const heightAt = (x: number, z: number) => groundHeight(x, z, forest, forest.seed);
    const bake = () => {
      const drawn = groveMeshes(plan, [0.5, 0.7, 0.5], heightAt, forest.stage);
      const set = new Group();
      set.name = SET_GROUP;
      for (const m of drawn.meshes) set.add(m);
      const wood = bakeSet(new Group().add(set))!.root.children.find((c) => c.name === 'Trees: Sal (wood)') as Mesh;
      const source = drawn.meshes.find((m) => m instanceof InstancedMesh && m.userData.label === 'Trees: Sal (wood)') as InstancedMesh;
      return { pos: wood.geometry.getAttribute('position'), sway: source.geometry.getAttribute(SWAY_ATTRIBUTE), n: source.geometry.getAttribute('position').count, attr: wood.geometry.getAttribute(SWAY_ATTRIBUTE) };
    };
    const still = bake();
    setSceneWind({ direction: 0, strength: 1 });
    const blown = bake();
    expect(blown.attr).toBeUndefined();
    // The sals' wood moved +Z (downwind) only, by its lean: its tops by the most, its feet not at all.
    let most = 0;
    for (let v = 0; v < still.n; v++) most = Math.max(most, still.sway.getX(v));
    let farthest = 0;
    let least = Infinity;
    for (let i = 0; i < still.pos.count; i++) {
      const dz = blown.pos.getZ(i) - still.pos.getZ(i);
      expect(Math.abs(blown.pos.getX(i) - still.pos.getX(i))).toBeLessThan(1e-4);
      farthest = Math.max(farthest, dz);
      least = Math.min(least, dz);
    }
    expect(farthest).toBeCloseTo(most, 3);
    expect(least).toBeGreaterThan(-1e-4);
    expect(least).toBeLessThan(1e-3);
  });
});
