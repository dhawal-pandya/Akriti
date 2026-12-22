// @vitest-environment node
/**
 * Contacts on the real meshes (Phase 5.3): what presets and mudras declare
 * must touch does touch, on every bundled body, and keeps touching when a
 * pose made for one body is solved on another, or on a body with different
 * proportions.
 */
import { describe, expect, it } from 'vitest';
import { BODY_MODELS } from '../../data/models/bodyModels';
import { MUDRA_MAP, mudraVariant } from '../../data/mudras/mudras';
import { shapeOnSide } from '../../data/presets/handShapes';
import { POSE_PRESET_MAP, POSE_PRESETS, presetPoseData } from '../../data/presets/poses';
import { BODY_TYPES, bodyTypeValues, genderOf } from '../../data/bodies/bodyTypes';
import { buildLab, buildShapedLab, loadLab, type Lab } from '../../test/rigLab';
import type { ShapeValues } from '../../types/bodyShape';
import type { Contact } from '../../types/contact';
import type { Pose } from '../../types/pose';
import { CONTACT_TOLERANCE, contactError, detectContacts, solveContacts } from './contacts';

const BODIES = BODY_MODELS.map((m) => m.id);
const WITH_CONTACTS = POSE_PRESETS.filter((p) => p.contacts?.length);
const describeContact = (c: Contact) => JSON.stringify(c);

function expectHold(lab: Lab, contacts: Contact[], label: string) {
  for (const c of contacts) expect.soft(contactError(lab, c), `${label} ${describeContact(c)}`).toBeLessThanOrEqual(CONTACT_TOLERANCE[c.kind]);
}

/** Solves a preset's values from `from` on `lab`, grounded as the app does. */
function solvePreset(lab: Lab, id: string, from: string) {
  const p = POSE_PRESET_MAP.get(id)!;
  const data = presetPoseData(p, from);
  const r = solveContacts(lab, data.joints, data.hips, p.contacts!, { limits: true });
  lab.set(r.joints, p.ground ? 'ground' : data.hips);
  return r;
}

describe('preset contacts', () => {
  it('declared on the presets whose descriptions depend on them', () => {
    expect(WITH_CONTACTS.length).toBeGreaterThanOrEqual(20);
    expect(POSE_PRESET_MAP.get('yoga.prayer')!.contacts).toContainEqual({ kind: 'palms' });
    expect(POSE_PRESET_MAP.get('yoga.tree')!.contacts).toContainEqual({ kind: 'sole-on', side: 'L', on: ['thigh.R'] });
  });

  it.each(BODIES)('hold on %s with its own values', async (body) => {
    const lab = await loadLab(body);
    for (const p of WITH_CONTACTS) {
      solvePreset(lab, p.id, body);
      expectHold(lab, p.contacts!, `${p.id} on ${body}`);
    }
  });

  it.each([
    ['ubc-male', 'ubc-female'],
    ['ubc-female', 'ubc-male'],
  ])('a pose made for %s is re-established on %s', async (from, to) => {
    const lab = await loadLab(to);
    for (const p of WITH_CONTACTS) {
      solvePreset(lab, p.id, from);
      expectHold(lab, p.contacts!, `${p.id} (${from} values) on ${to}`);
    }
  }, 120_000);

  it('re-established on a body with longer arms, a bigger head and bigger hands', async () => {
    const lab = await buildLab('ubc-male', (binding) => {
      for (const s of ['L', 'R']) {
        binding.bones.get(`forearm.${s}`)!.position.multiplyScalar(1.12); // longer upper arm
        binding.bones.get(`hand.${s}`)!.position.multiplyScalar(1.12); // longer forearm
        binding.bones.get(`hand.${s}`)!.scale.setScalar(1.15);
        binding.bones.get(`shin.${s}`)!.position.multiplyScalar(0.92); // shorter thigh
      }
      binding.bones.get('head')!.scale.setScalar(1.2);
    });
    for (const id of ['yoga.prayer', 'yoga.tree', 'everyday.sitting', 'everyday.kneeling', 'athletic.lunge']) {
      solvePreset(lab, id, 'ubc-male');
      expectHold(lab, POSE_PRESET_MAP.get(id)!.contacts!, `${id} on the re-proportioned body`);
    }
  }, 120_000);

  it('leaves values alone where the contacts already hold, and is deterministic', async () => {
    const lab = await loadLab('ubc-male');
    const prayer = POSE_PRESET_MAP.get('yoga.prayer')!;
    const own = solveContacts(lab, presetPoseData(prayer, 'ubc-male').joints, [0, 0, 0], prayer.contacts!, { limits: true });
    expect(own.changed).toBe(false);
    const female = await loadLab('ubc-female');
    const a = solveContacts(female, presetPoseData(prayer, 'ubc-male').joints, [0, 0, 0], prayer.contacts!, { limits: true });
    const b = solveContacts(female, presetPoseData(prayer, 'ubc-male').joints, [0, 0, 0], prayer.contacts!, { limits: true });
    expect(a.changed).toBe(true);
    expect(a.joints).toEqual(b.joints);
  });
});

describe('mudra contacts', () => {
  const withMudra = (id: string, side: 'L' | 'R', from: string): Pose => {
    const v = mudraVariant(MUDRA_MAP.get(id)!, from);
    return { ...shapeOnSide(v.shape, side), ...(v.arm ? shapeOnSide({ upperArm: v.arm.upperArm, forearm: v.arm.forearm, hand: v.arm.hand }, side) : {}) };
  };

  it.each(BODIES)('fingertips meet on %s, also with the other body’s values', async (body) => {
    const lab = await loadLab(body);
    for (const from of BODIES)
      for (const id of ['chin', 'jnana', 'vitarka'])
        for (const side of ['L', 'R'] as const) {
          const contacts: Contact[] = MUDRA_MAP.get(id)!.contacts!.map((c) => ({ ...(c as { kind: 'tips'; a: 'thumb'; b: 'index' }), side }));
          const r = solveContacts(lab, withMudra(id, side, from), [0, 0, 0], contacts, { limits: true });
          lab.set(r.joints, [0, 0, 0]);
          expectHold(lab, contacts, `${id} ${side} (${from} values) on ${body}`);
        }
  }, 120_000);
});

describe('detecting contacts (carried over when switching body)', () => {
  it('finds what defines a pose', async () => {
    const lab = await loadLab('ubc-male');
    const detect = (id: string) => {
      const d = presetPoseData(POSE_PRESET_MAP.get(id)!, 'ubc-male');
      lab.set(d.joints, 'ground');
      return detectContacts(lab);
    };
    expect(detect('yoga.prayer')).toEqual(expect.arrayContaining([{ kind: 'palms' }, { kind: 'foot-flat', side: 'L' }, { kind: 'foot-flat', side: 'R' }]));
    expect(detect('everyday.kneeling')).toEqual(expect.arrayContaining([{ kind: 'knee-down', side: 'L' }, { kind: 'knee-down', side: 'R' }]));
    expect(detect('everyday.sitting')).toEqual(expect.arrayContaining([{ kind: 'palm-on', side: 'L', on: ['thigh.L'] }]));
    expect(detect('athletic.running').filter((c) => c.kind === 'palms' || c.kind === 'palm-on')).toEqual([]);
  });
});

describe('contacts on sculpted bodies (Phase 5.5)', () => {
  const SHAPES: [string, ShapeValues][] = [
    ['short arms', { armLength: 0.85 }],
    ['long arms, big hands', { armLength: 1.35, handSize: 1.4 }],
    ['short legs', { legLength: 0.85 }],
    ['long legs, big feet', { legLength: 1.2, footSize: 1.3 }],
    ['big head, long neck', { headSize: 1.3, neckLength: 1.4 }],
    ['heavy', { weight: 1, belly: 1, waist: 1 }],
    ['muscular, broad', { muscleArms: 1, muscleTorso: 1, muscleLegs: 1, shoulderWidth: 1.25, hipWidth: 1.25 }],
    ['thin, small', { weight: -0.6, height: 0.85, shoulderWidth: 0.85 }],
  ];
  const shapesFor = (body: string): [string, ShapeValues][] => [
    ...SHAPES,
    ...BODY_TYPES.filter((t) => t.id !== 'superhero').map((t) => [`type ${t.id}`, bodyTypeValues(t, genderOf(body))] as [string, ShapeValues]),
  ];
  const PRESETS = ['yoga.prayer', 'yoga.tree', 'everyday.sitting', 'everyday.kneeling'];

  it.each(BODIES)('presets and the chin mudra are re-established on sculpted %s bodies', async (body) => {
    const { reshape } = await buildShapedLab(body);
    for (const [label, values] of shapesFor(body)) {
      const lab = reshape(values);
      for (const id of PRESETS) {
        solvePreset(lab, id, body);
        expectHold(lab, POSE_PRESET_MAP.get(id)!.contacts!, `${id} on ${body} (${label})`);
      }
      const v = mudraVariant(MUDRA_MAP.get('chin')!, body);
      const contacts: Contact[] = MUDRA_MAP.get('chin')!.contacts!.map((c) => ({ ...(c as { kind: 'tips'; a: 'thumb'; b: 'index' }), side: 'R' }));
      const r = solveContacts(lab, { ...shapeOnSide(v.shape, 'R') }, [0, 0, 0], contacts, { limits: true });
      lab.set(r.joints, [0, 0, 0]);
      expectHold(lab, contacts, `chin R on ${body} (${label})`);
    }
    reshape({});
  }, 300_000);
});
