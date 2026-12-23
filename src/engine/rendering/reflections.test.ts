import { describe, expect, it } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, Texture, type Mesh as MeshT } from 'three';
import { LIGHTING_PRESETS, lightingPreset } from '../../data/defaults/lighting';
import { ASSET_MATERIALS } from '../attachments/assetKit';
import { materialsUnder, reflectionScene, reflectOn, reflects } from './reflections';

describe('reflections for metals (Phase 9)', () => {
  it('surrounds each light preset with its sky and ground and a softbox where each light is', () => {
    for (const p of LIGHTING_PRESETS) {
      const scene = reflectionScene(p);
      const boxes = scene.children.filter((o) => o.name === 'softbox') as MeshT[];
      const lights = (p.key.intensity > 0 ? 1 : 0) + (p.fill ? 1 : 0) + (p.rim ? 1 : 0);
      expect(boxes.length, p.id).toBe(lights + 3); // and three strips overhead
      expect(scene.children.some((o) => o.name === 'dome')).toBe(true);
    }
    // The key's softbox lies in the key light's direction.
    const studio = lightingPreset('studio');
    const key = reflectionScene(studio).children.find((o) => o.name === 'softbox')!;
    const [x, y, z] = studio.key.position;
    const n = Math.hypot(x, y, z);
    expect(key.position.clone().normalize().dot({ x: x / n, y: y / n, z: z / n } as never)).toBeGreaterThan(0.99);
  });

  it('is given to metals and polished stones only', () => {
    expect(reflects(ASSET_MATERIALS.gold)).toBe(true);
    expect(reflects(ASSET_MATERIALS.steel)).toBe(true);
    expect(reflects(ASSET_MATERIALS.ruby)).toBe(true);
    expect(reflects(ASSET_MATERIALS.hair)).toBe(false);
    expect(reflects(ASSET_MATERIALS.wood)).toBe(false);
    const map = new Texture();
    const skin = new MeshStandardMaterial({ metalness: 0 });
    const gem = new MeshPhysicalMaterial({ clearcoat: 1 });
    const gold = new MeshStandardMaterial({ metalness: 1 });
    reflectOn([skin, gem, gold], map, 1.3);
    expect(skin.envMap).toBeNull();
    expect(gem.envMap).toBe(map);
    expect(gold.envMap).toBe(map);
    expect(gold.envMapIntensity).toBe(1.3);
    reflectOn([skin, gem, gold], null);
    expect(gold.envMap).toBeNull();
  });

  it('finds every material of a loaded model once', () => {
    const shared = new MeshStandardMaterial();
    const root = new Group();
    root.add(new Mesh(new BoxGeometry(), shared), new Mesh(new BoxGeometry(), shared), new Mesh(new BoxGeometry(), new MeshStandardMaterial()));
    expect(materialsUnder(root)).toHaveLength(2);
  });
});
