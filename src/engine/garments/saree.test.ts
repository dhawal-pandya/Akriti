// @vitest-environment node
/**
 * The saree's pieces (Roadmap 2, Phase 13.8) on the feminine body, at rest:
 * the blouse cut with a neckline, a back and sleeves, and the pallu, which
 * covers the front, goes over the left shoulder and stops there, its fall
 * hanging from the back of the shoulder as a fan of pleats.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { Matrix4, Vector3 } from 'three';
import { loadLab, type Lab } from '../../test/rigLab';
import { GARMENT_MAP, type PleatsSpec } from '../../data/garments/garments';
import { buildFitted, cutLines, landmarks, type FittedBuild, type GarmentBody, type Landmarks } from './fitted';
import { surfaceOf } from './garmentSurface';
import { pleatSheet } from './figureGarments';

const CHOLI = GARMENT_MAP.get('choli')!;
const PALLU = GARMENT_MAP.get('saree-pallu')!;

function measure(lab: Lab): GarmentBody {
  lab.set({}, [0, 0, 0]);
  lab.root.updateMatrixWorld(true);
  const toRoot = new Matrix4().copy(lab.root.matrixWorld).invert().multiply(lab.body.matrixWorld);
  const joints: GarmentBody['joints'] = {};
  for (const [id, m] of lab.binding.restInRoot) joints[id] = new Vector3().setFromMatrixPosition(m).toArray() as [number, number, number];
  const bones: GarmentBody['bones'] = {};
  for (const [id, bone] of lab.binding.bones) bones[id] = lab.body.skeleton.bones.indexOf(bone);
  return { surface: surfaceOf(lab.body.geometry, toRoot), joints, bones, unitsPerMetre: 1 };
}

/** The garment's vertices as cut (rest places, root space). */
const restOf = (b: FittedBuild) => Array.from({ length: b.surface.n }, (_, i) => new Vector3().fromArray(b.surface.rest, i * 3));

let body: GarmentBody;
let marks: Landmarks;
let blouse: FittedBuild;
let pallu: FittedBuild;

beforeAll(async () => {
  body = measure(await loadLab('ubc-female'));
  marks = landmarks(body.joints);
  blouse = buildFitted(body, CHOLI.fitted);
  pallu = buildFitted(body, PALLU.fitted);
}, 120_000);

describe('the blouse', () => {
  it('is cut below its neckline: as deep as it says at the front and the back, round the neck between', () => {
    const neck = marks('neck');
    const nl = CHOLI.fitted.neckline!;
    const ps = restOf(blouse);
    const spine = marks('spine3')[2];
    const middle = (front: boolean) => Math.max(...ps.filter((p) => Math.abs(p.x) < 0.012 && (front ? p.z > spine + 0.06 : p.z < spine - 0.04)).map((p) => p.y));
    expect(middle(true)).toBeCloseTo(neck[1] - nl.front, 1);
    expect(Math.abs(middle(true) - (neck[1] - nl.front))).toBeLessThan(0.008);
    expect(Math.abs(middle(false) - (neck[1] - nl.back))).toBeLessThan(0.008);
    // The neckline is the top edge: its border and roll go along it (measured up and down away from
    // the straps, where the line turns to run over the shoulder).
    const lines = cutLines(CHOLI.fitted, marks);
    for (const v of blouse.topLoop.filter((v) => Math.abs(blouse.surface.rest[v * 3]!) < nl.width * 0.75)) expect(Math.abs(lines.neck!(blouse.surface.rest[v * 3]!, blouse.surface.rest[v * 3 + 1]!, blouse.surface.rest[v * 3 + 2]!))).toBeLessThan(0.01);
    // Nothing of the neck itself.
    expect(Math.max(...ps.map((p) => p.y))).toBeLessThan(neck[1]);
  });

  it('has sleeves down the upper arms as long as it says, ending at hems', () => {
    const ps = restOf(blouse);
    for (const side of ['L', 'R'] as const) {
      const a = marks(`upperArm.${side}`);
      const reach = Math.max(...ps.map((p) => (side === 'L' ? p.x - a[0] : a[0] - p.x)));
      expect(Math.abs(reach - CHOLI.fitted.sleeves!)).toBeLessThan(0.008);
    }
    // The hem below the bust and the two sleeves' ends.
    expect(blouse.hemLoops.length).toBe(3);
  });

  it('spans the cleavage, the arms left out of the wrap', () => {
    const plain = buildFitted(body, { ...CHOLI.fitted, wrapped: false });
    const front = (b: FittedBuild, y: number) => Math.max(...restOf(b).map((p, i) => ({ p, i })).filter(({ p }) => Math.abs(p.x) < 0.006 && Math.abs(p.y - y) < 0.006).map(({ i }) => b.surface.pos[i * 3 + 2]!));
    const ps = restOf(blouse);
    const bust = ps.reduce((best, _p, i) => (blouse.surface.pos[i * 3 + 2]! > blouse.surface.pos[best * 3 + 2]! ? i : best), 0);
    const y = blouse.surface.rest[bust * 3 + 1]!;
    expect(front(blouse, y) - front(plain, y)).toBeGreaterThan(0.01);
    // A sleeve stays on its arm (wrapped in with the torso it would stand centimetres off it).
    const sleeves = ps.flatMap((p, i) => (Math.abs(p.x) > marks('upperArm.L')[0] + 0.05 && blouse.fromHem[i]! > 0.01 ? [i] : []));
    expect(sleeves.length).toBeGreaterThan(20);
    expect(Math.max(...sleeves.map((i) => blouse.offset[i]!))).toBeLessThan(0.01);
  });
});

describe('the pallu', () => {
  it('covers the front and goes just over the left shoulder: nothing of it down the back', () => {
    const from = marks('upperArm.L')[1] + PALLU.fitted.band!.from.offset![1];
    const middle = marks('spine3')[2];
    const back = restOf(pallu).filter((p) => p.z < middle - 0.01);
    expect(back.length).toBeGreaterThan(0);
    expect(Math.min(...back.map((p) => p.y))).toBeGreaterThan(from - PALLU.fitted.band!.back! - 0.006);
    // All of what goes behind is on the left shoulder.
    for (const p of back) expect(p.x).toBeGreaterThan(-0.02);
  });

  it('is pleated along its length from the waist, gathered in to the shoulder: narrower there, its folds pressed shallower, its borders narrowing with it', () => {
    const band = PALLU.fitted.band!;
    expect(band.widthTo!).toBeGreaterThan(band.width * 1.5);
    const lines = cutLines(PALLU.fitted, marks).band!;
    const plain = buildFitted(body, { ...PALLU.fitted, band: { ...band, pleats: undefined } });
    const middle = marks('spine3')[2];
    expect(plain.surface.n).toBe(pallu.surface.n);
    // Cross-sections of the band on the front, near the shoulder and near the waist, where the cloth lies.
    const at = (i: number) => new Vector3().fromArray(plain.surface.pos, i * 3);
    const section = (t: number) =>
      Array.from({ length: plain.surface.n }, (_, i) => ({ p: at(i), i }))
        .filter(({ p, i }) => pallu.fromHem[i]! > 0 && p.z > middle + 0.04 && Math.abs(lines.along(p.x, p.y) - t) < 0.008)
        .map(({ p, i }) => ({ p, i, side: lines.side(p.x, p.y) }))
        .sort((a, b) => a.side - b.side);
    const across = (t: number) => {
      const s = section(t);
      return s[s.length - 1]!.side - s[0]!.side;
    };
    expect(across(0.3)).toBeLessThan(across(0.75) - 0.03);
    // The folds: how far the pleats lift the cloth, rising and falling across it, once a fold.
    const lift = (t: number) => section(t).map(({ i }) => pallu.offset[i]! - plain.offset[i]!);
    const near = lift(0.75);
    const top = Math.max(...near);
    expect(top).toBeGreaterThan(band.pleats!.depth * 0.6);
    let folds = 0;
    let low = true;
    for (const l of near) {
      if (low && l > top * 0.6) (folds++, (low = false));
      else if (!low && l < top * 0.25) low = true;
    }
    expect(folds).toBeGreaterThanOrEqual(band.pleats!.count - 1);
    expect(folds).toBeLessThanOrEqual(band.pleats!.count + 1);
    // Pressed shallower where it is gathered narrow.
    expect(Math.max(...lift(0.3))).toBeLessThan(top * 0.8);
    // The cloth across it is as wide everywhere: its middle as far from its sides in the cloth's terms.
    const middleOf = (t: number) => Math.max(...section(t).map(({ i }) => pallu.fromHem[i]!));
    expect(Math.abs(middleOf(0.3) - middleOf(0.75))).toBeLessThan(0.02);
    expect(middleOf(0.3)).toBeGreaterThan(band.width / 2 + 0.015);
  });

  it('has no border across its end behind the shoulder: the cloth goes on there, into the fall', () => {
    const middle = marks('spine3')[2];
    const ps = restOf(pallu);
    // The end: the lowest of the band behind the body.
    const back = ps.map((p, i) => ({ p, i })).filter(({ p }) => p.z < middle - 0.02);
    const lowest = Math.min(...back.map(({ p }) => p.y));
    const end = back.filter(({ p }) => p.y < lowest + 0.004);
    expect(end.length).toBeGreaterThan(3);
    // Away from the band's sides (whose borders run on), nothing of the end is within a border's width of an edge.
    const xs = end.map(({ p }) => p.x);
    const mid = end.filter(({ p }) => Math.abs(p.x - (Math.min(...xs) + Math.max(...xs)) / 2) < 0.02);
    expect(mid.length).toBeGreaterThan(0);
    for (const { i } of mid) expect(pallu.fromHem[i]!).toBeGreaterThan(PALLU.look.hemBorder);
  });

  it('falls from the left shoulder over the band’s gathered end, as wide as it, its pleats pinned flat and fanning out downwards', () => {
    const fall = PALLU.hanging.find((h): h is PleatsSpec => h.kind === 'pleats')!;
    expect(fall.from?.joint).toBe('upperArm.L');
    expect(fall.angle).toBe(180);
    expect(fall.widthTop).toBeGreaterThanOrEqual(PALLU.fitted.band!.width - 0.01);
    const { spec } = pleatSheet(fall, [0, 0, 0], 0.8, fall.angle);
    const width = (row: number) => {
      const xs = Array.from({ length: spec.cols }, (_, c) => spec.rest[(row * spec.cols + c) * 3]!);
      return Math.max(...xs) - Math.min(...xs);
    };
    expect(width(0)).toBeCloseTo(fall.widthTop, 2);
    expect(width(spec.rows - 1)).toBeGreaterThan(fall.widthTop * 2.5);
    // Its folds stand out behind the body (the fan faces the back): pressed flat at the pin, deep below.
    const depth = (row: number) => {
      const zs = Array.from({ length: spec.cols }, (_, c) => spec.rest[(spec.cols * row + c) * 3 + 2]!);
      expect(Math.max(...zs)).toBeLessThan(0.0001);
      return -Math.min(...zs);
    };
    const below = Math.round((fall.pressed! / 0.8) * (spec.rows - 1)) + 1;
    expect(depth(below)).toBeGreaterThan(fall.depth);
    expect(depth(0)).toBeLessThan(depth(below) * 0.2);
  });

});
