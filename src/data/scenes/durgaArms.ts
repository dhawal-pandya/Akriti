import type { Vec3 } from '../../types/pose';
import type { Side } from '../presets/actionPoses';
import type { FanArm } from './ravanaArms';

/**
 * Durga's other eight arms (Phase 14.5), for the Mahishasuramardini piece
 * staged as a Kolkata puja image. Her own two hands hold the trishul and the
 * serpent noose (`deity.durga-pandal`); these eight fan out behind her
 * shoulders, four on each side from above the head to the waist, as the
 * arms of Bengal's Dashabhuja images spread like a peacock's tail.
 *
 * The weapons are the Shilparatna's (Gopinatha Rao, vol. 1, pp. 345–347) with
 * the pandals' bow and arrow: on the right the chakra, sword, spear and
 * arrow; on the left the bow, goad, shield and bell. Which hand holds which,
 * top to bottom, is ours, set so that no weapon crosses another: the chakra
 * and the bow at the top, clear of the crown; the long spear and the goad
 * pointing out; the broad shield low on the left; the bell lowest, hanging.
 *
 * `durgaArms.generate.test.ts` solves the targets on her build (the soft
 * woman on the daśatāla canon) in her stance and stores the angles in
 * `durgaArms.data.ts`.
 */

const deg = Math.PI / 180;
const unit = (v: Vec3): Vec3 => {
  const l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l];
};
const r2 = (v: Vec3): Vec3 => v.map((n) => Math.round(n * 100) / 100) as Vec3;

/** Elevation of each spoke, top to bottom (degrees above the shoulder's level), and its lean forward (+) or back. */
const SPOKES: { elevation: number; lean: number }[] = [
  { elevation: 64, lean: 0.06 },
  { elevation: 38, lean: -0.14 },
  { elevation: 12, lean: 0.12 },
  { elevation: -14, lean: -0.1 },
];

/** How each weapon is held: its +Y (and for flat ones its +Z) given the spoke's direction and the side. */
function aim(assetId: string, toward: Vec3, out: number): Pick<FanArm, 'item' | 'itemFace'> {
  switch (assetId) {
    // Upright: the bow beside the arm, its string towards the body; the bell hanging from the fist.
    case 'bow':
      return { item: r2(unit([out * 0.15, 1, 0.05])), itemFace: [out, 0, 0.3] };
    case 'ghanta':
      return { item: [0, 1, 0] };
    // The shield faces forward, a little out.
    case 'shield':
      return { item: [0, 1, 0], itemFace: r2(unit([out * 0.3, 0, 1])) };
    // The Sudarshana chakra spinning flat on the raised forefinger (your note): the finger its axle, upright, the wheel level.
    case 'chakra':
      return { item: r2(unit([out, 0, 0.6])), itemFace: [0, 1, 0] };
    // The rest point outward and up, along the spoke.
    default:
      return { item: r2(unit([toward[0], toward[1] + 1, toward[2] * 0.5])) };
  }
}

function fan(side: Side, weapons: string[]): FanArm[] {
  const out = side === 'L' ? 1 : -1;
  return weapons.map((assetId, k) => {
    const { elevation, lean } = SPOKES[k]!;
    const a = elevation * deg;
    const toward = r2(unit([out * Math.cos(a), Math.sin(a), lean]));
    return { side, assetId, toward, reach: 0.95, elbow: r2([0, -1, -0.4]), ...aim(assetId, toward, out) } as FanArm;
  });
}

export const DURGA_FAN: readonly FanArm[] = [...fan('R', ['chakra', 'sword', 'spear', 'arrow']), ...fan('L', ['bow', 'ankusha', 'shield', 'ghanta'])];
