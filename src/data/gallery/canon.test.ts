// @vitest-environment node
/**
 * Roadmap 2, Phase 9.5: the gallery pieces keep the corrections of the canon
 * pass. Each check names the text or the image it follows; the reference
 * boards are in docs/references/ (nataraja.md, durga.md).
 */
import { describe, expect, it } from 'vitest';
import { loadLab } from '../../test/rigLab';
import { ACTION_SPECS } from '../presets/actionPoses';
import { ACTION_POSE_DATA } from '../presets/actionPoses.data';
import { shapeOnSide } from '../presets/handShapes';
import { hastaShape } from '../mudras/hastas';
import { BODY_MODELS } from '../models/bodyModels';
import { SCENE_TEMPLATE_MAP, type SceneTemplate } from '../scenes/sceneTemplates';

const scene = (id: string): SceneTemplate => SCENE_TEMPLATE_MAP.get(id)!;
const posed = async (pose: string, body: string) => {
  const lab = await loadLab(body);
  const d = ACTION_POSE_DATA[pose]![body]!;
  lab.set(d.joints, d.hips);
  return lab;
};
const CM = 0.01;

describe('Nataraja (Amsumadbhedagama, as given by Gopinatha Rao, vol. 2, pp. 224–227; Cleveland 1930.331)', () => {
  it('both pieces: the damaru behind on the right, the flame behind on the left, the crescent moon, the jata, a smiling face', () => {
    for (const id of ['single.nataraja', 'deity.nataraja-group']) {
      const f = scene(id).figures[0]!;
      expect(f.pose, id).toBe('deity.nataraja');
      expect(f.arms?.map((a) => `${a.side}:${a.item}`), id).toEqual(['R:damaru', 'L:agni']);
      expect(f.worn, id).toContain('crescent-moon');
      expect(f.hair, id).toBe('hair-jata');
      expect(f.face?.expression, id).toBe('serene');
    }
    // Cast in bronze, as the Chola Natarajas are.
    expect(scene('single.nataraja').finish).toBe('bronze');
  });

  for (const { id: body } of BODY_MODELS) {
    it(`${body}: abhaya to the front, the middle fingertip at the throat line; gaja hasta across the body, hanging`, async () => {
      const lab = await posed('deity.nataraja', body);
      const abhaya = lab.palm('R');
      expect(abhaya.normal.z, 'abhaya palm to the front').toBeGreaterThan(0.9);
      expect(abhaya.fingers.y, 'abhaya fingers up').toBeGreaterThan(0.85);
      // "the top of the middle finger ... just touching the hikka-sutra" (the line of the throat).
      expect(Math.abs(lab.pos('middle3.R').y - lab.pos('neck').y), 'abhaya at the throat line').toBeLessThan(4 * CM);
      // In front of the body, not against it.
      expect(lab.pos('hand.R').z - lab.pos('upperArm.R').z, 'abhaya held forward').toBeGreaterThan(0.25);
      const gaja = lab.palm('L');
      expect(gaja.fingers.y, 'gaja hasta hanging').toBeLessThan(-0.7);
      expect(lab.pos('hand.L').x, 'gaja hasta swung across').toBeLessThan(lab.pos('spine3').x);
      expect(lab.pos('hand.L').z - lab.pos('upperArm.L').z, 'gaja hasta in front of the body').toBeGreaterThan(0.2);
    });

    it(`${body}: the left leg lifted and kept across the right, the foot no higher than the standing knee (Bhujanga-trasa)`, async () => {
      const lab = await posed('deity.nataraja', body);
      const hips = lab.pos('thigh.L').add(lab.pos('thigh.R')).multiplyScalar(0.5);
      expect(lab.pos('shin.L').x, 'raised knee across the body').toBeLessThan(hips.x);
      expect(lab.pos('foot.L').x, 'raised foot past the standing leg').toBeLessThan(lab.pos('foot.R').x);
      // Higher than the standing knee is Bhujanga-lalita, another dance.
      expect(lab.pos('foot.L').y, 'raised foot').toBeLessThan(lab.pos('shin.R').y + 1.5 * CM);
      expect(lab.pos('foot.L').y, 'raised foot').toBeGreaterThan(lab.pos('shin.R').y - 10 * CM);
    });
  }
});

describe('Apasmara (Amsumadbhedagama, as given by Gopinatha Rao, vol. 2, p. 225; Cleveland 1930.331)', () => {
  it('both pieces: a dwarf face down under the standing right foot, his head on Nataraja’s right; Nataraja stands on him', async () => {
    for (const id of ['single.nataraja', 'deity.nataraja-group']) {
      const t = scene(id);
      const shiva = t.figures.findIndex((f) => f.name === 'Nataraja');
      const dwarf = t.figures.findIndex((f) => f.name === 'Apasmara');
      const a = t.figures[dwarf]!;
      expect(a.type, id).toBe('dwarf');
      expect(a.pose, id).toBe('deity.apasmara');
      // “… the Apasmārapurusha … lying with his head turned to the right of Natarāja”: the figures face +Z,
      // so Nataraja’s right is −X; turned −90, the dwarf’s head (his figure’s front, +Z) points that way.
      expect(a.turn, id).toBe(-90);
      // The standing foot on his back, and Nataraja raised off the floor by it (the link settles the foot).
      expect(t.links, id).toContainEqual({ from: shiva, reach: { kind: 'sole', side: 'R' }, to: dwarf, goal: { kind: 'skin', joint: 'spine2', dir: [0, 0, -1] } });
      expect(t.figures[shiva]!.at![1], id).toBeGreaterThan(0.1);
    }
    // Face down, propped on the forearms, the head raised: measured on the dwarf's build.
    const { buildShapedLab } = await import('../../test/rigLab');
    const { BODY_TYPE_MAP, bodyTypeValues } = await import('../bodies/bodyTypes');
    const lab = (await buildShapedLab('ubc-male')).reshape(bodyTypeValues(BODY_TYPE_MAP.get('dwarf')!, 'masculine'));
    const d = ACTION_POSE_DATA['deity.apasmara']!['ubc-male']!;
    lab.set(d.joints, d.hips);
    // Lying along his front (+Z): head forward, feet behind, the chest low and facing the floor.
    expect(lab.pos('head').z - lab.pos('foot.L').z, 'lying at full length').toBeGreaterThan(0.8);
    expect(lab.pos('spine2').y, 'the body low on the floor').toBeLessThan(0.25);
    expect(lab.pos('head').y - lab.pos('spine2').y, 'the head raised').toBeGreaterThan(0.04);
    expect(Math.abs(lab.lowest()), 'on the floor').toBeLessThan(0.005);
  });
});

describe('Shivakami (Sritatva-nidhi, as given by Gopinatha Rao, vol. 2, p. 121)', () => {
  it('stands on Nataraja’s left, in her own pose, the right hand in Katakamukha', () => {
    const t = scene('deity.nataraja-group');
    const shiva = t.figures.find((f) => f.name === 'Nataraja')!;
    const uma = t.figures.find((f) => f.name === 'Shivakami')!;
    expect(uma.at![0]).toBeGreaterThan(shiva.at?.[0] ?? 0); // the figures face +Z: their left is +X
    expect(uma.pose).toBe('deity.shivakami');
    expect(ACTION_SPECS.find((s) => s.id === 'deity.shivakami')!.hastas?.R).toBe('katakamukha');
    for (const { id: body } of BODY_MODELS) {
      const joints = ACTION_POSE_DATA['deity.shivakami']![body]!.joints;
      for (const [k, v] of Object.entries(shapeOnSide(hastaShape('katakamukha', body)!, 'R'))) expect(joints[k], `${body} ${k}`).toEqual(v);
    }
  });

  for (const { id: body } of BODY_MODELS) {
    it(`${body}: three bends, the right leg planted, the left a little bent`, async () => {
      const lab = await posed('deity.shivakami', body);
      // The planted side's hip rides higher; the hips sit over the planted foot.
      expect(lab.pos('thigh.R').y).toBeGreaterThan(lab.pos('thigh.L').y);
      const hips = lab.pos('thigh.L').add(lab.pos('thigh.R')).multiplyScalar(0.5);
      expect(Math.abs(hips.x - lab.pos('foot.R').x)).toBeLessThan(Math.abs(hips.x - lab.pos('foot.L').x));
      // The flower hand before the breast, fingers up; the other hanging.
      expect(lab.palm('R').fingers.y).toBeGreaterThan(0.8);
      expect(lab.pos('hand.R').z - lab.pos('upperArm.R').z).toBeGreaterThan(0.08);
      expect(lab.pos('hand.L').y).toBeLessThan(lab.pos('spine1').y);
    });
  }
});

describe('Durga Mahishasuramardini (Devi Mahatmya, tr. Pargiter, canto 82; the Mamallapuram relief)', () => {
  // The gods' gifts: trident, discus, conch, spear, bow and quiver of arrows, thunderbolt, bell, rod,
  // noose, sword and shield, axe, lotus.
  const GIFTS = new Set(['trishul', 'chakra', 'shankha', 'spear', 'bow', 'arrow', 'vajra', 'pasha', 'sword', 'shield', 'parashu', 'lotus']);

  it('eight arms, as at Mamallapuram; every weapon one of the gods’ gifts; the trident in the main right hand', () => {
    const t = scene('deity.durga-mahishasura');
    const durga = t.figures[0]!;
    expect(2 + (durga.arms?.length ?? 0)).toBe(8);
    const spec = ACTION_SPECS.find((s) => s.id === durga.pose)!;
    expect(spec.holds).toContainEqual({ side: 'R', assetId: 'trishul' });
    for (const item of [...spec.holds.map((h) => h.assetId), ...(durga.arms ?? []).map((a) => a.item)]) expect(GIFTS, item).toContain(item);
  });

  it('Mahisha fights with a sword and a shield (Shilparatna, as given by Gopinatha Rao, vol. 1, p. 345)', () => {
    const mahisha = scene('deity.durga-mahishasura').figures[1]!;
    const items = ACTION_SPECS.find((s) => s.id === mahisha.pose)!.holds.map((h) => h.assetId);
    expect(items.sort()).toEqual(['shield', 'sword']);
  });
});
