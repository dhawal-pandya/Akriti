import { describe, expect, it } from 'vitest';
import { BoxGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial } from 'three';
import { strandMaterial } from '../attachments/strandHair';
import { applyFinish, isCompositionRoot, isFinishMaterial, naturalMaterial } from './finishes';

function figure() {
  const root = new Group();
  root.name = 'figure:a';
  const skin = new MeshStandardMaterial({ name: 'skin' });
  const gold = new MeshStandardMaterial({ name: 'gold', metalness: 1, side: DoubleSide });
  const body = new Mesh(new BoxGeometry(), skin);
  const crown = new Mesh(new BoxGeometry(), gold);
  const hairMaterial = strandMaterial('#2b221d');
  const hair = new Mesh(new BoxGeometry(), hairMaterial);
  root.add(body, crown, hair);
  return { root, body, crown, hair, skin, gold, hairMaterial };
}

describe('finishes (a murti look for the whole composition)', () => {
  it('casts everything in bronze, keeping open shapes double-sided, and gives it all back', () => {
    const f = figure();
    expect(applyFinish(f.root, 'bronze')).toBe(true);
    expect(isFinishMaterial(f.body.material as MeshStandardMaterial)).toBe(true);
    expect((f.body.material as MeshStandardMaterial).metalness).toBe(1);
    expect((f.crown.material as MeshStandardMaterial).side).toBe(DoubleSide);
    expect(naturalMaterial(f.body)).toBe(f.skin);
    // Hair keeps its strand shader, in the bronze's colour.
    expect(f.hair.material).toBe(f.hairMaterial);
    expect(f.hairMaterial.uniforms.uColor!.value.getHexString()).not.toBe('2b221d');
    // Nothing more to do on the next frame.
    expect(applyFinish(f.root, 'bronze')).toBe(false);

    expect(applyFinish(f.root, 'natural')).toBe(true);
    expect(f.body.material).toBe(f.skin);
    expect(f.crown.material).toBe(f.gold);
    expect(f.hairMaterial.uniforms.uColor!.value.getHexString()).toBe('2b221d');
    expect(applyFinish(f.root, 'natural')).toBe(false);
  });

  it('switches bronze to stone without losing the natural materials', () => {
    const f = figure();
    applyFinish(f.root, 'bronze');
    applyFinish(f.root, 'stone');
    expect((f.body.material as MeshStandardMaterial).name).toBe('akriti-finish-stone');
    applyFinish(f.root, 'natural');
    expect(f.body.material).toBe(f.skin);
    expect(f.hairMaterial.uniforms.uColor!.value.getHexString()).toBe('2b221d');
  });

  it('picks up meshes added while a finish shows, and a natural material changed underneath', () => {
    const f = figure();
    applyFinish(f.root, 'bronze');
    const sword = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ name: 'steel' }));
    f.root.add(sword);
    const tinted = new MeshStandardMaterial({ name: 'skin-tinted' });
    f.body.material = tinted; // the figure re-applies its skin (a colour change)
    expect(applyFinish(f.root, 'bronze')).toBe(true);
    expect(isFinishMaterial(sword.material as MeshStandardMaterial)).toBe(true);
    applyFinish(f.root, 'natural');
    expect(f.body.material).toBe(tinted);
    expect((sword.material as MeshStandardMaterial).name).toBe('steel');
  });

  it('covers figures and scene items only', () => {
    const named = (name: string) => Object.assign(new Group(), { name });
    expect(isCompositionRoot(named('figure:x'))).toBe(true);
    expect(isCompositionRoot(named('scene-objects'))).toBe(true);
    expect(isCompositionRoot(named('akriti-floor'))).toBe(false);
  });
});
