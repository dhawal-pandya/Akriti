/**
 * The dance hastas (Phase 6.2): all 28 asamyuta hastas of the Abhinaya
 * Darpana are in the library, described and sourced, and where fingertips
 * meet (Mayura, Hamsasya, Mukula…) they do on each body once applied the
 * way the app applies them (contacts re-established on the actual hand).
 */
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { solveContacts } from '../../engine/posing/contacts';
import { loadLab } from '../../test/rigLab';
import type { Contact } from '../../types/contact';
import type { Pose } from '../../types/pose';
import { BODY_MODELS } from '../models/bodyModels';
import { shapeOnSide } from '../presets/handShapes';
import { MUDRA_MAP, MUDRAS, mudraVariant } from './mudras';

const HASTAS = MUDRAS.filter((m) => m.group === 'hasta');
const CM = 0.01;

describe('hasta library', () => {
  it('has the 28 single-hand hastas, each described, sourced and with its uses', () => {
    expect(HASTAS).toHaveLength(28);
    for (const id of ['pataka', 'tripataka', 'mayura', 'suchi', 'hamsasya', 'alapadma', 'mukula', 'trishula']) expect(MUDRA_MAP.get(id)?.group, id).toBe('hasta');
    for (const h of HASTAS) {
      expect(h.description, h.id).toMatch(/Abhinaya Darpana/);
      expect(h.sources.length, h.id).toBeGreaterThan(0);
      expect(h.arm, h.id).toBeDefined();
    }
    expect(MUDRA_MAP.get('point')?.group).toBe('basic');
  });

  it('hastas built from another share its fingers (as the text defines them)', () => {
    const pataka = MUDRA_MAP.get('pataka')!.shape;
    const tripataka = MUDRA_MAP.get('tripataka')!.shape;
    for (const f of ['index', 'middle', 'pinky']) expect(tripataka[`${f}1`]).toEqual(pataka[`${f}1`]);
    expect(tripataka.ring1!.z).toBeGreaterThan(60);
    expect(MUDRA_MAP.get('ardhachandra')!.shape.index1).toEqual(pataka.index1);
  });
});

describe.each(BODY_MODELS.map((m) => m.id))('hasta fingertips on %s', (body) => {
  it.each(HASTAS.filter((h) => h.contacts?.length).map((h) => h.id))('%s: the fingertips meet', async (id) => {
    const lab = await loadLab(body);
    const m = MUDRA_MAP.get(id)!;
    const v = mudraVariant(m, body);
    const joints: Pose = { ...shapeOnSide(v.shape, 'R'), ...shapeOnSide({ upperArm: v.arm!.upperArm, forearm: v.arm!.forearm, hand: v.arm!.hand }, 'R') };
    const contacts: Contact[] = m.contacts!.flatMap((c) => (c.kind === 'tips' ? [{ kind: 'tips', side: 'R', a: c.a, b: c.b } as Contact] : []));
    const solved = solveContacts(lab, joints, [0, 0, 0], contacts, { limits: true }).joints;
    lab.set(solved, [0, 0, 0]);
    for (const c of contacts) {
      if (c.kind !== 'tips') continue;
      // One finger meets the thumb tip; two meet it side by side, a fingertip's width away.
      const tol = contacts.length === 1 ? 1.2 * CM : 1.5 * CM;
      expect.soft(lab.tip(c.a, 'R').distanceTo(lab.tip(c.b, 'R')), `${id} ${c.b}`).toBeLessThan(tol);
    }
    lab.set({}, [0, 0, 0]);
  });

  it('mukula: all five tips gather into a bud', async () => {
    const lab = await loadLab(body);
    const v = mudraVariant(MUDRA_MAP.get('mukula')!, body);
    lab.set(shapeOnSide(v.shape, 'R'), [0, 0, 0]);
    const tips = (['thumb', 'index', 'middle', 'ring', 'pinky'] as const).map((d) => lab.tip(d, 'R'));
    const centre = tips.reduce((s, p) => s.add(p), new Vector3()).divideScalar(tips.length);
    for (const p of tips) expect(p.distanceTo(centre)).toBeLessThan(3 * CM);
    for (const [k, r] of Object.entries(v.shape)) if (!k.startsWith('thumb')) expect(r.z, k).toBeGreaterThanOrEqual(0);
    lab.set({}, [0, 0, 0]);
  });
});
