// @vitest-environment node
/**
 * Action poses (Phase 6.5): the stored joints still meet every pose's
 * targets on every bundled body (wrists, elbows, weapon directions,
 * two-handed grips, planted feet, airborne height). To solve them again after
 * changing a spec, a body or the solver:
 *
 *   AKRITI_WRITE_POSES=1 npx vitest run src/data/presets/actionPoses.generate.test.ts
 *
 * (only the ids in AKRITI_POSES, comma-separated, when set; a report of how
 * close each came goes to the file AKRITI_POSE_REPORT names).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contactError, CONTACT_TOLERANCE, solveContacts } from '../../engine/posing/contacts';
import { COLLISION_TOLERANCE, deepest, fitCollisionModel, placeCapsules, type CollisionModel } from '../../engine/posing/bodyCollision';
import { Vector3 } from 'three';
import { itemMatrix, LINK_TOLERANCE, linkError, measureGoal, solveLink, type GoalPoint } from '../../engine/posing/figureLinks';
import { checkArm, checkSecondHand, groundedHipsY, heldItems, solveArm, solveSecondHand } from '../../test/poseAuthoring';
import { buildShapedLab, loadLab, type Lab } from '../../test/rigLab';
import { BODY_TYPE_MAP, bodyTypeValues, genderOf } from '../bodies/bodyTypes';
import type { Pose, Vec3 } from '../../types/pose';
import { BODY_MODELS } from '../models/bodyModels';
import { ASSET_MAP } from '../assets/catalogue';
import { instantiateAsset } from '../../engine/attachments/proceduralAssets';
import { surfaceSamples } from '../../engine/scene/itemGap';
import { ACTION_SPECS, type ActionSpec, type Anchor } from './actionPoses';
import { ACTION_POSE_DATA } from './actionPoses.data';
import { bowHand, clawHand, closesRound, drawHand, fist, flatHand, holdingHand, isSurfaceHold, relaxedHand, shapeOnSide, surfaceHoldHand, type SurfaceHold } from './handShapes';
import { hastaShape } from '../mudras/hastas';

const WRITE = process.env.AKRITI_WRITE_POSES === '1';
const ONLY = process.env.AKRITI_POSES?.split(',').filter(Boolean);
const DATA_FILE = new URL('./actionPoses.data.ts', import.meta.url);

/** The hands: holding hands grip, second hands grip, the others as the spec says. */
export function handsOf(spec: ActionSpec, body: string): Pose {
  const gripped = spec.holds.filter((h) => closesRound(ASSET_MAP.get(h.assetId)?.hold));
  const bows = new Set(spec.holds.filter((h) => ASSET_MAP.get(h.assetId)?.hold === 'bow').map((h) => h.side));
  const drawing = new Set((spec.second ?? []).filter((h) => h.hold === 'draw').map((h) => h.side));
  // Round a trunk or a stone, or flat on a rock: the holding hand by its item's hold, a second hand by its own.
  const surface = new Map<string, SurfaceHold>();
  for (const h of spec.holds) {
    const hold = ASSET_MAP.get(h.assetId)?.hold;
    if (isSurfaceHold(hold)) surface.set(h.side, hold);
  }
  for (const h of spec.second ?? []) if (h.hold === 'log' || h.hold === 'brace') surface.set(h.side, h.hold);
  const holding = new Set([...gripped.map((h) => h.side), ...(spec.second ?? []).map((h) => h.side)]);
  const empty = { fist, relaxed: relaxedHand, flat: flatHand, claw: clawHand }[spec.emptyHands ?? 'fist'];
  return Object.assign(
    {},
    ...(['L', 'R'] as const).map((s) => {
      if (bows.has(s)) return bowHand(s, body);
      if (drawing.has(s)) return drawHand(s);
      const held = surface.get(s);
      if (held) return surfaceHoldHand(held, s, body);
      if (holding.has(s)) return holdingHand(s, body);
      const hasta = spec.hastas?.[s];
      if (!hasta) return empty(s);
      const shape = hastaShape(hasta, body);
      if (!shape) throw new Error(`${spec.id}: no hasta ${hasta}`);
      return shapeOnSide(shape, s);
    }),
  );
}

const shaped = new Map<string, Promise<Awaited<ReturnType<typeof buildShapedLab>>>>();
/** The lab a spec is solved and checked on: the stock body, or the body reshaped to the spec's type. */
async function labFor(spec: ActionSpec, body: string): Promise<Lab> {
  if (!spec.type) return loadLab(body);
  const type = BODY_TYPE_MAP.get(spec.type);
  if (!type) throw new Error(`${spec.id}: no body type ${spec.type}`);
  let s = shaped.get(body);
  if (!s) shaped.set(body, (s = buildShapedLab(body)));
  return (await s).reshape(bodyTypeValues(type, genderOf(body)));
}

/** An anchor's goal and gap as solved: with `along`, the point its gap out from the skin, reached exactly. */
function anchorGoal(lab: Lab, joints: Pose, hips: Vec3, items: ReturnType<typeof heldItems>, a: Anchor): { goal: GoalPoint; gap: number } | null {
  const goal = measureGoal(lab, joints, hips, items, a.goal);
  if (!goal) return null;
  if (!a.along || !goal.normal) return { goal, gap: a.gap ?? 0 };
  return { goal: { ...goal, point: goal.point.clone().addScaledVector(goal.normal, a.gap ?? 0) }, gap: 0 };
}

/** The pitch of what a hand holds (its +Z), degrees above level. */
function itemPitch(lab: Lab, joints: Pose, hips: Vec3, items: ReturnType<typeof heldItems>, side: string): number {
  const item = items.find((a) => a.target.jointId === `hand.${side}`)!;
  lab.set(joints, hips);
  const z = new Vector3(0, 0, 1).transformDirection(itemMatrix(lab, item)!);
  return (Math.asin(z.y) * 180) / Math.PI;
}

/** Bends the chest sideways (spine3 z) until the held item is at the spec's pitch (secant steps). */
function aimItem(lab: Lab, joints: Pose, hips: Vec3, items: ReturnType<typeof heldItems>, aim: NonNullable<ActionSpec['aim']>): void {
  const base = joints.spine3 ?? { x: 0, y: 0, z: 0 };
  const at = (z: number) => {
    joints.spine3 = { ...base, z };
    return itemPitch(lab, joints, hips, items, aim.side);
  };
  let [z0, p0] = [base.z, at(base.z)];
  let [z1, p1] = [base.z + 1, at(base.z + 1)];
  for (let i = 0; i < 8 && Math.abs(p1 - aim.pitch) > 0.01 && p1 !== p0; i++) {
    const z2 = z1 + ((aim.pitch - p1) * (z1 - z0)) / (p1 - p0);
    [z0, p0] = [z1, p1];
    [z1, p1] = [z2, at(z2)];
  }
  joints.spine3 = { ...base, z: Math.round(z1 * 100) / 100 };
}

function solve(spec: ActionSpec, body: string, lab: Lab): { joints: Pose; hips: Vec3 } {
  const joints: Pose = { ...structuredClone(spec.body), ...handsOf(spec, body) };
  const [hx, hz] = spec.hips ?? [0, 0];
  let hips: Vec3 = [hx, 0, hz];
  const items = heldItems(spec.holds, body);
  for (const a of spec.arms) solveArm(lab, joints, hips, a, items);
  for (const a of spec.anchors ?? []) {
    const g = anchorGoal(lab, joints, hips, items, a);
    if (g) Object.assign(joints, solveLink(lab, joints, hips, items, a.reach, g.goal, { limits: true, gap: g.gap }).joints);
  }
  for (const h of spec.second ?? []) solveSecondHand(lab, joints, hips, h, items, body);
  if (spec.aim) aimItem(lab, joints, hips, items, spec.aim);
  if (spec.contacts?.length) {
    hips = [hx, groundedHipsY(lab, joints, hips), hz];
    Object.assign(joints, solveContacts(lab, joints, hips, spec.contacts, { limits: true, maxDeviation: 60 }).joints);
  }
  const y = groundedHipsY(lab, joints, [hx, 0, hz]) + (spec.airborne ?? 0);
  return { joints, hips: [hx, Math.round(y * 1e4) / 1e4, hz] };
}

/**
 * The vanaras' weapons and the rakshasas' spiked log (Phase 15.3): big enough to pass into the
 * head or the forearms if a pose went wrong, so each is checked whole against the body. How
 * finely each is sampled (m): a tree's leaves cover a lot of ground.
 */
const GREAT_ITEMS: Record<string, number> = { stone: 0.02, boulder: 0.03, slab: 0.03, 'mountain-peak': 0.04, 'uprooted-tree': 0.06, shataghni: 0.02 };

/** How far a point is outside a capsule (negative: inside). */
function clearance(p: Vector3, c: ReturnType<typeof placeCapsules>[number]): number {
  const ab = c.b.clone().sub(c.a);
  const t = Math.max(0, Math.min(1, ab.lengthSq() ? p.clone().sub(c.a).dot(ab) / ab.lengthSq() : 0));
  return p.distanceTo(c.a.clone().addScaledVector(ab, t)) - (c.r + (c.rb - c.r) * t);
}

const models = new Map<string, CollisionModel>();
/** The body's collision capsules, fitted at rest (on the spec's body type). */
async function collisionModel(spec: ActionSpec, body: string): Promise<CollisionModel> {
  const key = `${body}~${spec.type ?? ''}`;
  let m = models.get(key);
  if (!m) {
    const lab = await labFor(spec, body);
    lab.set({}, [0, 0, 0]);
    m = fitCollisionModel(lab);
    models.set(key, m);
  }
  return m;
}

describe('action poses', () => {
  it.runIf(WRITE)('are solved from their targets and written', { timeout: 1_800_000 }, async () => {
    const out: Record<string, Record<string, { joints: Pose; hips: Vec3 }>> = structuredClone(ACTION_POSE_DATA);
    for (const spec of ACTION_SPECS) {
      if (ONLY && !ONLY.includes(spec.id)) continue;
      out[spec.id] = {};
      for (const { id: body } of BODY_MODELS) {
        const lab = await labFor(spec, body);
        out[spec.id]![body] = solve(spec, body, lab);
      }
    }
    for (const id of Object.keys(out)) if (!ACTION_SPECS.some((s) => s.id === id)) delete out[id];
    const header = readFileSync(DATA_FILE, 'utf8').split('export const')[0];
    const body = (d: { joints: Pose; hips: Vec3 }) =>
      `{\n      joints: {\n${Object.entries(d.joints).map(([j, r]) => `        '${j}': { x: ${r!.x}, y: ${r!.y}, z: ${r!.z} },`).join('\n')}\n      },\n      hips: [${d.hips.join(', ')}],\n    }`;
    const text = Object.entries(out)
      .map(([id, bodies]) => `  '${id}': {\n${Object.entries(bodies).map(([b, d]) => `    '${b}': ${body(d)},`).join('\n')}\n  },`)
      .join('\n');
    writeFileSync(DATA_FILE, `${header}export const ACTION_POSE_DATA: Record<string, Record<string, { joints: Pose; hips: Vec3 }>> = {\n${text}\n};\n`);
    // Report how close each pose came (to AKRITI_POSE_REPORT, when set).
    const lines: string[] = [];
    for (const spec of ACTION_SPECS) {
      if (ONLY && !ONLY.includes(spec.id)) continue;
      for (const { id: b } of BODY_MODELS) {
        const lab = await labFor(spec, b);
        const d = out[spec.id]![b]!;
        const items = heldItems(spec.holds, b);
        const arms = spec.arms.map((a) => checkArm(lab, d.joints, d.hips, a, items));
        const second = (spec.second ?? []).map((h) => checkSecondHand(lab, d.joints, d.hips, h, items, b));
        lab.set(d.joints, d.hips);
        const contacts = (spec.contacts ?? []).map((c) => `${c.kind}:${(contactError(lab, c) * 1000).toFixed(0)}mm`);
        const f = (r: { side: string; position: number; angle: number; elbow: number; face?: number }) =>
          `${r.side} ${(r.position * 1000).toFixed(0)}mm ${r.angle.toFixed(0)}° elbow ${r.elbow.toFixed(0)}°${r.face === undefined ? '' : ` palm ${r.face.toFixed(0)}° off the face`}`;
        lines.push(`${spec.id} ${b}: ${[...arms.map(f), ...second.map((r) => 'grip ' + f(r)), ...contacts].join(' | ')}`);
      }
    }
    if (process.env.AKRITI_POSE_REPORT) writeFileSync(process.env.AKRITI_POSE_REPORT, lines.join('\n') + '\n');
  });

  for (const spec of ACTION_SPECS) {
    describe(spec.id, () => {
      for (const { id: body } of BODY_MODELS) {
        it(`meets its targets on ${body}`, async () => {
          const stored = ACTION_POSE_DATA[spec.id]?.[body];
          expect(stored, 'solved data (run the generator)').toBeDefined();
          const model = await collisionModel(spec, body); // fitted at rest: before posing the lab
          const lab = await labFor(spec, body);
          const items = heldItems(spec.holds, body);
          const { joints, hips } = stored!;
          // Palms pressed together, or forearms on the floor: the contact decides where the hands rest, the targets only start them.
          const wristTolerance = spec.contacts?.some((c) => c.kind === 'palms' || c.kind === 'forearm-down') ? 0.05 : 0.03;
          // An anchored arm goes where its anchor takes it.
          const anchored = new Set((spec.anchors ?? []).map((a) => ('side' in a.reach ? a.reach.side : '')));
          for (const a of spec.arms.filter((t) => !anchored.has(t.side))) {
            const r = checkArm(lab, joints, hips, a, items);
            expect(r.position, `${a.side} wrist`).toBeLessThan(wristTolerance);
            expect(r.angle, `${a.side} ${a.item || a.itemFace ? 'item' : 'palm'} direction`).toBeLessThan(12);
            expect(r.elbow, `${a.side} elbow`).toBeLessThan(30);
          }
          for (const h of spec.second ?? []) {
            const r = checkSecondHand(lab, joints, hips, h, items, body);
            expect(r.position, `${h.side} grip`).toBeLessThan(0.02);
            expect(r.angle, `${h.side} grip axis`).toBeLessThan(15);
            // A drawing hand's palm to the face, the back of the hand outward: never palm out, the wrist bent back.
            if (h.hold === 'draw') expect(r.face, `${h.side} drawing palm to the face`).toBeLessThan(45);
          }
          for (const a of spec.anchors ?? []) {
            const g = anchorGoal(lab, joints, hips, items, a);
            expect(g, 'anchor goal').not.toBeNull();
            expect(linkError(lab, joints, hips, items, a.reach, g!.goal, g!.gap), 'anchor').toBeLessThanOrEqual(LINK_TOLERANCE * 1.5);
          }
          lab.set(joints, hips);
          for (const c of spec.contacts ?? []) expect(contactError(lab, c), `${c.kind}`).toBeLessThanOrEqual(CONTACT_TOLERANCE[c.kind] * 1.5);
          // No part pushed into another beyond resting contact (a hand through the neck, a forearm through the chest).
          const worst = deepest(placeCapsules(model, (_g, id) => lab.boneMatrix(id)));
          expect(worst.depth, `${worst.pair.split('#')[0]} overlap`).toBeLessThanOrEqual(COLLISION_TOLERANCE);
          // Standing on the floor, or in the air at its height.
          expect(Math.abs(lab.lowest() - (spec.airborne ?? 0))).toBeLessThan(0.005);
        });

        if (spec.holds.some((h) => h.assetId in GREAT_ITEMS))
          it(`holds its rock, tree or log clear of the body on ${body}`, { timeout: 120_000 }, async () => {
            const model = await collisionModel(spec, body);
            const lab = await labFor(spec, body);
            const { joints, hips } = ACTION_POSE_DATA[spec.id]![body]!;
            lab.set(joints, hips);
            const capsules = placeCapsules(model, (_g, id) => lab.boneMatrix(id));
            for (const item of heldItems(spec.holds, body).filter((a) => a.assetId in GREAT_ITEMS)) {
              const { object } = instantiateAsset(ASSET_MAP.get(item.assetId)!.source, body);
              object.matrixAutoUpdate = false;
              object.matrix.copy(itemMatrix(lab, item)!);
              object.matrixWorldNeedsUpdate = true;
              const samples = surfaceSamples(object, GREAT_ITEMS[item.assetId]);
              const p = new Vector3();
              let hands = Infinity;
              let rest = { gap: Infinity, part: '' };
              for (let i = 0; i < samples.length; i += 3) {
                p.set(samples[i]!, samples[i + 1]!, samples[i + 2]!);
                for (const c of capsules) {
                  const gap = clearance(p, c);
                  if (/^(hand|thumb|index|middle|ring|pinky)/.test(c.part)) hands = Math.min(hands, gap);
                  else if (gap < rest.gap) rest = { gap, part: c.part };
                }
              }
              // The hands hold it (their capsules are rounder than fingers closed on a surface); nothing else touches it.
              expect(hands, `${item.assetId} in the hands' capsules (m)`).toBeGreaterThan(-0.03);
              expect(rest.gap, `${item.assetId} clear of the ${rest.part} (m)`).toBeGreaterThan(0.01);
            }
          });
      }
    });
  }
});
