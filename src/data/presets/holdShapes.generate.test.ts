// @vitest-environment node
/**
 * The surface holds (Phase 15.3): a palm under a great tree's trunk (`log`), a hand round a stone
 * (`clasp`), pressed flat on a rock's face (`brace`). Each is solved per body on the real skinned
 * hand, as the Grip was: every finger and the thumb are curled until their phalanges rest on the
 * hold's surface (`HOLD_SURFACES`, touching the palm's centre) without entering it. The stored
 * shapes are checked the same way. To solve them again:
 *
 *   AKRITI_WRITE_HOLDS=1 npx vitest run src/data/presets/holdShapes.generate.test.ts
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { HAND_POINTS } from '../assets/catalogue';
import { BODY_MODELS } from '../models/bodyModels';
import { itemMatrix } from '../../engine/posing/figureLinks';
import { minimise } from '../../engine/posing/minimise';
import { getJointFrame } from '../../engine/rigging/jointFrames';
import { loadLab, type Lab } from '../../test/rigLab';
import type { JointRotation, Pose, Vec3 } from '../../types/pose';
import { FINGERS, HOLD_SURFACES, SURFACE_HOLDS, shapeOnSide, surfaceHoldShape, type HandShape, type SurfaceHold } from './handShapes';
import { HOLD_POINT_DATA, HOLD_SHAPE_DATA } from './holdShapes.data';

const WRITE = process.env.AKRITI_WRITE_HOLDS === '1';
const DATA_FILE = new URL('./holdShapes.data.ts', import.meta.url);

/** Resting contact allowed into the surface, and the gap a touching phalanx may leave (m). */
const INTO = 0.0015;
/**
 * The thumb's skin pressed into it, allowed: the bulge at the thumb's middle joint moves with its
 * base, so a thumb laid along a face (or round a trunk) presses in there a little, as skin does.
 */
const THUMB_INTO = 0.004;
const TOUCH = 0.004;

/** The left hand's frame (the frame held items are placed in), and its inverse. */
function handFrame(lab: Lab): { m: Matrix4; inv: Matrix4 } {
  const m = itemMatrix(lab, { id: 'frame', assetId: 'sword', target: { jointId: 'hand.L' }, transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: 1 }, visible: true })!;
  return { m, inv: m.clone().invert() };
}

/** How far a point (hand frame) lies outside the hold's surface, at `c`; negative inside it. */
function surfaceGap(hold: SurfaceHold, c: Vector3): (p: Vector3) => number {
  const { kind, radius } = HOLD_SURFACES[hold];
  if (kind === 'plane') return (p) => p.y - c.y;
  if (kind === 'sphere') return (p) => p.distanceTo(c) - radius;
  return (p) => Math.hypot(p.x - c.x, p.y - c.y) - radius;
}

/**
 * Where the surface lies: under the palm's centre, moved out along the palm's facing until
 * nothing of the palm or the thumb's base (as posed) is inside it, so they rest on it.
 */
function placeSurface(lab: Lab, inv: Matrix4, hold: SurfaceHold, body: string, pose: Pose): Vector3 {
  lab.set(pose, [0, 0, 0]);
  const palm = HAND_POINTS[body]!.palm;
  const r = HOLD_SURFACES[hold].radius;
  const verts = [...lab.vertsOf('hand.L', 0.5), ...lab.vertsOf('thumb1.L', 0.5)].map((v) => v.applyMatrix4(inv));
  const inside = (y: number) => Math.min(...verts.map(surfaceGap(hold, new Vector3(palm[0], y, palm[2])))) < 0;
  // From well inside the hand outward (−Y), to where it first clears.
  let lo = palm[1] - r + 0.03;
  let hi = palm[1] - r - 0.05;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (inside(mid)) lo = mid;
    else hi = mid;
  }
  return new Vector3(palm[0], hi, palm[2]);
}

const digitJoints = (digit: string) => [1, 2, 3].map((k) => `${digit}${k}.L`);

/** Per phalanx of a digit: the smallest gap to the surface, and how far any vertex sinks in past resting contact. */
function digitGaps(lab: Lab, inv: Matrix4, gap: (p: Vector3) => number, digit: string): { min: number[]; into: number } {
  const min: number[] = [];
  let into = 0;
  for (const j of digitJoints(digit)) {
    let m = Infinity;
    for (const v of lab.vertsOf(j, 0.5)) {
      const g = gap(v.applyMatrix4(inv));
      if (g < m) m = g;
      if (g < -INTO) into += (-INTO - g) ** 2;
    }
    min.push(m);
  }
  return { min, into };
}

/** The joint variables solved for a digit: a finger's three curls, the thumb's base in full and its two curls. */
function digitVars(digit: string): [string, 'x' | 'y' | 'z'][] {
  if (digit === 'thumb')
    return [
      ['thumb1', 'x'],
      ['thumb1', 'y'],
      ['thumb1', 'z'],
      ['thumb2', 'z'],
      ['thumb3', 'z'],
      ['thumb2', 'y'],
      ['thumb3', 'y'],
    ];
  return [1, 2, 3].map((k) => [`${digit}${k}`, 'z']);
}

/** How far a finger's middle joint may bend back: pressed flat on a face, a little. */
const BACK: Record<SurfaceHold, number> = { log: 3, clasp: 0, brace: 6 };

/** The fingers' spread: a brace's fingers a little apart (pressing flat), the others together. */
const SPREAD: Record<SurfaceHold, number> = { log: 3, clasp: 2, brace: 5 };

/** How much each phalanx should touch (the thumb's solve; the checks ask the tips to): the fingertips and the thumb's tip most. */
const TOUCH_WEIGHT = (digit: string, k: number) => (digit === 'thumb' ? [0, 0.5, 1][k]! : [0.35, 0.5, 1][k]!);

/** How fast each joint of a finger curls as it closes (one tendon curls all three: the middle joint most, the end joint about two thirds as far). */
const CLOSE_RATE = [1, 1.15, 0.77];

/**
 * Closes a finger on the surface as a grasping hand does: all three joints curl together; when a
 * phalanx meets the surface, the joints behind it stop and the rest go on, until the fingertip
 * rests on it (or the joints reach their limits). It starts from `back` degrees bent back at the
 * middle joint (a hand pressed flat), so on a face the fingers settle flat.
 */
function closeFinger(lab: Lab, inv: Matrix4, gap: (p: Vector3) => number, digit: string, shape: HandShape, back: number): void {
  const ids = [1, 2, 3].map((k) => `${digit}${k}`);
  const limits = ids.map((id) => getJointFrame(`${id}.L`).z.max);
  const z = [0, -back, 0];
  const moving = [true, true, true];
  const pose = (zs: number[]) => {
    const s: HandShape = structuredClone(shape);
    ids.forEach((id, i) => (s[id] = { ...(s[id] ?? { x: 0, y: 0, z: 0 }), z: zs[i]! }));
    return shapeOnSide(s, 'L');
  };
  const STEP = 0.5;
  for (let n = 0; n < 400 && moving.some(Boolean); n++) {
    const next = z.map((v, i) => (moving[i] ? Math.min(limits[i]!, v + STEP * CLOSE_RATE[i]!) : v));
    lab.set(pose(next), [0, 0, 0]);
    const { min } = digitGaps(lab, inv, gap, digit);
    // A phalanx pushed in: the step goes no further (this joint and those behind it stop here).
    const inside = min.findIndex((m) => m < -INTO / 2);
    if (inside >= 0) {
      for (let i = 0; i <= inside; i++) moving[i] = false;
      continue;
    }
    z.splice(0, 3, ...next);
    // A phalanx resting on the surface stops the joints behind it.
    min.forEach((m, k) => {
      if (m < INTO / 2) for (let i = 0; i <= k; i++) moving[i] = false;
    });
    next.forEach((v, i) => {
      if (v >= limits[i]!) moving[i] = false;
    });
  }
  const r1 = (v: number) => Math.round(v * 10) / 10 + 0;
  ids.forEach((id, i) => (shape[id] = { ...(shape[id] ?? { x: 0, y: 0, z: 0 }), z: r1(z[i]!) }));
  lab.set({}, [0, 0, 0]);
}

function solveHold(lab: Lab, hold: SurfaceHold, body: string): { shape: HandShape; at: Vec3 } {
  lab.set({}, [0, 0, 0]);
  const { inv } = handFrame(lab);
  const shape: HandShape = {};
  FINGERS.forEach((f, i) => (shape[`${f}1`] = { x: 0, y: (i - 1.5) * SPREAD[hold], z: 0 }));
  // The thumb first, against the surface resting on the palm; then the surface is settled on the
  // palm and the thumb's base as posed, the thumb solved again, and the fingers closed on it.
  let centre = placeSurface(lab, inv, hold, body, {});
  for (const digit of ['thumb', 'thumb', ...FINGERS]) {
    if (digit !== 'thumb' || shape.thumb1) centre = placeSurface(lab, inv, hold, body, shapeOnSide(shape, 'L'));
    const gap = surfaceGap(hold, centre);
    if (digit !== 'thumb') {
      closeFinger(lab, inv, gap, digit, shape, BACK[hold]);
      continue;
    }
    const vars = digitVars(digit);
    const bounds = vars.map(([id, a]) => {
      const f = getJointFrame(`${id}.L`)[a];
      return [f.min, f.max] as [number, number];
    });
    const trial = (x: number[]): Pose => {
      const s: HandShape = structuredClone(shape);
      vars.forEach(([id, a], i) => (s[id] = { ...(s[id] ?? { x: 0, y: 0, z: 0 }), [a]: x[i]! }));
      return shapeOnSide(s, 'L');
    };
    const cost = (x: number[]) => {
      lab.set(trial(x), [0, 0, 0]);
      const { min, into } = digitGaps(lab, inv, gap, digit);
      let c = into * 1e9;
      min.forEach((m, k) => (c += TOUCH_WEIGHT(digit, k) * ((Math.max(0, m) - INTO / 2) * 1000) ** 2));
      // Near the rest of the hand unless needed.
      c += x.reduce((s, v) => s + (v / 300) ** 2, 0);
      // The thumb's twist kept small.
      c += (x[0]! / 40) ** 2;
      return c;
    };
    const starts = [[0, 0, 0, 0, 0, 0, 0], [30, -30, 20, 10, 10, 0, 0], [-20, -40, 30, 20, 20, 0, 0], [20, 30, 10, 0, 0, 0, 0], [0, -20, -20, -10, -10, 0, 0], [-30, 20, -10, 20, 10, 0, 0]];
    let best = starts[0]!;
    for (const s of starts) {
      let x = minimise(cost, s, bounds, 300, 1e-7);
      x = minimise(cost, x, bounds, 300, 1e-9);
      if (cost(x) < cost(best)) best = x;
    }
    const r1 = (v: number) => Math.round(v * 10) / 10 + 0;
    vars.forEach(([id, a], i) => (shape[id] = { ...(shape[id] ?? { x: 0, y: 0, z: 0 }), [a]: r1(best[i]!) }));
  }
  centre = placeSurface(lab, inv, hold, body, shapeOnSide(shape, 'L'));
  lab.set({}, [0, 0, 0]);
  const r4 = (v: number) => Math.round(v * 1e4) / 1e4 + 0;
  return { shape, at: [r4(centre.x), r4(centre.y), r4(centre.z)] };
}

describe('surface holds', () => {
  it.runIf(WRITE)('are solved on every body and written', { timeout: 1_200_000 }, async () => {
    const out: Record<string, Record<string, HandShape>> = {};
    const points: Record<string, Record<string, Vec3>> = {};
    for (const hold of SURFACE_HOLDS) {
      out[hold] = {};
      points[hold] = {};
      for (const { id: body } of BODY_MODELS) {
        const { shape, at } = solveHold(await loadLab(body), hold, body);
        out[hold]![body] = shape;
        points[hold]![body] = at;
      }
    }
    const pointText = Object.entries(points)
      .map(([hold, bodies]) => `  ${hold}: { ${Object.entries(bodies).map(([b, p]) => `'${b}': [${p.join(', ')}]`).join(', ')} },`)
      .join('\n');
    const header = readFileSync(DATA_FILE, 'utf8').split('export const')[0];
    const rot = (r: JointRotation) => `{ x: ${r.x}, y: ${r.y}, z: ${r.z} }`;
    const text = Object.entries(out)
      .map(([hold, bodies]) => `  ${hold}: {\n${Object.entries(bodies).map(([b, s]) => `    '${b}': {\n${Object.entries(s).map(([j, r]) => `      ${j}: ${rot(r!)},`).join('\n')}\n    },`).join('\n')}\n  },`)
      .join('\n');
    writeFileSync(DATA_FILE, `${header}export const HOLD_POINT_DATA: Record<string, Record<string, Vec3>> = {\n${pointText}\n};\n\nexport const HOLD_SHAPE_DATA: Record<string, Record<string, Record<string, JointRotation>>> = {\n${text}\n};\n`);
  });

  for (const hold of SURFACE_HOLDS)
    for (const { id: body } of BODY_MODELS)
      it(`${hold} on ${body}: every finger rests on the surface without entering it`, { timeout: 120_000 }, async () => {
        expect(HOLD_SHAPE_DATA[hold]?.[body], 'solved (run the generator)').toBeDefined();
        const lab = await loadLab(body);
        lab.set(shapeOnSide(surfaceHoldShape(hold, body), 'L'), [0, 0, 0]);
        const { inv } = handFrame(lab);
        expect(HOLD_POINT_DATA[hold]?.[body], 'where the surface lies').toBeDefined();
        const gap = surfaceGap(hold, new Vector3(...HOLD_POINT_DATA[hold]![body]!));
        // The palm (with the thumb's base) rests on it.
        const palm = Math.min(...[...lab.vertsOf('hand.L', 0.5), ...lab.vertsOf('thumb1.L', 0.5)].map((v) => gap(v.applyMatrix4(inv))));
        expect(palm, 'palm').toBeGreaterThan(-INTO);
        expect(palm, 'palm touches').toBeLessThan(TOUCH);
        for (const digit of ['thumb', ...FINGERS]) {
          const { min } = digitGaps(lab, inv, gap, digit);
          min.forEach((m, k) => {
            expect(m, `${digit}${k + 1} not inside`).toBeGreaterThan(digit === 'thumb' ? -THUMB_INTO : -INTO - 0.0005);
            if (TOUCH_WEIGHT(digit, k) >= 1) expect(m, `${digit}${k + 1} touches`).toBeLessThan(TOUCH);
          });
        }
        lab.set({}, [0, 0, 0]);
      });
});
