import type { Vec3 } from '../../types/pose';
import type { ArmTarget, Side } from '../presets/actionPoses';

/**
 * Ravana's other eighteen arms (Valmiki, Aranya Kanda 32.8: twenty arms), for
 * the Rama and Ravana piece (Roadmap 2, Phase 12). Written as targets, like
 * the action poses: each arm is a spoke of a fan round its shoulder, from a
 * little above the shoulder to below it, its weapon pointing outward and up,
 * so the weapons stand clear of the heads and of one another.
 *
 * `ravanaArms.generate.test.ts` solves the targets on the Muscular build in
 * Ravana's stance (`deity.ravana-defiant`) and stores the angles in
 * `ravanaArms.data.ts`. An extra arm hung just behind the shoulder, unturned,
 * takes the base arm's angles to mean the same, so the solved angles are used
 * as they are.
 */
export interface FanArm extends ArmTarget {
  assetId: string;
  item: Vec3;
  /** Held turned half round its handle (`spunInHand`): a one-edged blade in a right hand, edge to the knuckles. */
  spin?: boolean;
}

/** Elevation of the top and bottom spokes (degrees above the shoulder's level). */
export const FAN_TOP = 35;
export const FAN_BOTTOM = -45;

const deg = Math.PI / 180;
const unit = (v: Vec3): Vec3 => {
  const l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l];
};
const r2 = (v: Vec3): Vec3 => v.map((n) => Math.round(n * 100) / 100) as Vec3;

/**
 * Edged weapons: the blade's flat to the front and its edge (the weapon's +X) turned outward, away
 * from the body. A curved blade then sweeps back towards the heads with its convex edge out, as a
 * raised scimitar's does, not out and away like a scythe's; the axe's head faces out.
 */
const EDGED = new Set(['chandrahas', 'talwar', 'parashu']);

/**
 * Poles held near the middle (the danda): pointed out like the rest, the half below the hand would
 * cross the body. Held at right angles to the arm instead, along the side (in the body's side
 * plane), the near end forward and up, so the whole pole runs beside the body.
 */
const POLES = new Set(['staff']);

/** At right angles to the arm, in the body's side plane, its end forward. */
const alongSide = (toward: Vec3): Vec3 => {
  const d = unit([0, toward[2], -toward[1]]);
  return d[2] < 0 ? [0, -d[1], -d[2]] : d;
};

/** The fan on one side, from the top spoke down; alternate spokes lean forward and back. */
function fan(side: Side, weapons: string[]): FanArm[] {
  const out = side === 'L' ? 1 : -1;
  return weapons.map((assetId, k) => {
    const t = weapons.length > 1 ? k / (weapons.length - 1) : 0.5;
    const a = (FAN_TOP + (FAN_BOTTOM - FAN_TOP) * t) * deg;
    const lean = k % 2 ? -0.15 : 0.2;
    const toward = unit([out * Math.cos(a), Math.sin(a), lean]);
    return {
      side,
      assetId,
      toward: r2(toward),
      // Nearly straight (0.92 would bend the elbow about 45°).
      reach: 0.97,
      elbow: r2([0, -1, -0.4]),
      item: r2(POLES.has(assetId) ? alongSide(toward) : unit([toward[0], toward[1] + 1, toward[2] * 0.5])),
      // The weapon's +Z, so that its +X (= +Y × +Z) points outward and down, across the blade.
      // In a right hand the blade is turned in the grip, so the edge faces the knuckles as in the left.
      ...(EDGED.has(assetId) ? { itemFace: [0, 0, out] as Vec3, ...(side === 'R' ? { spin: true } : {}) } : {}),
    };
  });
}

/**
 * The weapons, each side's from the top of the fan down: a battlefield's
 * arms, with Chandrahas, the sword Shiva gave him (Uttara Kanda). Which hand
 * holds which is ours, set so that no weapon crosses another: the broad shield
 * in the top hand, above the fan, with only a slim javelin two hands below it;
 * the axe low, its blade (which faces out and down) with nothing under it; the
 * noose in the lowest hand, its rope hanging free; the danda along the side
 * in the lowest left.
 */
export const RAVANA_FAN: readonly FanArm[] = [
  ...fan('R', ['trishul', 'chandrahas', 'spear', 'arrow', 'gada', 'mudgara', 'sword', 'parashu', 'pasha']),
  ...fan('L', ['shield', 'shakti-bells', 'tomara', 'bow', 'katar', 'ankusha', 'parigha', 'talwar', 'staff']),
];
