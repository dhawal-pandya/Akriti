import { pieceCredit } from '../gallery/pieces';
import type { SceneSet } from '../../types/set';
import type { CrowdGroup } from '../../types/crowd';
import { HAIR_RANGES } from '../assets/hairStyles';
import { ICONOGRAPHIC_MAP } from '../bodies/iconographic';
import { ICONIC_SKINS } from '../defaults/skinTones';
import { GARMENT_MAP } from '../garments/garments';
import { RAVANA_FAN } from './ravanaArms';
import { RAVANA_ARM_POSES } from './ravanaArms.data';
import { DURGA_FAN } from './durgaArms';
import { DURGA_ARM_POSES } from './durgaArms.data';
import type { LightingPresetId } from '../../store/workspaceStore';
import type { Finish } from '../../engine/materials/finishes';
import type { RidingStyle } from '../../features/figures/riderActions';
import type { BodyColours, FaceExpression, HairParams, HeadLayout, ItemMetal, LimbAttach, SkinColour, Wind } from '../../types/figure';
import type { LinkGoal, LinkReach } from '../../types/link';
import type { Pose, Vec3 } from '../../types/pose';

/**
 * Starter scenes (Phase 6.5): ready-made compositions to start a project
 * from. A template is data that names things (a pose preset, catalogue items,
 * body types) rather than storing a finished project: `features/scenes/
 * sceneDocument.ts` builds a fresh project from it on the bodies it names,
 * with new ids every time, so opening a scene never touches the template and
 * every part of it stays editable.
 *
 * Placement: metres on the floor. A figure at turn 0 faces the default
 * camera (+Z), its left towards +X. `turn` is degrees about the vertical:
 * 90 faces +X, −90 faces −X, 180 faces away.
 */

type Side = 'L' | 'R';

/** An additional arm: where it attaches (default: the fan of `fanAttach`) and its pose, holding an item. */
export interface SceneArm {
  side: Side;
  attach?: LimbAttach;
  /** Joint angles of the arm (its own side's ids: `upperArm.L`, `forearm.L`, `hand.L`). */
  pose: Pose;
  item?: string;
  /** The item held turned half round its handle (`spunInHand`): a one-edged blade in a right hand. */
  spin?: boolean;
}

/** A garment in a scene with colours of its own (fields left out: the garment's), and a weave (data/garments/weaves.ts). */
export interface SceneGarment {
  id: string;
  colours: { base?: string; border?: string; motif?: string };
  weave?: string;
}

/** The nivi saree, its pallu and the breast band beneath, all in one set of colours (the saree in a weave, if given). */
const sareeIn = (colours: SceneGarment['colours'], weave?: string): SceneGarment[] =>
  ['kuchabandha', 'saree-nivi', 'saree-pallu'].map((id) => ({ id, colours, ...(weave && id !== 'kuchabandha' ? { weave } : {}) }));

/** The brothers' orange, the kaccha dhoti's, for an uttariya to match it. */
const DHOTI_ORANGE = GARMENT_MAP.get('dhoti-kaccha')!.look.base;

export interface SceneTrapping {
  id: string;
  colour?: string;
  metal?: ItemMetal;
}

export interface SceneFigure {
  name: string;
  /**
   * A character (characters.ts) whose look the figure takes (Phase 13.5): its
   * body, shape, hair, skin, worn items, garments, heads, size and arms; any
   * field the figure gives itself overrides the character's.
   */
  character?: string;
  /** Body model (`ubc-male`, `ubc-female`, or a creature's: `horse`); the character's when it names one. */
  body?: string;
  /** A creature's coat (`bay`, `grey`…); default: its species' default. Only for a creature body. */
  coat?: string;
  /** Built-in body type (bodyTypes.ts), when not the stock build. */
  type?: string;
  /** Face type (faceTypes.ts, Phase 13.7), on top of the body type. */
  faceType?: string;
  /** Slider values on top of the type (shapeParams.ts), e.g. a child's head and limbs. */
  shape?: Record<string, number>;
  /** The face varied (Phase 13.7, Vary) with this seed, last: so a crowd of one look is not cloned. */
  vary?: number;
  /** Pose preset id (for a creature, one of its poses: `horse-graze`). */
  pose: string;
  /** Use the pose left-right mirrored (its items swap hands too). */
  mirror?: boolean;
  at?: Vec3;
  turn?: number;
  scale?: number;
  /** Hair style asset; default: the body's default hair; `null`: none. */
  hair?: string | null;
  hairParams?: HairParams;
  /** Skin colour; default: the default skin (Sand). */
  skin?: SkinColour;
  /** Face expression; default: neutral. */
  face?: FaceExpression;
  /** Face and body colours (fields left out: as modelled). */
  colours?: Partial<BodyColours>;
  /** Garments worn, by catalogue id, innermost first (Roadmap 2, Phase 10); with colours of its own where given. */
  garments?: (string | SceneGarment)[];
  /** Items in the base hands, replacing what the pose holds; `null` empties the hand. */
  hands?: Partial<Record<Side, string | null>>;
  /**
   * Worn items (crowns, malas, the crescent moon): placed at their default
   * mount. A piece for an arm or leg goes on both sides when it is a pair,
   * else on the right; `id@joint` puts it on a joint of its mount
   * (`sarpa-valaya@forearm.L`). Extra arms wear the natural arm's jewellery
   * on their side, and extra heads the head's and neck's.
   */
  worn?: string[];
  /**
   * A creature's trappings (Phase 14): a catalogue id, or one dyed (`colour`, `#rrggbb`)
   * or in silver. Each must be made for the creature's species.
   */
  trappings?: (string | SceneTrapping)[];
  /**
   * Rides the creature figure at this index (Phase 14, task 9), sitting `seat`
   * (astride by default) in that way's pose (given `pose` is then ignored). `at` and
   * `turn` are then on the seat (a shift and a turn from sitting square), not on the floor.
   */
  rides?: number;
  seat?: RidingStyle;
  /** Settings for worn hair, by catalogue id: a beard's length, colour or curl (`{ 'beard-full': { length: 0.6 } }`). */
  wornHair?: Partial<Record<string, HairParams>>;
  arms?: SceneArm[];
  /**
   * Extra heads (Roadmap 2, Phase 11): `count` heads in all (the body's own
   * included), in a layout; each wears what the body's own head wears.
   */
  heads?: { layout: HeadLayout; count: number };
}

/** What a figure looks like, apart from its pose and place: a character's look (Phase 13.5), or a scene figure's. */
export type FigureLook = Omit<SceneFigure, 'name' | 'character' | 'body' | 'coat' | 'pose' | 'mirror' | 'at' | 'turn' | 'hands' | 'arms'> & { body: string };

/** A scene figure with its character's look filled in (`withCharacter`). */
export type ResolvedFigure = SceneFigure & { body: string };

/** A contact between two figures of the scene (indices into `figures`). */
export interface SceneLink {
  from: number;
  reach: LinkReach;
  to: number;
  goal: LinkGoal;
  gap?: number;
}

export type SceneKind = 'action' | 'gentle' | 'deity';

export interface SceneTemplate {
  id: string;
  name: string;
  description: string;
  kind: SceneKind;
  /** Iconographic scenes: what they are inspired by, with sources. Never presented as canonical. */
  inspiredBy?: { note: string; sources: string[] };
  /** Staged as this gallery piece (Roadmap 2): shown in the Gallery, not among the presets. */
  gallery?: string;
  figures: SceneFigure[];
  links?: SceneLink[];
  /** Items standing on their own in the scene (a ring of fire behind a dancer). */
  objects?: { assetId: string; at: Vec3; rotation?: Vec3; scale?: number }[];
  wind?: Wind;
  lighting?: LightingPresetId;
  /** Background colour (#rrggbb); default: the theme's own. A gallery piece always has one, so its images sit well on a light or a dark page. */
  background?: string;
  /** A bronze or stone murti instead of the figures as they are (Phase 9). */
  finish?: Finish;
  camera?: { position: Vec3; target: Vec3 };
  /** Staged on a set (Phase 15): its id, and any of its settings not the set's own (the hour, the sun). */
  set?: { id: string } & Partial<Omit<SceneSet, 'id'>>;
  /** Crowds of light copies of the scene's figures (Phase 15.9), which by index. */
  crowd?: SceneCrowd[];
}

/** A crowd in a scene template: as a project's (`CrowdGroup`), its figures by index, a seed and mirroring by default. */
export type SceneCrowd = Omit<CrowdGroup, 'id' | 'of' | 'seed' | 'mirror'> & { of: number[]; seed?: number; mirror?: boolean };

const breeze = (direction: number, strength = 0.3): Wind => ({ direction: ((direction % 360) + 360) % 360, strength });

/** Facing each other across X: the left figure faces +X, the right one −X. */
const FACE_RIGHT = 90;
const FACE_LEFT = -90;

const ITEM_STRIKE = (side: Side): LinkReach => ({ kind: 'item', side, point: 'strike' });
/**
 * An extra arm hung just behind the shoulder, unturned: its angles then mean
 * exactly what they mean on the base arm, so each one is solved like a base
 * arm towards its own target (the k-th sits a little further back).
 */
const BEHIND = (k = 0): LimbAttach => ({ parentJoint: 'spine3', offset: [-0.01, 0.01, -0.035 - 0.012 * k], rotation: [0, 0, 0], scale: 1 });

/**
 * Nataraja's back arms, as on the Cleveland bronze (1930.331): out to the sides, the elbows a little
 * below the shoulders, the forearms rising outward; the damaru and the flame at about chin height.
 * Solved in the app to the bronze's elbow and hand positions, measured in torso lengths.
 */
const NATARAJA_BACK_ARMS = [
  { side: 'R', attach: BEHIND(), pose: { 'upperArm.R': { x: -76.7, y: 0.5, z: -6.6 }, 'forearm.R': { x: -90, y: 74.7, z: 0 }, 'hand.R': { x: 45, y: -30, z: -40 } }, item: 'damaru' },
  { side: 'L', attach: BEHIND(), pose: { 'upperArm.L': { x: -69.7, y: -11.7, z: -23.5 }, 'forearm.L': { x: -90, y: 51, z: 0 }, 'hand.L': { x: 0, y: 35, z: -40 } }, item: 'agni' },
] satisfies SceneArm[];

/**
 * Apasmara, the dwarf of forgetfulness, under Nataraja's right foot (Roadmap 2, Phase 11): face down,
 * his head on Nataraja's right and his legs on the left, as the Amsumadbhedagama has it (Gopinatha
 * Rao, vol. 2, p. 225). His mid-back lies under the standing foot, which turns out along his spine,
 * as on the Cleveland bronze; Nataraja and his ring stand that much higher (`ON_APASMARA`).
 */
const ON_APASMARA = 0.2;
const APASMARA: SceneFigure = {
  name: 'Apasmara',
  body: 'ubc-male',
  type: 'dwarf',
  pose: 'deity.apasmara',
  at: [0, 0, 0.18],
  turn: -90,
  scale: 0.72,
  hair: 'hair-curly',
  hairParams: { length: 0.45, volume: 0.35 },
  // Looking up at the dancer, untroubled.
  face: { expression: 'serene', amount: 0.3 },
};
/** The standing foot on his back. */
const FOOT_ON_APASMARA = (nataraja: number, apasmara: number): SceneLink => ({
  from: nataraja,
  reach: { kind: 'sole', side: 'R' },
  to: apasmara,
  goal: { kind: 'skin', joint: 'spine2', dir: [0, 0, -1] },
});

/**
 * Ravana's other eighteen arms, a fan of spokes round each shoulder, each with a weapon (targets in
 * `ravanaArms.ts`, solved on his build and stance). Each hangs a little further behind the last.
 */
export const RAVANA_ARMS: SceneArm[] = (() => {
  const k = { L: 0, R: 0 };
  return RAVANA_ARM_POSES.map((a, i) => ({ side: a.side, attach: BEHIND(k[a.side]++), pose: a.pose, item: a.item, ...(RAVANA_FAN[i]?.spin ? { spin: true } : {}) }));
})();

/** Where each of Ravana's arms hangs, from its shoulder (figure space at rest, as for a left arm): for the weapons' check. */
export const RAVANA_ARM_OFFSETS = RAVANA_ARMS.map((a) => a.attach!.offset);

/**
 * Durga's other eight arms (Phase 14.5), a fan round each shoulder from above the head to the waist,
 * each with a weapon (targets in `durgaArms.ts`, solved on her build and stance).
 */
export const DURGA_ARMS: SceneArm[] = (() => {
  const k = { L: 0, R: 0 };
  return DURGA_ARM_POSES.map((a, i) => ({ side: a.side, attach: BEHIND(k[a.side]++), pose: a.pose, item: a.item, ...(DURGA_FAN[i]?.spin ? { spin: true } : {}) }));
})();

/** Where each of Durga's arms hangs, from its shoulder (as for a left arm): for the weapons' check. */
export const DURGA_ARM_OFFSETS = DURGA_ARMS.map((a) => a.attach!.offset);

/** The pandal stage's height (m; `pandal-stage` in pandalBuilders.ts): the figures on it stand this much higher. */
const PANDAL_STAGE = 0.3;
const DASHATALA_VALUES = ICONOGRAPHIC_MAP.get('dashatala')!.values;

const SHYAMA = ICONIC_SKINS.find((s) => s.id === 'shyama')!;

export const SCENE_TEMPLATES: readonly SceneTemplate[] = [
  {
    id: 'single.swordsman',
    name: 'Swordsman on guard',
    description: 'A swordsman in a low guard, the point raised, his hair caught by the wind.',
    kind: 'action',
    figures: [{ name: 'Swordsman', body: 'ubc-male', pose: 'action.sword-guard', hair: 'hair-long', turn: 30 }],
    wind: breeze(-60, 0.35),
    camera: { position: [-0.45, 1.5, 3.9], target: [-0.1, 1.12, 0] },
  },
  {
    // Phase 10 spike: the first garment, for a go or no-go on the clothing engine.
    id: 'study.rama-dhoti',
    name: 'Rama in dhoti and uttariya (clothing study)',
    description: 'An orange dhoti worn kaccha-style, its fan of pleats in front and its end tucked at the back; a yellow uttariya over the left shoulder, knotted at the right hip.',
    kind: 'deity',
    figures: [{ name: 'Rama', body: 'ubc-male', pose: 'basic.relaxed-standing', hair: 'hair-jata', skin: { mode: 'custom', rgb: '#3e3846' }, face: { expression: 'serene', amount: 0.3 }, garments: ['dhoti-kaccha', 'uttariya'] }],
    inspiredBy: {
      note: 'Rama as a forest dweller: dark (śyāma) skin and matted hair. The orange dhoti follows popular painting; in Valmiki he wears bark cloth in exile.',
      sources: [
        'Valmiki, Ramayana, Sundara Kanda 35.16: śyāmaṃ varṇam samāśritaḥ, a dark complexion',
        'Valmiki, Ramayana, Bala Kanda 1.1.9–11: broad shoulders, long arms, a full chest, limbs in proportion',
      ],
    },
  },
  {
    id: 'study.ravana-dress',
    name: "Ravana's dress (clothing study)",
    description: 'A dhoti of yellow silk with a broad gold border, and a white silk sash at the hips with its ends at the left side.',
    kind: 'deity',
    figures: [{ name: 'Ravana', body: 'ubc-male', pose: 'basic.relaxed-standing', skin: { mode: 'custom', rgb: '#2e2c3a' }, garments: ['dhoti-silk', 'sash-hips'] }],
    inspiredBy: {
      note: 'Ravana as Valmiki describes him: dark as a rain cloud, in gold-coloured and yellow garments and white silk.',
      sources: [
        'Valmiki, Ramayana, Sundara Kanda 10.7: jīmūtasaṃkāśaṃ, like a dark rain cloud',
        'Valmiki, Ramayana, Sundara Kanda 10.26–27 and 49.4: gold-coloured and yellow garments, white silk',
      ],
    },
  },
  {
    // Phase 11: the character kit's many heads, tried against effigies and Pahari pages.
    id: 'study.ten-heads',
    name: 'Ten heads in a row (character study)',
    description: 'Ravana as Dashagriva: ten crowned heads in one row on the shoulders, each on its own neck, the outer ones a little lower and turned outward.',
    kind: 'deity',
    figures: [
      {
        name: 'Ravana',
        body: 'ubc-male',
        type: 'muscular',
        pose: 'basic.neutral-standing',
        hair: null,
        worn: ['kirita-mukuta', 'makara-kundala', 'kantha', 'haar-layered', 'keyura', 'kankana', 'udarabandha', 'nupura'],
        skin: { mode: 'custom', rgb: '#2e2c3a' },
        face: { expression: 'fierce', amount: 0.35 },
        heads: { layout: 'row', count: 10 },
        garments: ['dhoti-silk', 'sash-hips'],
      },
    ],
    camera: { position: [0, 1.55, 2.6], target: [0, 1.45, 0] },
    inspiredBy: {
      note: 'Valmiki calls him daśagrīva, ten-necked: one row of ten equal heads, none larger than the rest. The row follows Dussehra effigies and Pahari paintings.',
      sources: [
        'Valmiki, Ramayana, Aranya Kanda 32.8: viṃśadbhujaṃ daśagrīvaṃ, twenty arms and ten necks',
        'Valmiki, Ramayana, Sundara Kanda 49.2: a great gold crown hung with pearls',
      ],
    },
  },
  {
    id: 'study.girdle',
    name: 'Dhoti and girdle (clothing study)',
    description: 'A yellow silk dhoti with a red girdle on the hips, dipping in front, a loop of cloth hanging on each thigh.',
    kind: 'gentle',
    figures: [{ name: 'Dancer', body: 'ubc-female', pose: 'basic.relaxed-standing', hair: 'hair-braid', garments: ['dhoti-silk', 'kati-bandha'] }],
  },
  {
    // Phase 13: the full drape, a wrapped cloth and a gathered skirt.
    id: 'study.veshti',
    name: 'Veshti to the ankles (clothing study)',
    description: 'A cream cotton veshti with a gold border, wrapped round the waist with its end over itself and falling to the ankles, the edge at the front left. It opens at the front when the legs part.',
    kind: 'gentle',
    figures: [{ name: 'Man', body: 'ubc-male', pose: 'basic.relaxed-standing', garments: ['veshti'] }],
  },
  {
    id: 'study.dhoti-drape',
    name: 'Kaccha dhoti draped as one cloth (clothing study)',
    description: 'An orange dhoti draped as one cloth, its middle passed between the legs: it goes round each leg and spans between them in a wide stance, with a fan of pleats in front.',
    kind: 'gentle',
    figures: [{ name: 'Man', body: 'ubc-male', pose: 'martial.horse-stance', hair: 'hair-short', skin: { mode: 'custom', rgb: '#3e3846' }, garments: ['dhoti-draped', 'uttariya'] }],
  },
  {
    id: 'study.skins',
    name: 'Hides and bark (clothing study)',
    description: 'Shiva in a tiger skin, its forepaws hanging in front; a sage with a deer skin over his shoulder; Rama in exile in bark cloth.',
    kind: 'deity',
    figures: [
      { name: 'Shiva', body: 'ubc-male', pose: 'basic.relaxed-standing', at: [-0.9, 0, 0.1], turn: 12, hair: 'hair-jata', skin: { mode: 'custom', rgb: '#9aa3b0' }, worn: ['crescent-moon', 'rudraksha-mala'], garments: ['tiger-skin'] },
      { name: 'Sage', body: 'ubc-male', type: 'elder', pose: 'basic.neutral-standing', hair: 'hair-jata', hairParams: { colour: '#d8d4cf' }, worn: ['beard-full', 'yajnopavita'], wornHair: { 'beard-full': { colour: '#d8d4cf', length: 0.8 } }, garments: ['veshti', 'deer-skin'] },
      { name: 'Rama', body: 'ubc-male', pose: 'basic.relaxed-standing', mirror: true, at: [0.9, 0, 0.1], turn: -12, hair: 'hair-jata', skin: { mode: 'custom', rgb: '#3e3846' }, garments: ['valkala', 'valkala-uttariya'] },
    ],
    camera: { position: [0, 1.3, 4.6], target: [0, 0.95, 0] },
    inspiredBy: {
      note: "Rama's bark cloth is Valmiki's. Shiva's tiger skin and the sage's deer skin follow his images and the sages' dress.",
      sources: ['Valmiki, Ramayana, Ayodhya Kanda 37: Kaikeyi brings the bark garments, and Rama and Lakshmana put them on before the court'],
    },
  },
  {
    // Phase 13.5: the characters, by class (data/characters/characters.ts).
    id: 'study.vanaras',
    name: 'Vanaras (character study)',
    description: 'Vali, Hanuman and Sugriva with monkeys’ faces, fur and tails, their arms reaching to the knees, in the fighter’s kacha. Vali and Sugriva are alike in everything but the flowering garland Sugriva wears; Hanuman stands taller.',
    kind: 'deity',
    camera: { position: [0, 1.45, 4.6], target: [0, 1.05, 0] },
    inspiredBy: {
      note: 'Hanuman’s face is reddish, like the sun at twilight, his eyes tawny. Vali and Sugriva were so alike that Rama could not tell them apart until Sugriva wore a garland.',
      sources: [
        'Valmiki, Ramayana, Sundara Kanda 1: Hanuman’s face, red like the twilight sun, and his tawny eyes',
        'Valmiki, Ramayana, Kishkindha Kanda 12: the brothers look alike; a flowering creeper is hung on Sugriva’s neck',
      ],
    },
    figures: [
      { name: 'Vali', character: 'vali', pose: 'basic.relaxed-standing', at: [-1.05, 0, 0.1], turn: 15 },
      { name: 'Hanuman', character: 'hanuman', pose: 'basic.relaxed-standing', at: [0, 0, -0.1] },
      { name: 'Sugriva', character: 'sugriva-garland', pose: 'basic.relaxed-standing', mirror: true, at: [1.05, 0, 0.1], turn: -15 },
    ],
  },
  {
    id: 'study.vanaras-men',
    name: 'Vanaras as men (character study)',
    description: 'The other reading: Hanuman and Sugriva as men of the forest in monkey masks, jewelled tails worn as ornaments; and Hanuman as he first comes to Rama, a mendicant with a man’s face and a vanara’s build.',
    kind: 'deity',
    camera: { position: [0, 1.45, 4.6], target: [0, 1.05, 0] },
    inspiredBy: {
      note: 'The masks follow the reading that takes the vanaras as men; it is an experiment, not Valmiki’s description. The mendicant is Valmiki’s.',
      sources: ['Valmiki, Ramayana, Kishkindha Kanda 3: Hanuman puts aside his monkey form and comes to the brothers as a mendicant (bhikṣu)'],
    },
    figures: [
      { name: 'Hanuman (masked)', character: 'hanuman-masked', pose: 'basic.relaxed-standing', at: [-1.05, 0, 0.1], turn: 15 },
      { name: 'Hanuman (mendicant)', character: 'hanuman-mendicant', pose: 'basic.neutral-standing', at: [0, 0, -0.1] },
      { name: 'Sugriva (masked)', character: 'sugriva-masked', pose: 'basic.relaxed-standing', mirror: true, at: [1.05, 0, 0.1], turn: -15 },
    ],
  },
  {
    id: 'study.rakshasas',
    name: 'Rakshasas of many forms (character study)',
    description: 'Three of the rakshasas Hanuman sees in Lanka: one very tall and lean, one short and pot-bellied, one misshapen, heavy-browed and long-armed.',
    kind: 'deity',
    camera: { position: [0, 1.5, 5], target: [0, 1.05, 0] },
    inspiredBy: {
      note: 'Valmiki’s rakshasas are of every form, some deformed and some handsome; these three are this app’s reading of the list.',
      sources: ['Valmiki, Ramayana, Sundara Kanda 4.15–19: Hanuman sees rakshasas very tall and very short, lean and pot-bellied, misshapen and handsome'],
    },
    figures: [
      { name: 'Tall rakshasa', character: 'rakshasa-tall', pose: 'basic.relaxed-standing', at: [-1.1, 0, 0.1], turn: 15 },
      { name: 'Pot-bellied rakshasa', character: 'rakshasa-pot-bellied', pose: 'basic.neutral-standing', at: [0, 0, 0.2] },
      { name: 'Misshapen rakshasa', character: 'rakshasa-misshapen', pose: 'basic.relaxed-standing', mirror: true, at: [1.15, 0, 0.1], turn: -15 },
    ],
  },
  {
    id: 'study.lanka',
    name: 'Ravana’s family (character study)',
    description: 'Ravana in yellow silk with his ten crowned heads, his giant brother Kumbhakarna, twice a man’s height, and their sister Shurpanakha.',
    kind: 'deity',
    camera: { position: [0, 2.1, 7.4], target: [0, 1.6, 0] },
    inspiredBy: {
      note: 'Ravana’s yellow silk and crown are Valmiki’s, as is Shurpanakha set against Rama. Kumbhakarna’s height here is this app’s choice; Valmiki makes him as huge as a mountain.',
      sources: [
        'Valmiki, Ramayana, Sundara Kanda 10 and 49: Ravana’s gold-coloured and yellow garments, his crown and jewels',
        'Valmiki, Ramayana, Aranya Kanda 17.9–10: Shurpanakha pot-bellied, misshapen-eyed, copper-haired',
        'Valmiki, Ramayana, Yuddha Kanda: Kumbhakarna woken for the war',
      ],
    },
    figures: [
      { name: 'Shurpanakha', character: 'shurpanakha', pose: 'basic.relaxed-standing', at: [-1.35, 0, 0.3], turn: 15 },
      { name: 'Ravana', character: 'ravana-court', pose: 'basic.neutral-standing', at: [0, 0, 0] },
      { name: 'Kumbhakarna', character: 'kumbhakarna', pose: 'basic.relaxed-standing', mirror: true, at: [1.7, 0, -0.3], turn: -15 },
    ],
  },
  {
    id: 'study.shurpanakha',
    name: 'Shurpanakha’s three forms (character study)',
    description: 'Ravana’s sister three ways: the lovely form the later tellings have her take to come to Rama; the rakshasi as Valmiki describes her; and after Lakshmana’s sword, her nose and ears cut off.',
    kind: 'deity',
    camera: { position: [0, 1.45, 4.6], target: [0, 1.05, 0] },
    inspiredBy: {
      note: 'Valmiki has her come to Rama in her own form; Tulsidas and Kamban have her take a lovely one. The wounds are Valmiki’s.',
      sources: [
        'Tulsidas, Ramcharitmanas, Aranya Kanda: rucira rūpa dhari, taking a charming form',
        'Kamban, Ramavataram, Aranya Kandam, the Surpanakai padalam',
        'Valmiki, Ramayana, Aranya Kanda 17.9–10: pot-bellied, misshapen-eyed, copper-haired',
        'Valmiki, Ramayana, Aranya Kanda 18: Lakshmana cuts off her ears and nose',
      ],
    },
    figures: [
      { name: 'Shurpanakha, the lovely form', character: 'shurpanakha-beautiful', pose: 'basic.relaxed-standing', at: [-1.05, 0, 0.1], turn: 15 },
      { name: 'Shurpanakha', character: 'shurpanakha', pose: 'basic.relaxed-standing', at: [0, 0, -0.1] },
      { name: 'Shurpanakha, nose and ears cut', character: 'shurpanakha-cut', pose: 'basic.relaxed-standing', mirror: true, at: [1.05, 0, 0.1], turn: -15 },
    ],
  },
  {
    id: 'study.devas',
    name: 'Devas (character study)',
    description: 'Indra and a devi on the daśatāla canon, beside a man for scale: the gods stand taller, with longer limbs and smaller heads in proportion.',
    kind: 'deity',
    camera: { position: [0, 1.5, 4.8], target: [0, 1.05, 0] },
    inspiredBy: {
      note: 'The ten-tāla canon is the Śilpa texts’ for the principal gods; how much larger the devas stand than men is this app’s choice.',
      sources: ['T. A. Gopinatha Rao, Elements of Hindu Iconography, vol. 1 part 1 (1914), Appendix B “Tālamāna”'],
    },
    figures: [
      { name: 'Indra', character: 'indra', pose: 'basic.relaxed-standing', at: [-1.0, 0, 0], turn: 12 },
      { name: 'Man', body: 'ubc-male', pose: 'basic.neutral-standing', at: [0, 0, 0.25], hair: 'hair-short', garments: ['veshti'] },
      { name: 'Devi', character: 'devi', pose: 'basic.relaxed-standing', mirror: true, at: [1.0, 0, 0], turn: -12 },
    ],
  },
  {
    id: 'study.lehenga',
    name: 'Lehenga (clothing study)',
    description: 'A red silk lehenga gathered at the waist into deep folds, flaring to the feet, with a broad gold border; worn with a gold silk blouse.',
    kind: 'gentle',
    figures: [{ name: 'Woman', body: 'ubc-female', pose: 'basic.relaxed-standing', hair: 'hair-braid', garments: ['choli', 'lehenga'] }],
  },
  {
    id: 'study.saree',
    name: 'Nivi saree (clothing study)',
    description: 'A red silk saree with a gold border: pleats tucked in at the front, the pallu across the breast and over the left shoulder, a gold silk blouse beneath.',
    kind: 'gentle',
    figures: [{ name: 'Woman', body: 'ubc-female', pose: 'basic.relaxed-standing', hair: 'hair-braid', garments: ['choli', 'saree-nivi', 'saree-pallu'] }],
  },
  {
    id: 'study.weaves',
    name: 'Seven saree weaves (clothing study)',
    description:
      'The nivi saree in seven weaves, each over a gold silk blouse, from the left: Kanjeevaram (a temple border on green), Banarasi (a gold net), Paithani (a green border on purple), Patola (double ikat), Bandhani (tie-dyed dots), Kasavu (cream with gold) and Bengal tant (a striped red border). Each pallu falls down the back in its own woven end.',
    kind: 'gentle',
    figures: [
      ['Kanjeevaram', 'kanjeevaram', 'hair-bun', 'basic.relaxed-standing', false],
      ['Banarasi', 'banarasi', 'hair-braid', 'basic.neutral-standing', false],
      ['Paithani', 'paithani', 'hair-long', 'basic.relaxed-standing', true],
      ['Patola', 'patola', 'hair-braid', 'basic.neutral-standing', false],
      ['Bandhani', 'bandhani', 'hair-long', 'basic.relaxed-standing', false],
      ['Kasavu', 'kasavu', 'hair-bun', 'basic.neutral-standing', false],
      ['Bengal tant', 'bengal-tant', 'hair-braid', 'basic.relaxed-standing', true],
    ].map(([name, weave, hair, pose, mirror], k) => ({
      name: name as string,
      body: 'ubc-female',
      type: 'soft',
      pose: pose as string,
      ...(mirror ? { mirror: true } : {}),
      // In a shallow arc, each turned a little towards the middle.
      at: [(k - 3) * 0.78, 0, -0.06 * Math.abs(k - 3)] as Vec3,
      turn: -(k - 3) * 5,
      hair: hair as string,
      garments: ['choli', ...['saree-nivi', 'saree-pallu'].map((id) => ({ id, colours: {}, weave: weave as string }))],
    })),
    camera: { position: [0, 1.3, 7.8], target: [0, 0.95, 0] },
  },
  {
    id: 'study.sarees',
    name: 'Sita, Lakshmi and Parvati in sarees (clothing study)',
    description: 'The nivi saree in three colours: Sita in yellow silk with a red border, Lakshmi in red silk with gold, Parvati in green silk with gold.',
    kind: 'deity',
    figures: [
      // The goddesses in the Soft build (your request, 27 Dec).
      { name: 'Sita', body: 'ubc-female', type: 'soft', faceType: 'regal', pose: 'basic.relaxed-standing', at: [-0.85, 0, 0.1], turn: 12, hair: 'hair-braid', garments: sareeIn({ base: '#e3ad26', border: '#a3161c', motif: '#a3161c' }) },
      { name: 'Lakshmi', body: 'ubc-female', type: 'soft', faceType: 'motherly', pose: 'basic.neutral-standing', hair: 'hair-bun', garments: sareeIn({ base: '#a3161c', border: '#d8a23c', motif: '#d8a23c' }) },
      { name: 'Parvati', body: 'ubc-female', type: 'soft', faceType: 'cute', pose: 'basic.relaxed-standing', mirror: true, at: [0.85, 0, 0.1], turn: -12, hair: 'hair-long', garments: sareeIn({ base: '#1d6a3c', border: '#d8a23c', motif: '#d8a23c' }) },
    ],
    camera: { position: [0, 1.25, 4.4], target: [0, 0.95, 0] },
    inspiredBy: {
      note: "Sita's yellow silk is Valmiki's. Lakshmi's red and gold, and Parvati's green, follow how they are commonly painted; they are a choice of this study, not scripture.",
      sources: [
        'Valmiki, Ramayana, Aranya Kanda 52: her yellow silk streams in the wind as Ravana carries her off',
        'Valmiki, Ramayana, Sundara Kanda 15: Hanuman finds her in a soiled robe of yellow silk',
      ],
    },
  },
  {
    id: 'single.archer',
    name: 'Archer at full draw',
    description: 'An archer side-on to the target, the string drawn to the cheek, a braid swinging in the breeze.',
    kind: 'action',
    figures: [{ name: 'Archer', body: 'ubc-female', pose: 'action.bow-draw', hair: 'hair-braid', turn: 60 }],
    wind: breeze(-90, 0.3),
  },
  {
    id: 'single.leap',
    name: 'Leaping strike',
    description: 'In mid-air, the sword raised high behind the head for a downward cut.',
    kind: 'action',
    figures: [{ name: 'Warrior', body: 'ubc-male', pose: 'action.leaping-strike', hair: 'hair-long', turn: 40 }],
    wind: breeze(-120, 0.25),
    camera: { position: [1.5, 1.75, 4.6], target: [0, 1.3, 0] },
  },
  {
    id: 'single.trishul',
    name: 'Trishul at the ready',
    description: 'Both hands on the trishul, its prongs raised, feet set wide.',
    kind: 'action',
    figures: [{ name: 'Warrior', body: 'ubc-female', pose: 'action.two-handed-ready', hair: 'hair-ponytail', turn: 20 }],
    wind: breeze(-90, 0.2),
  },
  {
    id: 'single.mace',
    name: 'Mace swing',
    description: 'Both hands on the gada, swung across the body at shoulder height.',
    kind: 'action',
    figures: [{ name: 'Warrior', body: 'ubc-male', type: 'muscular', pose: 'action.mace-swing', turn: 20 }],
  },
  {
    id: 'single.nataraja',
    name: 'Nataraja-inspired dance',
    description: 'Four arms, matted locks flying, the right hand saying "fear not", the damaru and the flame behind, the dwarf Apasmara under his foot, framed by a ring of fire.',
    kind: 'deity',
    gallery: 'nataraja',
    inspiredBy: pieceCredit('nataraja'),
    figures: [
      {
        name: 'Nataraja',
        body: 'ubc-male',
        pose: 'deity.nataraja',
        // The head and the standing foot on the ring's centre line, as on the bronzes (the sway puts the
        // pelvis to his left of it).
        at: [0.13, ON_APASMARA, 0],
        hair: 'hair-jata',
        worn: ['crescent-moon'],
        // The bronzes' calm face over the dance: eyes lowered, a faint smile.
        face: { expression: 'serene', amount: 0.5 },
        arms: NATARAJA_BACK_ARMS,
      },
      APASMARA,
    ],
    links: [FOOT_ON_APASMARA(0, 1)],
    objects: [{ assetId: 'prabha', at: [0, 1.05 + ON_APASMARA, -0.2] }],
    wind: breeze(90, 0.45),
    // Cast in bronze, as the Chola Natarajas are: the figure, its hair, the damaru, the flame and the ring.
    finish: 'bronze',
    // A bronze in a dark sanctum: near black, so the metal's light carries the figure.
    background: '#141210',
    // Square on and far enough back for the whole ring of fire, with room around it.
    camera: { position: [0, 1.4, 5], target: [0, 1, 0] },
  },

  // ---- action: two and three figures ----------------------------------------------------
  {
    id: 'duel.swords',
    name: 'Sword duel',
    description: 'Sword against sword and shield: the attacker’s blade meets the raised shield.',
    kind: 'action',
    figures: [
      { name: 'Attacker', body: 'ubc-male', pose: 'action.sword-guard', at: [-0.72, 0, 0], turn: FACE_RIGHT, hair: 'hair-long' },
      { name: 'Defender', body: 'ubc-female', pose: 'action.shield-block', at: [0.72, 0, 0], turn: FACE_LEFT, hair: 'hair-ponytail' },
    ],
    links: [{ from: 0, reach: ITEM_STRIKE('R'), to: 1, goal: { kind: 'item', side: 'L', point: 'face' } }],
    wind: breeze(0, 0.25),
    camera: { position: [0.9, 1.5, 4.4], target: [0, 1, 0] },
  },
  {
    id: 'duel.leaping',
    name: 'Duel: leaping strike',
    description: 'One warrior comes down out of a leap, sword first; the other takes the blow on a shield raised overhead.',
    kind: 'action',
    figures: [
      { name: 'Attacker', body: 'ubc-male', pose: 'action.leaping-blow', at: [-0.75, 0, 0], turn: FACE_RIGHT, hair: 'hair-long', worn: ['rudraksha-mala'] },
      { name: 'Defender', body: 'ubc-female', pose: 'action.shield-high', at: [0.55, 0, 0], turn: FACE_LEFT, hair: 'hair-braid' },
    ],
    links: [{ from: 0, reach: ITEM_STRIKE('R'), to: 1, goal: { kind: 'item', side: 'L', point: 'face' } }],
    wind: breeze(0, 0.3),
    camera: { position: [0.8, 1.5, 4.6], target: [0, 1.05, 0] },
  },
  {
    id: 'battle.archer-spearman',
    name: 'Archer and spearman',
    description: 'A kneeling archer takes aim at a spearman charging in.',
    kind: 'action',
    figures: [
      { name: 'Archer', body: 'ubc-female', pose: 'action.kneeling-archer', at: [-1.5, 0, 0], turn: FACE_RIGHT, hair: 'hair-ponytail' },
      { name: 'Spearman', body: 'ubc-male', pose: 'action.thrust', at: [1.3, 0, 0.3], turn: -100, hair: 'hair-short' },
    ],
    wind: breeze(-90, 0.3),
    camera: { position: [0, 1.4, 5.4], target: [0, 0.85, 0] },
  },
  {
    id: 'battle.three-way',
    name: 'Three-way fight',
    description: 'A flying kick lands on a fighter thrown back by it, while a third swings a mace in from the side.',
    kind: 'action',
    figures: [
      { name: 'Kicker', body: 'ubc-male', pose: 'action.flying-kick', at: [-0.57, 0, -0.13], turn: FACE_RIGHT, hair: 'hair-short' },
      { name: 'Struck', body: 'ubc-male', type: 'heavy', pose: 'action.recoil', at: [0.3, 0, 0], turn: FACE_LEFT, hair: 'hair-curly' },
      { name: 'Mace bearer', body: 'ubc-female', pose: 'action.mace-swing', at: [1.1, 0, -1.1], turn: -140, hair: 'hair-bun' },
    ],
    links: [{ from: 0, reach: { kind: 'sole', side: 'R' }, to: 1, goal: { kind: 'skin', joint: 'spine3', dir: [0, 0, 1] } }],
    wind: breeze(90, 0.25),
    camera: { position: [0.4, 1.6, 5.4], target: [0.1, 0.95, -0.3] },
  },
  {
    id: 'battle.one-against-two',
    name: 'One against two',
    description: 'A trishul bearer turns to block a mace raised overhead, the shaft held level in both hands, while a spear thrusts at her back.',
    kind: 'action',
    figures: [
      { name: 'Hero', body: 'ubc-female', pose: 'action.staff-block', turn: -95, hair: 'hair-long', worn: ['headband'] },
      { name: 'Mace', body: 'ubc-male', type: 'muscular', pose: 'action.overhead-swing', at: [-1.35, 0, -0.3], turn: 75, hair: 'hair-short' },
      { name: 'Spear', body: 'ubc-male', pose: 'action.thrust', at: [1.45, 0, 0.2], turn: -100, hair: 'hair-wild' },
    ],
    wind: breeze(0, 0.25),
    camera: { position: [-3.6, 1.9, 4.9], target: [-0.45, 1.2, -0.1] },
  },
  // Five-figure battles (post-roadmap review #16): laptops hold five figures added by hand.
  {
    id: 'battle.melee',
    name: 'The melee',
    description: 'Two fights at once: in front, a sword meets a raised shield; behind, a flying kick throws a fighter back, while a kneeling archer takes aim across the field.',
    kind: 'action',
    figures: [
      { name: 'Swordsman', body: 'ubc-male', pose: 'action.sword-guard', at: [-0.72, 0, 0.5], turn: FACE_RIGHT, hair: 'hair-long' },
      { name: 'Shield', body: 'ubc-female', pose: 'action.shield-block', at: [0.72, 0, 0.5], turn: FACE_LEFT, hair: 'hair-ponytail' },
      { name: 'Kicker', body: 'ubc-male', pose: 'action.flying-kick', at: [2.75, 0, -1.5], turn: FACE_LEFT, hair: 'hair-short' },
      { name: 'Struck', body: 'ubc-male', type: 'heavy', pose: 'action.recoil', at: [1.88, 0, -1.63], turn: FACE_RIGHT, hair: 'hair-curly' },
      { name: 'Archer', body: 'ubc-female', pose: 'action.kneeling-archer', at: [-2.4, 0, -1.2], turn: 95, hair: 'hair-braid' },
    ],
    links: [
      { from: 0, reach: ITEM_STRIKE('R'), to: 1, goal: { kind: 'item', side: 'L', point: 'face' } },
      { from: 2, reach: { kind: 'sole', side: 'R' }, to: 3, goal: { kind: 'skin', joint: 'spine3', dir: [0, 0, 1] } },
    ],
    wind: breeze(0, 0.25),
    camera: { position: [0.45, 2.1, 7.6], target: [0.15, 0.95, -0.55] },
  },
  {
    id: 'battle.one-against-four',
    name: 'One against four',
    description: 'Surrounded: a trishul bearer blocks a mace raised overhead with the shaft held level, as a spear thrusts at her back, a swordsman closes in and an archer draws on her from the rear.',
    kind: 'action',
    figures: [
      { name: 'Hero', body: 'ubc-female', pose: 'action.staff-block', turn: -95, hair: 'hair-long', worn: ['headband'] },
      { name: 'Mace', body: 'ubc-male', type: 'muscular', pose: 'action.overhead-swing', at: [-1.35, 0, -0.3], turn: 75, hair: 'hair-short' },
      { name: 'Spear', body: 'ubc-male', pose: 'action.thrust', at: [1.45, 0, 0.2], turn: -100, hair: 'hair-wild' },
      { name: 'Sword', body: 'ubc-male', type: 'athletic', pose: 'action.sword-guard', at: [0.35, 0, -1.5], turn: -14, hair: 'hair-tousled' },
      { name: 'Archer', body: 'ubc-female', pose: 'action.kneeling-archer', at: [-2.25, 0, -2.2], turn: 46, hair: 'hair-ponytail' },
    ],
    wind: breeze(0, 0.25),
    camera: { position: [-3.9, 2.2, 5.6], target: [-0.3, 1.0, -0.6] },
  },
  {
    id: 'battle.victory',
    name: 'Victory over a fallen foe',
    description: 'The victor stands with one foot on the fallen foe’s chest, the trishul raised high.',
    kind: 'action',
    figures: [
      { name: 'Victor', body: 'ubc-male', type: 'athletic', pose: 'action.victory', at: [0.66, 0, 0.47], hair: 'hair-long' },
      { name: 'Fallen', body: 'ubc-male', pose: 'action.fallen', at: [0.55, 0, 0.75], turn: 90 },
    ],
    links: [{ from: 0, reach: { kind: 'sole', side: 'R' }, to: 1, goal: { kind: 'skin', joint: 'spine2', dir: [0, 0, 1] } }],
    wind: breeze(-90, 0.3),
    camera: { position: [2.8, 1.95, 6.2], target: [0.35, 1.35, 0.5] },
  },

  // ---- iconography (inspired by; with sources) ------------------------------------------
  {
    id: 'battle.lanka-field',
    name: 'Trees and rocks before Lanka',
    description: 'On the field before Lanka the vanaras fight as Valmiki tells it, with what they tear from the earth: Nila with a great sal raised overhead, Hanuman raising a mountain’s peak, a vanara hurling a boulder, Angada throwing a stone; against them rakshasas with the spiked shataghni, a mace and a shield.',
    kind: 'action',
    set: { id: 'lanka-field' },
    camera: { position: [0.4, 2.3, 10.5], target: [-0.4, 1.4, 0] },
    inspiredBy: {
      note: 'Who holds which is this app’s staging; the weapons are Valmiki’s. How a rock or a tree is held is not in the text.',
      sources: [
        'Valmiki, Ramayana, Yuddha Kanda 52: Hanuman hurls a mountain peak on Dhumraksha',
        'Valmiki, Ramayana, Yuddha Kanda 56: Hanuman whirls aśvakarṇa trees against Akampana',
        'Valmiki, Ramayana, Yuddha Kanda 58: Nila hurls a sāla tree and a rock at Prahasta',
        'Valmiki, Ramayana, Yuddha Kanda 3.13: the śataghnīs on Lanka’s walls',
      ],
    },
    figures: [
      // The tree raised across the back, its roots to the left, its crown behind the fight.
      { name: 'Nila', character: 'vanara-grey', pose: 'action.tree-overhead', at: [-3.4, 0, -4.6], turn: 40, face: { expression: 'fierce', amount: 0.5 } },
      { name: 'Hanuman', character: 'hanuman', pose: 'action.peak-overhead', at: [-1.2, 0, -1.8], turn: FACE_RIGHT, face: { expression: 'fierce', amount: 0.6 } },
      { name: 'Vanara', character: 'vanara', pose: 'action.boulder-hurl', at: [-3.4, 0, 0.9], turn: 75, face: { expression: 'fierce', amount: 0.5 } },
      { name: 'Angada', character: 'angada', pose: 'action.stone-throw', at: [-1.8, 0, 2.2], turn: 100, face: { expression: 'fierce', amount: 0.4 } },
      { name: 'Tall rakshasa', character: 'rakshasa-tall', pose: 'action.shataghni-raised', at: [2.4, 0, -0.6], turn: FACE_LEFT, face: { expression: 'fierce', amount: 0.5 } },
      { name: 'Pot-bellied rakshasa', character: 'rakshasa-pot-bellied', pose: 'action.mace-swing', at: [1.7, 0, 1.3], turn: -105, face: { expression: 'fierce', amount: 0.5 } },
      { name: 'Misshapen rakshasa', character: 'rakshasa-misshapen', pose: 'action.shield-block', at: [3.3, 0, 1.0], turn: -75, face: { expression: 'fierce', amount: 0.4 } },
    ],
  },
  {
    id: 'deity.lanka-sortie',
    name: 'The sortie at Lanka’s gates',
    description: 'Ravana’s army pours out of Lanka’s golden gate to meet the vanaras who have stormed the walls: rakshasas with a mace, a spear, a harpoon, an axe and a shataghni; vanaras with a mountain’s peak, a great sal, boulders and stones, one flung through the air onto a rakshasa, nails and teeth first; the two hosts behind them.',
    kind: 'deity',
    set: { id: 'lanka-gates' },
    inspiredBy: {
      note: 'The weapons on both sides are Valmiki’s (Yuddha Kanda 42.41, 42.43); who fights whom, where they stand and how a rock or a tree is held are this app’s staging. Valmiki names no hour for the sortie.',
      sources: [
        'Valmiki, Ramayana, Yuddha Kanda 42.12: the vanara generals lift mountain peaks and huge rocks and uproot trees',
        'Valmiki, Ramayana, Yuddha Kanda 42.33–36: kettle-drums and conches; the rakshasas rush out of the gates',
        'Valmiki, Ramayana, Yuddha Kanda 42.41: the rakshasas strike with flaming maces, spears, harpoons and axes',
        'Valmiki, Ramayana, Yuddha Kanda 42.43: the vanaras strike back with trees, mountain-tops, nails and teeth',
        'Valmiki, Ramayana, Yuddha Kanda 52, 58: Hanuman’s mountain peak; Nila’s sal tree',
        'Valmiki, Ramayana, Yuddha Kanda 3.11–18: Lanka’s gates, its golden rampart set with gems, its moats and bridges',
      ],
    },
    figures: [
      // The vanaras, come from the left, charging in towards the gate.
      { name: 'Nila', character: 'vanara-grey', pose: 'action.tree-overhead', at: [-4.2, 0, -3.2], turn: 70, face: { expression: 'fierce', amount: 0.55 }, wornHair: { 'vanara-tail': { swing: 0.5, wave: 0.8 } } },
      { name: 'Hanuman', character: 'hanuman', pose: 'action.peak-overhead', at: [-1.5, 0, -1.6], turn: FACE_RIGHT, face: { expression: 'fierce', amount: 0.6 }, wornHair: { 'vanara-tail': { swing: -0.45, wave: 0.9 } } },
      { name: 'Vanara with a boulder', character: 'vanara', pose: 'action.boulder-hurl', at: [-3.0, 0, 1.3], turn: 75, vary: 3, face: { expression: 'fierce', amount: 0.5 }, wornHair: { 'vanara-tail': { swing: 0.6, wave: 0.7 } } },
      // Flung through the air onto a rakshasa, nails and teeth first (42.43).
      { name: 'Vanara leaping', character: 'vanara', pose: 'action.pounce', at: [0.5, 0, 0.5], turn: 95, vary: 7, face: { expression: 'fierce', amount: 0.75 }, wornHair: { 'vanara-tail': { swing: -0.6, wave: 1 } } },
      // The rakshasas, out of the gate on the right.
      { name: 'Tall rakshasa', character: 'rakshasa-tall', pose: 'action.overhead-swing', at: [1.9, 0, -1.9], turn: -100, face: { expression: 'fierce', amount: 0.5 } },
      { name: 'Pot-bellied rakshasa', character: 'rakshasa-pot-bellied', pose: 'action.thrust', at: [-0.4, 0, 2.3], turn: -95, face: { expression: 'fierce', amount: 0.5 } },
      { name: 'Misshapen rakshasa', character: 'rakshasa-misshapen', pose: 'action.axe-raised', at: [3.0, 0, 0.6], turn: -95, face: { expression: 'fierce', amount: 0.55 } },
      { name: 'Rakshasa struck', character: 'rakshasa-warrior', pose: 'action.recoil', at: [1.15, 0, 0.5], turn: -90, vary: 5, face: { expression: 'fierce', amount: 0.3 } },
      { name: 'Rakshasa with a harpoon', character: 'rakshasa-warrior', pose: 'action.harpoon-hurl', at: [3.7, 0, -3.5], turn: -62, vary: 11, face: { expression: 'fierce', amount: 0.5 } },
      // Further back, fighters the hosts are drawn from: a vanara throwing a stone, one charging with a boulder, a rakshasa with a shataghni from the gate (3.13).
      { name: 'Vanara with a stone', character: 'vanara', pose: 'action.stone-throw', at: [-6.5, 0, -7.5], turn: 80, vary: 13, face: { expression: 'fierce', amount: 0.5 }, wornHair: { 'vanara-tail': { swing: 0.4, wave: 0.8 } } },
      { name: 'Vanara charging', character: 'vanara', pose: 'action.boulder-overhead', at: [-3.2, 0, -8.5], turn: 70, vary: 17, face: { expression: 'fierce', amount: 0.55 }, wornHair: { 'vanara-tail': { swing: -0.5, wave: 0.9 } } },
      { name: 'Rakshasa with a shataghni', character: 'rakshasa-warrior', pose: 'action.shataghni-raised', at: [6.2, 0, -7], turn: -105, vary: 19, face: { expression: 'fierce', amount: 0.5 } },
    ],
    // The hosts, drawn as light copies of the fighters (Phase 15.9): the vanaras pressing in from the left towards
    // the gate (42.19–21); the rakshasas pouring out of it over the bridge (42.33–36) and spreading on the right.
    crowd: [
      { name: 'The vanara host', of: [2, 3, 9, 10], at: [-9.5, -17.5], width: 21, depth: 12, facing: 70, spread: 25, count: 72 },
      { name: 'Out of the gate', of: [4, 5, 6, 11], at: [6, -33.5], width: 6, depth: 10, facing: 5, spread: 15, count: 16 },
      { name: 'The rakshasa host', of: [4, 5, 6, 8, 11], at: [13, -19], width: 22, depth: 16, facing: -100, spread: 25, count: 70 },
    ],
    // The leaping vanara's claws at the side of the struck rakshasa's neck and on his far shoulder (his near arm is flung out).
    links: [
      { from: 3, reach: { kind: 'palm', side: 'L' }, to: 7, goal: { kind: 'skin', joint: 'neck', dir: [-1, 0.4, 0.35] } },
      { from: 3, reach: { kind: 'palm', side: 'R' }, to: 7, goal: { kind: 'skin', joint: 'upperArm.L', dir: [0, 1, 0.35] } },
    ],
    wind: breeze(-70, 0.35),
    // Low, looking up past the fighters to the gate tower and Trikuta.
    camera: { position: [0.4, 1.7, 12.7], target: [1.0, 3.9, -1] },
  },
  {
    id: 'deity.durga-mahishasura',
    name: 'Durga and Mahishasura',
    description: 'The eight-armed goddess springs at the buffalo demon, one foot lifted, and drives her trishul into his chest as he fights back, her left hand reaching for his hair; the weapons of the gods fan out in her other hands.',
    kind: 'deity',
    // The leaping composition (Phase 6.5); the gallery piece is now the puja image below (Phase 14.5).
    inspiredBy: {
      note: 'Inspired by Mahishasuramardini (“slayer of the buffalo demon”) images. Iconography varies between regions and periods (eight, ten or eighteen arms; the lion; the buffalo’s head); this is an approximation for reference, not a canonical depiction.',
      sources: [
        'Devi Mahatmya (Markandeya Purana, chapters 81–93), the battle with Mahishasura in chapters 2–3',
        'Mahishasuramardini panel, Mahishasuramardini Mandapa, Mamallapuram (7th century)',
        'Durga as Slayer of the Buffalo Demon Mahishasura, Pala period — Metropolitan Museum of Art, New York (1986.498)',
      ],
    },
    figures: [
      {
        name: 'Durga',
        body: 'ubc-female',
        pose: 'deity.durga-slaying',
        hair: 'hair-long',
        // Her hair loose and as long as it grows (the longest the hair allows).
        hairParams: { length: HAIR_RANGES.length[1] },
        worn: ['karanda-mukuta', 'necklace'],
        // Six more arms fanned out behind the shoulders, each solved on its own so no two weapons cross:
        // high, level and low on each side, alternating forward and back (and opposite on the other side).
        // Right: the chakra spinning on a raised finger, sword, arrow. Left: bow, shield, conch.
        arms: [
          { side: 'R', attach: BEHIND(0), pose: { 'upperArm.R': { x: -89.9, y: 30.4, z: 25 }, 'forearm.R': { x: 18.8, y: 72, z: 0 }, 'hand.R': { x: 1.9, y: 0, z: -8.3 } }, item: 'chakra' },
          { side: 'R', attach: BEHIND(1), pose: { 'upperArm.R': { x: -90, y: -8.5, z: -34.4 }, 'forearm.R': { x: 18.9, y: 67, z: 0 }, 'hand.R': { x: -34.5, y: -30, z: 56.9 } }, item: 'sword' },
          { side: 'R', attach: BEHIND(2), pose: { 'upperArm.R': { x: 4, y: 21.7, z: -31.7 }, 'forearm.R': { x: -63.9, y: 72, z: 0 }, 'hand.R': { x: -8.3, y: 11.5, z: -4.5 } }, item: 'arrow' },
          { side: 'L', attach: BEHIND(0), pose: { 'upperArm.L': { x: -90, y: -61.8, z: 3.2 }, 'forearm.L': { x: 66.1, y: 74.2, z: 0 }, 'hand.L': { x: 45, y: -30, z: -70 } }, item: 'bow' },
          { side: 'L', attach: BEHIND(1), pose: { 'upperArm.L': { x: -69.5, y: 4.5, z: -31.4 }, 'forearm.L': { x: 9.6, y: 60.9, z: 0 }, 'hand.L': { x: 0, y: -2.6, z: 27.8 } }, item: 'shield' },
          { side: 'L', attach: BEHIND(2), pose: { 'upperArm.L': { x: 48.3, y: -75.2, z: -33.7 }, 'forearm.L': { x: -49.2, y: 61.5, z: 0 }, 'hand.L': { x: -37, y: 31.8, z: -52.8 } }, item: 'shankha' },
        ],
      },
      { name: 'Mahishasura', body: 'ubc-male', type: 'muscular', pose: 'deity.mahisha', at: [0.15, 0, 1.02], turn: -160, hair: 'hair-short', worn: ['buffalo-horns'] },
    ],
    links: [
      { from: 0, reach: ITEM_STRIKE('R'), to: 1, goal: { kind: 'skin', joint: 'spine3', dir: [0, 0, 1] } },
    ],
    wind: breeze(-90, 0.35),
    // Kumkum red, as behind a pandal's image.
    background: '#5a2320',
    camera: { position: [-3.35, 1.75, 2.55], target: [0.1, 1.0, 0.5] },
  },

  {
    id: 'deity.durga-pandal',
    name: 'Mahishasuramardini, as a puja image',
    description: 'As Kolkata’s Durga Puja images stand: the ten-armed goddess on her pandal’s stage before a gold chalchitra, her right foot on the back of her crouching lion, her left on the slain buffalo; she drives her trishul down into Mahisha, risen from it on one knee, his head thrown back, and binds him with the serpent.',
    kind: 'deity',
    gallery: 'durga-mahishasuramardini',
    inspiredBy: pieceCredit('durga-mahishasuramardini'),
    figures: [
      {
        name: 'Durga',
        character: 'devi',
        type: 'soft',
        // The long eyes of Bengal's images, wide open, the outer corners up.
        shape: { ...DASHATALA_VALUES, eyesOpen: 1, eyeSize: 0.45, eyeTilt: 0.45, lashes: 0.5 },
        pose: 'deity.durga-pandal',
        at: [0, PANDAL_STAGE + 0.69, -0.12],
        scale: 1.15,
        hair: 'hair-long',
        // Black and loose to the waist and past it.
        hairParams: { length: HAIR_RANGES.length[1], colour: '#151110' },
        skin: { mode: 'custom', rgb: '#e7a66e' },
        face: { expression: 'serene', amount: 0.3 },
        worn: ['bengal-mukut', 'trinetra', 'kalka-jhumka', 'nath', 'kantha', 'haar-layered', 'kalka-panel', 'keyura', 'kankana', 'nupura'],
        garments: sareeIn({ base: '#b0121e', border: '#e3ad26', motif: '#e3ad26' }, 'banarasi'),
        arms: DURGA_ARMS,
      },
      { name: 'Lion', body: 'lion', pose: 'lion-pounce', at: [-0.388, PANDAL_STAGE, -0.022], turn: 55, scale: 1.12 },
      {
        name: 'Mahisha',
        body: 'ubc-male',
        type: 'muscular',
        pose: 'deity.mahisha-pandal',
        at: [0.79, PANDAL_STAGE, 0.59],
        turn: -20,
        hair: 'hair-curly',
        // Thick black curls to the neck, as Ekdalia's Mahisha has.
        hairParams: { colour: '#1a1412', length: 0.7, volume: 0.6, curl: 0.9 },
        skin: { mode: 'natural', tone: 0.55 },
        face: { expression: 'fierce', amount: 0.75 },
        worn: ['buffalo-horns', 'moustache-twirled', 'asura-collar', 'rudraksha-mala', 'trishul-wound', 'makara-kundala', 'keyura', 'kankana'],
        garments: [{ id: 'dhoti-kaccha', colours: { base: '#1f5a3a', border: '#e3ad26' } }],
      },
      { name: 'Buffalo', body: 'buffalo', pose: 'buffalo-slain', at: [1.117, PANDAL_STAGE, 0.056], turn: 75, scale: 0.823 },
    ],
    // The trishul's foot in the wound, on the right of his chest below the collarbone ('trishul-wound').
    links: [{ from: 0, reach: ITEM_STRIKE('R'), to: 2, goal: { kind: 'skin', joint: 'spine3', dir: [-0.42, 0.05, 1] } }],
    objects: [
      { assetId: 'pandal-stage', at: [0, 0, 0] },
      { assetId: 'chalchitra', at: [0, PANDAL_STAGE, -1.05], scale: 1.18 },
    ],
    lighting: 'pandal',
    // Deep kumkum, as the dark behind a pandal's lit image.
    background: '#2a0d0b',
    camera: { position: [0.5, 2.3, 8.6], target: [0.1, 2.15, 0] },
  },

  {
    id: 'deity.rama-ravana',
    name: 'Rama and Ravana',
    description: 'Rama draws the Kodanda to his ear, the arrow aimed at Ravana’s heart, Lakshmana beside him with bow and arrow; the ten-headed, twenty-armed king stands square to them, fists on his hips, his other hands full of weapons.',
    kind: 'deity',
    gallery: 'rama-ravana',
    inspiredBy: pieceCredit('rama-ravana'),
    figures: [
      {
        name: 'Rama',
        body: 'ubc-male',
        // His character's face (Phase 13.7), as in the Rama shoots Vali piece.
        faceType: 'noble',
        pose: 'deity.rama-akarna',
        at: [-3.8, 0, 1.7],
        // Turned so the arrow's line meets Ravana's heart (checked in sceneTemplates.test.ts).
        turn: 104.25,
        hair: 'hair-jata',
        skin: { mode: 'custom', rgb: SHYAMA.hex },
        colours: SHYAMA.colours,
        face: { expression: 'fierce', amount: 0.25 },
        worn: ['beard-full', 'tunira', 'yajnopavita'],
        wornHair: { 'beard-full': { length: 0.6 } },
        garments: ['dhoti-kaccha', { id: 'uttariya', colours: { base: DHOTI_ORANGE } }],
      },
      {
        name: 'Lakshmana',
        body: 'ubc-male',
        faceType: 'noble',
        vary: 21,
        pose: 'deity.lakshmana-ready',
        at: [-4.63, 0, 1.16],
        // Turned towards the viewer; his head turns to watch Ravana.
        turn: 60,
        scale: 0.98,
        hair: 'hair-jata',
        skin: { mode: 'natural', tone: 0.667 },
        face: { expression: 'fierce', amount: 0.15 },
        worn: ['beard-full', 'tunira', 'yajnopavita'],
        wornHair: { 'beard-full': { length: 0.6 } },
        garments: ['dhoti-kaccha', { id: 'uttariya', colours: { base: DHOTI_ORANGE } }],
      },
      {
        name: 'Ravana',
        body: 'ubc-male',
        type: 'muscular',
        faceType: 'rugged',
        pose: 'deity.ravana-defiant',
        // About 8.5 m from Rama: a few long strides, as on a battlefield, not within a sword's reach.
        at: [3.8, 0, -2.1],
        turn: -63,
        scale: 1.35,
        hair: null,
        skin: { mode: 'custom', rgb: '#2e2c3a' },
        face: { expression: 'fierce', amount: 0.5 },
        worn: ['kirita-mukuta', 'makara-kundala', 'moustache-twirled', 'fangs', 'kantha', 'haar-layered', 'battle-scars', 'keyura', 'kankana', 'udarabandha', 'nupura'],
        heads: { layout: 'row', count: 10 },
        // Red silk, as Trijata sees him in her dream of his end (raktavāsāḥ), the gold border and flowers kept.
        garments: [
          { id: 'dhoti-silk', colours: { base: '#a8191f', motif: '#f0c45a' } },
          { id: 'sash-hips', colours: { base: '#7f0f15' } },
        ],
        arms: RAVANA_ARMS,
      },
    ],
    // Rama in profile at full draw, Lakshmana three-quarter, Ravana's ten heads and the fan of weapons
    // turned enough towards the viewer to read.
    // From the brothers' side, past Rama's chest: his profile at the drawn string, Ravana facing us across the field.
    // Daylight: the Sun watches the duel (6.105.31) and shines steady as Ravana falls (6.108.32); Valmiki names no hour.
    lighting: 'sun',
    // The studio's dark grey until the battlefield has a set (sky, ground and props come with Phase 15).
    background: '#1f1e1d',
    // On the field before Lanka (your note, 1 Jan), turned so the city stands behind Ravana from the camera;
    // the sun from in front, on both their faces.
    set: { id: 'lanka-field', sunFrom: 15, turn: -42 },
    // Drawn back a little so Lanka's towers stand clear of the top.
    camera: { position: [-5.24, 1.85, 8.14], target: [-1.55, 1.5, -1.06] },
  },

  {
    id: 'deity.rama-vali',
    name: 'Rama shoots Vali',
    description: 'Vali and Sugriva locked together, Vali gaining and Sugriva, the garland on his neck, looking about for help; from the thickets Rama, down on one knee, draws the bow to his ear at Vali’s chest, Lakshmana low beside him.',
    kind: 'deity',
    gallery: 'rama-vali',
    inspiredBy: pieceCredit('rama-vali'),
    figures: [
      {
        name: 'Rama',
        character: 'rama',
        pose: 'deity.rama-akarna-kneeling',
        at: [-1.94, 0, 2.64],
        // Turned so the arrow's line meets Vali's chest (checked in sceneTemplates.test.ts).
        turn: 122.1,
        face: { expression: 'fierce', amount: 0.25 },
      },
      { name: 'Lakshmana', character: 'lakshmana', pose: 'deity.lakshmana-crouched', at: [-3.05, 0, 3.1], turn: 136, face: { expression: 'fierce', amount: 0.15 } },
      // Their tails thrash in the fight, caught mid-lash, each its own way: Vali's swept out to his left, towards us,
      // Sugriva's to his right, towards us too, lower and less.
      { name: 'Vali', character: 'vali', pose: 'deity.vali-gaining', at: [1.97, 0, -0.9], turn: -90, face: { expression: 'fierce', amount: 0.65 }, wornHair: { 'vanara-tail': { swing: 0.55, wave: 0.9 } } },
      { name: 'Sugriva', character: 'sugriva-garland', pose: 'deity.sugriva-giving-way', at: [0.6, 0, -0.9], turn: 90, face: { expression: 'fierce', amount: 0.35 }, wornHair: { 'vanara-tail': { swing: -0.35, wave: 0.8, curl: 0.3 } } },
    ],
    // The grapple, the head-to-head lock of Indian wrestling (kushti): leaning their weight into each other
    // brow to brow, Sugriva's left hand on Vali's nape and Vali's right on the side of Sugriva's neck, the
    // two arms crossing behind the heads, away from Rama; on his side, Vali's left
    // hand at Sugriva's flank and Sugriva's right gripping Vali's forearm, low, so the faces show and Vali's
    // left side, and his heart, face Rama. The links are solved in this order, so no goal moves once its
    // hand has reached it: a neck or a flank moves with no arm, and Vali's forearm is placed before it is gripped.
    links: [
      { from: 3, reach: { kind: 'palm', side: 'L' }, to: 2, goal: { kind: 'skin', joint: 'neck', dir: [0, 0.2, -1] } },
      { from: 2, reach: { kind: 'palm', side: 'R' }, to: 3, goal: { kind: 'skin', joint: 'neck', dir: [1, 0.4, -0.4] } },
      { from: 2, reach: { kind: 'palm', side: 'L' }, to: 3, goal: { kind: 'skin', joint: 'spine3', dir: [-1, -0.2, 0.3] } },
      { from: 3, reach: { kind: 'palm', side: 'R' }, to: 2, goal: { kind: 'skin', joint: 'forearm.L', dir: [0, -1, 0] } },
    ],
    // The thickets by Kishkindha (14.1): a low bush under the arrow's line, taller ones round the brothers.
    objects: [
      // Under the arrow's line, in front of Rama.
      { assetId: 'bush-low', at: [-1.2, 0, 1.93], rotation: [0, 45, 0] },
      // Behind his bow, and behind Lakshmana: the thicket they hide in.
      { assetId: 'bush', at: [-1.5, 0, 1.3], rotation: [0, 70, 0] },
      { assetId: 'bush', at: [-3.4, 0, 2.2], rotation: [0, 120, 0], scale: 1.1 },
      { assetId: 'bush', at: [-2.6, 0, 1.45], rotation: [0, 10, 0], scale: 0.95 },
      // In front of them, low, over Rama's knee.
      { assetId: 'bush-low', at: [-1.5, 0, 3.25], rotation: [0, -30, 0], scale: 0.8 },
    ],
    // Valmiki names no hour (Kishkindha Kanda 14–16): daylight is ours.
    // A breeze through the thickets, from behind Rama towards the brothers (and a little towards us): it swings
    // Sugriva's garland out from his chest and stirs the tails and the locks.
    wind: breeze(60, 0.55),
    lighting: 'sun',
    background: '#1f1e1d',
    // In the forest below Kishkindha (your note, 1 Jan), turned so the highest boulder hill stands
    // behind the wrestlers.
    set: { id: 'kishkindha-forest', turn: -20 },
    // Square to the arrow's line on Rama's right: his face in profile beside the drawing hand, the
    // brothers side-on; aimed a little high, so the forest and the hill rise behind them.
    camera: { position: [2.6, 1.2, 7.45], target: [-0.45, 1.55, 0.8] },
  },

  // ---- gentle and affectionate ----------------------------------------------------------
  {
    id: 'gentle.pasture',
    name: 'Horses at pasture',
    description: 'Three horses in a field in a breeze: a bay grazing, a dapple grey standing at rest and a chestnut walking past.',
    kind: 'gentle',
    figures: [
      { name: 'Bay', body: 'horse', coat: 'bay', pose: 'horse-graze', at: [0, 0, 0.2], turn: 25 },
      { name: 'Grey', body: 'horse', coat: 'grey', pose: 'horse-stand', at: [-2.9, 0, -1.3], turn: 15 },
      { name: 'Chestnut', body: 'horse', coat: 'chestnut', pose: 'horse-walk', at: [2.6, 0, -2.2], turn: -100 },
    ],
    // A breeze across the field from the left: tails and manes lean with it.
    wind: breeze(80, 0.45),
    camera: { position: [5.8, 2.6, 7.2], target: [0, 0.9, -0.6] },
  },
  {
    id: 'gentle.adorned',
    name: 'Dressed for the procession',
    description:
      'Walking in procession: an elephant in a red caparison and a gold-bordered head cloth, a white horse bridled and saddled with a plume on its poll, and a bull with bells at its neck, its horns capped in gold and a marigold garland.',
    kind: 'gentle',
    figures: [
      {
        name: 'Elephant',
        body: 'elephant',
        pose: 'elephant-walk',
        at: [0, 0, -1.2],
        turn: 20,
        trappings: [{ id: 'elephant-caparison', colour: '#8e1b1b' }, { id: 'elephant-headcloth', colour: '#8e1b1b' }, 'neck-bells', 'creature-garland'],
      },
      {
        name: 'Horse',
        body: 'horse',
        coat: 'white',
        pose: 'horse-walk',
        at: [-3.1, 0, 0.6],
        turn: 30,
        trappings: ['horse-bridle', { id: 'horse-saddle', colour: '#1f5fa8' }, 'horse-plume', 'creature-garland'],
      },
      {
        name: 'Bull',
        body: 'bull',
        pose: 'bull-walk',
        at: [3.0, 0, 0.8],
        turn: -35,
        trappings: ['neck-bells', { id: 'back-cloth', colour: '#1d6b3a' }, 'horn-caps', 'creature-garland'],
      },
    ],
    lighting: 'sun',
    background: '#1f1e1d',
    camera: { position: [1.2, 3.1, 10.8], target: [0, 1.3, -0.3] },
  },
  {
    id: 'gentle.riders',
    name: 'Riders',
    description: 'A horseman astride a saddled bay, a mahout on the neck of a caparisoned elephant, and a woman riding side-saddle on a white bull.',
    kind: 'gentle',
    figures: [
      { name: 'Horse', body: 'horse', coat: 'bay', pose: 'horse-walk', at: [-2.9, 0, 0.5], turn: 25, trappings: ['horse-bridle', { id: 'horse-saddle', colour: '#8e1b1b' }] },
      { name: 'Horseman', body: 'ubc-male', pose: 'riding.astride', hair: 'hair-short', garments: ['dhoti-kaccha', 'uttariya'], rides: 0 },
      { name: 'Elephant', body: 'elephant', pose: 'elephant-stand', at: [0, 0, -1.4], turn: 15, trappings: [{ id: 'elephant-caparison', colour: '#1f5fa8' }, { id: 'elephant-headcloth', colour: '#1f5fa8' }, 'neck-bells'] },
      { name: 'Mahout', body: 'ubc-male', pose: 'riding.neck', hair: 'hair-short', garments: ['dhoti-kaccha'], rides: 2 },
      { name: 'Bull', body: 'bull', pose: 'bull-stand', at: [3.0, 0, 0.6], turn: -30, trappings: ['neck-bells', { id: 'back-cloth', colour: '#d8a521' }, 'horn-caps'] },
      { name: 'Rider', body: 'ubc-female', pose: 'riding.side', hair: 'hair-braid', garments: ['choli', 'saree-nivi'], rides: 4, seat: 'side' },
    ],
    lighting: 'sun',
    background: '#1f1e1d',
    camera: { position: [1.2, 3.1, 10.8], target: [0, 1.5, -0.3] },
  },
  {
    id: 'gentle.rearing',
    name: 'A stallion rears',
    description: 'A black stallion up on his hocks, the forelegs folded, seen from the side.',
    kind: 'gentle',
    figures: [{ name: 'Stallion', body: 'horse', coat: 'black', pose: 'horse-rear', turn: -90 }],
    camera: { position: [0.6, 1.5, 7.4], target: [0, 1.3, 0] },
  },
  {
    id: 'gentle.ashirwad',
    name: 'Ashirwad: a blessing',
    description: 'An elder rests a hand on the head of someone bowing before him with folded hands.',
    kind: 'gentle',
    figures: [
      { name: 'Elder', body: 'ubc-male', type: 'elder', pose: 'together.bless', hair: 'hair-short', hairParams: { colour: '#d8d4cf' } },
      { name: 'Receiving', body: 'ubc-female', pose: 'together.bow-anjali', at: [0, 0, 1.0], turn: 180, hair: 'hair-braid' },
    ],
    links: [{ from: 0, reach: { kind: 'palm', side: 'R' }, to: 1, goal: { kind: 'skin', joint: 'head', dir: [0, 1, 0.25] }, gap: 0.03 }],
    camera: { position: [2.6, 1.5, 2.6], target: [0, 0.8, 0.3] },
  },
  {
    id: 'gentle.pranam',
    name: 'Pranam: touching the feet',
    description: 'A young man bows to touch an elder’s feet; the elder raises a hand in blessing over him.',
    kind: 'gentle',
    figures: [
      { name: 'Elder', body: 'ubc-female', type: 'elder', pose: 'together.bless', hair: 'hair-bun', hairParams: { colour: '#cfcac4' } },
      { name: 'Bowing', body: 'ubc-male', pose: 'together.pranam', at: [0, 0, 0.73], turn: 180, hair: 'hair-short' },
    ],
    links: [
      { from: 1, reach: { kind: 'palm', side: 'R' }, to: 0, goal: { kind: 'skin', joint: 'foot.L', dir: [0, 1, 0.9] } },
      { from: 1, reach: { kind: 'palm', side: 'L' }, to: 0, goal: { kind: 'skin', joint: 'foot.R', dir: [0, 1, 0.9] } },
    ],
    camera: { position: [2.8, 1.4, 2.4], target: [0, 0.7, 0.45] },
  },
  {
    id: 'gentle.hug',
    name: 'An embrace',
    description: 'Two people hold each other close, one arm high round the shoulders, the other low round the waist.',
    kind: 'gentle',
    figures: [
      { name: 'One', body: 'ubc-male', pose: 'together.hug', at: [0, 0, -0.15], hair: 'hair-short' },
      { name: 'Two', body: 'ubc-female', pose: 'together.hug', at: [0, 0, 0.15], turn: 180, hair: 'hair-long' },
    ],
    links: [
      { from: 0, reach: { kind: 'palm', side: 'R' }, to: 1, goal: { kind: 'skin', joint: 'spine3', dir: [0.5, 0.2, -1] } },
      { from: 0, reach: { kind: 'palm', side: 'L' }, to: 1, goal: { kind: 'skin', joint: 'spine1', dir: [-1, 0.2, -0.8] } },
      { from: 1, reach: { kind: 'palm', side: 'R' }, to: 0, goal: { kind: 'skin', joint: 'spine3', dir: [0.5, 0.2, -1] } },
      { from: 1, reach: { kind: 'palm', side: 'L' }, to: 0, goal: { kind: 'skin', joint: 'spine1', dir: [-1, 0.2, -0.8] } },
    ],
    camera: { position: [2.6, 1.5, 2.4], target: [0, 1.1, 0] },
  },
  {
    id: 'gentle.lead',
    name: 'Led by the hand',
    description: 'One walks ahead looking back, leading the other by the hand.',
    kind: 'gentle',
    figures: [
      { name: 'Leading', body: 'ubc-female', pose: 'together.lead', at: [0.05, 0, 0.5], hair: 'hair-ponytail' },
      { name: 'Following', body: 'ubc-male', pose: 'together.follow', at: [-0.42, 0, -0.45], hair: 'hair-curly' },
    ],
    links: [{ from: 1, reach: { kind: 'palm', side: 'L' }, to: 0, goal: { kind: 'palm', side: 'R' } }],
    wind: breeze(-30, 0.2),
    camera: { position: [3.4, 1.5, 1.6], target: [0, 0.95, 0] },
  },
  {
    id: 'gentle.feeding',
    name: 'Feeding a sweet',
    description: 'At a celebration, one feeds the other a laddu.',
    kind: 'gentle',
    figures: [
      { name: 'Feeding', body: 'ubc-female', pose: 'together.feed', at: [0, 0, -0.3], hair: 'hair-long' },
      { name: 'Fed', body: 'ubc-male', pose: 'yoga.prayer', at: [0, 0, 0.3], turn: 180, hair: 'hair-short' },
    ],
    links: [{ from: 0, reach: { kind: 'item', side: 'R', point: 'centre' }, to: 1, goal: { kind: 'skin', joint: 'head', dir: [0, -0.45, 1] }, gap: 0.005 }],
    camera: { position: [2.6, 1.55, 1.8], target: [0, 1.25, 0] },
  },
  {
    id: 'gentle.friends',
    name: 'Friends, side by side',
    description: 'Two friends stand together, one arm over a shoulder, the other round a waist.',
    kind: 'gentle',
    figures: [
      { name: 'Left', body: 'ubc-male', pose: 'together.shoulder-arm', at: [-0.23, 0, 0], hair: 'hair-tousled' },
      { name: 'Right', body: 'ubc-female', pose: 'together.waist-arm', at: [0.17, 0, 0], hair: 'hair-curly' },
    ],
    links: [
      { from: 0, reach: { kind: 'palm', side: 'L' }, to: 1, goal: { kind: 'skin', joint: 'upperArm.L', dir: [0, 1, 0] } },
      { from: 1, reach: { kind: 'palm', side: 'R' }, to: 0, goal: { kind: 'skin', joint: 'pelvis', dir: [-1, 0.2, -0.3] } },
    ],
    camera: { position: [0.6, 1.45, 3.6], target: [0, 1, 0] },
  },
  {
    id: 'gentle.shoulder-ride',
    name: 'On a parent’s shoulders',
    description: 'A child rides on a parent’s shoulders, hands on the parent’s head; the parent holds the child’s ankles.',
    kind: 'gentle',
    figures: [
      { name: 'Parent', body: 'ubc-male', type: 'average', pose: 'together.carry-shoulders', hair: 'hair-short' },
      {
        name: 'Child',
        body: 'ubc-female',
        pose: 'together.ride-shoulders',
        // A small child: a big head on short limbs, then scaled down.
        shape: { headSize: 1.3, armLength: 0.9, shoulderWidth: 0.85, height: 0.85, hipWidth: 0.92, bust: -0.6, glutes: -0.4, handSize: 0.9 },
        scale: 0.7,
        at: [0, 1.224, -0.15],
        hair: 'hair-curly',
      },
    ],
    links: [
      { from: 1, reach: { kind: 'palm', side: 'L' }, to: 0, goal: { kind: 'skin', joint: 'head', dir: [0.45, 0.85, 0.1] } },
      { from: 1, reach: { kind: 'palm', side: 'R' }, to: 0, goal: { kind: 'skin', joint: 'head', dir: [-0.45, 0.85, 0.1] } },
      { from: 0, reach: { kind: 'palm', side: 'L' }, to: 1, goal: { kind: 'skin', joint: 'foot.L', dir: [0.3, 0.2, 1] } },
      { from: 0, reach: { kind: 'palm', side: 'R' }, to: 1, goal: { kind: 'skin', joint: 'foot.R', dir: [-0.3, 0.2, 1] } },
    ],
    camera: { position: [1.9, 1.75, 4.1], target: [0, 1.22, 0] },
  },
  {
    id: 'gentle.back-to-back',
    name: 'Back to back',
    description: 'A playful standoff: back to back, fists on hips, each looking over a shoulder.',
    kind: 'gentle',
    figures: [
      { name: 'One', body: 'ubc-female', pose: 'together.back-to-back', at: [0, 0, 0.16], hair: 'hair-ponytail' },
      { name: 'Two', body: 'ubc-male', pose: 'together.back-to-back', at: [0, 0, -0.16], turn: 180, hair: 'hair-short' },
    ],
    camera: { position: [2.8, 1.5, 2], target: [0, 1, 0] },
  },
];

export const SCENE_TEMPLATE_MAP: ReadonlyMap<string, SceneTemplate> = new Map(SCENE_TEMPLATES.map((t) => [t.id, t]));

/** The scenes offered as presets in the library: every template not staged as a gallery piece. */
export const PRESET_SCENES: readonly SceneTemplate[] = SCENE_TEMPLATES.filter((t) => !t.gallery);
