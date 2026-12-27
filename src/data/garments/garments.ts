import type { FittedSpec, Level, Spot } from '../../engine/garments/fitted';
import type { TextileLook } from '../../engine/garments/textiles';

/**
 * The garment catalogue (Roadmap 2, Phase 10). A garment is data: where it
 * is cut from the body, how loose it hangs, its hanging parts and its
 * cloth. The engine builds it on any body; a new garment is a new entry.
 */

type P3 = readonly [number, number, number];

interface HangingBase {
  /** Spacing of the cloth's points (m). */
  spacing: number;
  /** 0 (limp) … 1 (crisp, holds its creases). */
  bend: number;
  /**
   * The cloth's woven end (a saree's pallu; Phase 13.8): drawn with its weave's end, and, if pleated,
   * pleated across its width, so both its long edges carry the border.
   */
  end?: boolean;
}

/** A fan of pleats hanging from the garment's top edge (the dhoti's or the saree's). */
export interface PleatsSpec extends HangingBase {
  kind: 'pleats';
  /** Number of folds. */
  pleats: number;
  /** Width gathered at the top, and opened at the bottom (m). */
  widthTop: number;
  widthBottom: number;
  /** Depth of each fold where it opens (m). */
  depth: number;
  /** Where the fan ends (a height at rest). */
  bottom: Level;
  /** Where round the body it hangs (degrees: 0 the front, 90 the figure's left, 180 the back). */
  angle?: number;
  /**
   * Hung from this place instead of the top edge (a pallu's fall, from the back of the shoulder): the
   * nearest point of the garment to it, the fan facing `angle`, carried by `bone`.
   */
  from?: Spot;
  /** The joint that carries a fan hung `from` a place (default the hips). */
  bone?: string;
  /** How far the folds' ends differ in length (m), so the hem falls in steps. */
  stagger?: number;
  /** How far the middle folds stand forward of the outer ones (m): a rounded fan, not a flat board. */
  bow?: number;
  /** Pinned: the pleats lie pressed flat where they hang from, opening over this far below (m). */
  pressed?: number;
}

/**
 * A strip of cloth hanging from the garment: an end (a sash's, a scarf's),
 * or, with `to`, a loop pinned at both ends (a girdle's festoon).
 */
export interface StripSpec extends HangingBase {
  kind: 'strip';
  /** Where its top edge is pinned (the nearest point of the garment to this place at rest). */
  from: Spot;
  /** The other end, for a loop. */
  to?: Spot;
  /** The way its width runs at rest (figure axes). */
  across: P3;
  width: number;
  /** Its length (m): straight down for an end; along the loop for a loop. */
  length: number;
  /** The joint that carries it (default the hips). */
  bone?: string;
  /** Width at the far end, if it differs (a tapering end). */
  widthEnd?: number;
}

/**
 * A skirt (Phase 13): a tube of cloth hanging from the garment's bottom edge (round the hips) to a
 * level hem, flared and gathered, settled round the legs. One cloth round both legs, it spans them in
 * a wide stance.
 */
export interface SkirtSpec extends HangingBase {
  kind: 'skirt';
  /** Where the hem falls (a height at rest). */
  bottom: Level;
  /** The hem's girth over the top's: 1 falls straight; more flares out. */
  flare: number;
  /** Fullness gathered in at the top: how many folds round, and how far each stands out (m). */
  gathers?: { count: number; depth: number };
  /**
   * Where round the body the cloth's two ends meet (degrees: 0 the front, 90 the figure's left, 180
   * the back); for a wrapped cloth, where its outer end lies.
   */
  seam: number;
  /**
   * A wrapped cloth, not a tube: it goes once round and on by this much (m), its outer end lying over
   * its inner one, towards the front from the seam. The ends hang free, so the cloth opens at the
   * front when the legs part (a wide stance, sitting cross-legged).
   */
  wrap?: number;
  /** A border down the edge where the ends meet (a wrapped cloth's front edge), besides the hem's. */
  edgeBorder?: boolean;
  /**
   * Pleats tucked in at the waist (a saree's): a panel of folds round `angle` (degrees, as `seam`),
   * `width` wide at the top (m), each fold standing `depth` out; the extra cloth opens towards the hem,
   * the panel fanning out to `spread` times its width there (the cloth beside it making room).
   */
  pleats?: { angle: number; width: number; count: number; depth: number; spread?: number };
  /**
   * Worn kaccha (a dhoti's): the hem's middle at the front and at the back drawn up between the legs
   * and joined there, `drop` m below the hip joints, so each half of the cloth goes round a leg, its
   * edge rising up the inside of the leg, and the cloth spans between the legs when they part.
   */
  kaccha?: { drop: number };
  /** An uneven hem, as a hide's or bark's edge (m up or down from level, at most). */
  ragged?: number;
  /**
   * Goes on over the hips before it flares (a woman's skirt, tied snug at the waist; Phase 13.8): the
   * girth grows slowly at first, so the hips keep their line instead of being squared off.
   */
  hugsHips?: boolean;
}

export type HangingSpec = PleatsSpec | StripSpec | SkirtSpec;

export interface GarmentDef {
  id: string;
  name: string;
  /** What it is and how it is worn, in a line. */
  note: string;
  /** 0 next to the skin; a garment sits over every garment of a lower layer. */
  layer: number;
  fitted: FittedSpec;
  hanging: HangingSpec[];
  look: TextileLook;
}

export const GARMENTS: readonly GarmentDef[] = [
  {
    id: 'dhoti-kaccha',
    name: 'Dhoti, kaccha',
    note: 'An unstitched cloth wrapped round the waist, passed between the legs and tucked at the back (kaccha), with a fan of pleats in front. Orange, with a gold border.',
    layer: 0,
    fitted: {
      // Just under the navel at the front, a little higher at the back.
      top: { from: 'thigh.L', to: 'spine2', t: 0.6, frontDrop: 0.025 },
      bottom: { from: 'shin.L', to: 'foot.L', t: 0.28, outerRise: 0.06 },
      // Snug at the waist, loosening down the thighs, loose at the hem.
      ease: [
        [0, 0.034],
        [0.35, 0.018],
        [0.7, 0.009],
        [1, 0.005],
      ],
      folds: { count: 6, depth: 0.014, lean: 1.5 },
      // The end passed between the legs comes up the back, gathered, into the tuck at the spine.
      gather: { count: 5, depth: 0.012, width: 0.12 },
      // Bridges the hollows between muscles, as cloth does, instead of following each one.
      drape: 40,
      minEase: 0.005,
      detail: 2,
      // The waistband rolled over; the hems turned.
      rolls: { top: 0.007, edge: 0.0025 },
    },
    hanging: [
      {
        kind: 'pleats',
        pleats: 7,
        widthTop: 0.08,
        widthBottom: 0.17,
        depth: 0.034,
        bottom: { from: 'shin.L', to: 'foot.L', t: 0.6 },
        spacing: 0.024,
        bend: 0.7,
        stagger: 0.03,
        bow: 0.025,
      },
    ],
    look: { base: '#e06a17', border: '#d8a23c', line: '#9e1f1a', hemBorder: 0.04, topBorder: 0.022, silk: 0.45 },
  },
  {
    id: 'kacha',
    name: 'Kacha (Kalari loincloth)',
    note: 'A long strip of cloth wound tight round the waist and passed between the legs (kacha-kettal), as Kalaripayattu fighters wear it: the thighs left bare for leaping and kicking, the end tucked in at the front. Undyed cotton.',
    layer: 0,
    fitted: {
      // Just under the navel, as the dhoti; down to the top of the thighs, cut high at the outside of each leg.
      top: { from: 'thigh.L', to: 'spine2', t: 0.6, frontDrop: 0.025 },
      bottom: { from: 'thigh.L', to: 'shin.L', t: 0.16, outerRise: 0.07 },
      // Wound tight: close to the skin all the way down.
      ease: [
        [0, 0.007],
        [1, 0.005],
      ],
      // The turns of the strip, running round on the slant.
      folds: { count: 5, depth: 0.006, lean: 2.4 },
      // Drawn up between the legs and gathered into the turns at the back.
      gather: { count: 4, depth: 0.009, width: 0.1 },
      drape: 30,
      minEase: 0.004,
      detail: 2,
      // Several turns round the waist: a band, close on the skin.
      rolls: { top: 0.007, edge: 0.0025 },
    },
    hanging: [
      // The end, tucked in at the front and hanging a hand's length.
      { kind: 'strip', from: { joint: 'thigh.L', offset: [-0.09, 0.07, 0.12] }, across: [1, 0, 0], width: 0.1, widthEnd: 0.075, length: 0.24, spacing: 0.018, bend: 0.45 },
    ],
    look: { base: '#e2d8c3', border: '#cbbd9c', line: '#b9a67f', hemBorder: 0.006, topBorder: 0.014, silk: 0 },
  },
  {
    id: 'dhoti-silk',
    name: 'Dhoti, kaccha, yellow silk',
    note: 'The kaccha dhoti in yellow silk with a broad gold border and a red line: the "gold-coloured and yellow garments" Valmiki gives Ravana (Sundara Kanda 10, 49).',
    layer: 0,
    fitted: {
      top: { from: 'thigh.L', to: 'spine2', t: 0.62, frontDrop: 0.025 },
      // Longer than the cotton one: to the middle of the calf.
      bottom: { from: 'shin.L', to: 'foot.L', t: 0.42, outerRise: 0.05 },
      ease: [
        [0, 0.04],
        [0.35, 0.02],
        [0.7, 0.009],
        [1, 0.005],
      ],
      folds: { count: 7, depth: 0.016, lean: 1.2 },
      gather: { count: 5, depth: 0.012, width: 0.12 },
      drape: 40,
      minEase: 0.005,
      detail: 2,
      rolls: { top: 0.007, edge: 0.0025 },
    },
    hanging: [
      {
        kind: 'pleats',
        pleats: 8,
        widthTop: 0.09,
        widthBottom: 0.19,
        depth: 0.024,
        bottom: { from: 'shin.L', to: 'foot.L', t: 0.72 },
        spacing: 0.024,
        bend: 0.75,
        stagger: 0.03,
        bow: 0.01,
      },
    ],
    look: { base: '#e2a72c', border: '#f0c45a', line: '#a3161c', hemBorder: 0.07, topBorder: 0.022, silk: 0.9, buti: { spacing: 0.06, size: 0.016, colour: '#a3161c' } },
  },
  {
    id: 'dhoti-draped',
    name: 'Dhoti, kaccha, draped',
    note: 'The kaccha dhoti draped as one cloth: wrapped round the waist, its middle passed between the legs and tucked at the back, so it goes round each leg and spans between them when they part. A fan of pleats in front. Orange, with a gold border.',
    layer: 0,
    fitted: {
      top: { from: 'thigh.L', to: 'spine2', t: 0.6, frontDrop: 0.025 },
      bottom: { from: 'thigh.L', to: 'spine2', t: 0.04 },
      // Tied snug at the waist (a man's waist does not widen under it either), easing out only at its
      // lower edge, to meet the cloth hung from there.
      ease: [
        [0, 0.016],
        [0.3, 0.008],
        [1, 0.004],
      ],
      drape: 40,
      minEase: 0.004,
      detail: 2,
      rolls: { top: 0.006 },
    },
    hanging: [
      {
        kind: 'pleats',
        pleats: 7,
        widthTop: 0.08,
        widthBottom: 0.17,
        depth: 0.034,
        bottom: { from: 'shin.L', to: 'foot.L', t: 0.6 },
        spacing: 0.024,
        bend: 0.7,
        stagger: 0.03,
        bow: 0.025,
      },
      { kind: 'skirt', bottom: { from: 'shin.L', to: 'foot.L', t: 0.28 }, flare: 1.3, seam: 180, kaccha: { drop: 0.2 }, spacing: 0.028, bend: 0.3 },
    ],
    look: { base: '#e06a17', border: '#d8a23c', line: '#9e1f1a', hemBorder: 0.04, topBorder: 0.022, silk: 0.45 },
  },
  {
    id: 'veshti',
    name: 'Veshti, to the ankles',
    note: 'An unstitched cloth wrapped round the waist, its outer end lying over the inner and tucked in at the front left, falling to the ankles: the veshti or mundu of the south. It opens at the front when the legs part. Cream cotton with a gold (kasavu) border down the front edge and along the hem.',
    layer: 0,
    fitted: {
      // From just under the navel to the hips at their widest; the cloth falls free from there.
      top: { from: 'thigh.L', to: 'spine2', t: 0.6, frontDrop: 0.025 },
      bottom: { from: 'thigh.L', to: 'spine2', t: 0.04 },
      // Tied snug at the waist (a man's waist does not widen under it either), easing out only at its
      // lower edge, to meet the cloth hung from there.
      ease: [
        [0, 0.016],
        [0.3, 0.01],
        [1, 0.005],
      ],
      drape: 40,
      minEase: 0.004,
      detail: 2,
      rolls: { top: 0.006 },
    },
    hanging: [{ kind: 'skirt', bottom: { from: 'shin.L', to: 'foot.L', t: 0.88 }, flare: 1.15, seam: 35, wrap: 0.35, edgeBorder: true, spacing: 0.028, bend: 0.25 }],
    look: { base: '#f2ead8', border: '#d6a640', line: '#d6a640', hemBorder: 0.05, topBorder: 0.012, silk: 0.15 },
  },
  {
    id: 'lehenga',
    name: 'Lehenga, gathered',
    note: 'A long skirt gathered at the waist into deep folds that open towards the hem, falling to the feet. Red silk with a broad gold border.',
    layer: 0,
    fitted: {
      top: { from: 'thigh.L', to: 'spine2', t: 0.62, frontDrop: 0.03 },
      bottom: { from: 'thigh.L', to: 'spine2', t: 0.1 },
      // Tied tight at the waist, the cloth following the waist's curve in and the hips' out (a woman's
      // waist stays narrow under it); easing out only at its lower edge, to meet the skirt hung from
      // there (which hangs clear of it) without a step.
      ease: [
        [0, 0.015],
        [0.3, 0.006],
        [1, 0.003],
      ],
      drape: 18,
      minEase: 0.003,
      detail: 2,
      rolls: { top: 0.006 },
    },
    hanging: [{ kind: 'skirt', bottom: { from: 'shin.L', to: 'foot.L', t: 1.05 }, flare: 2.6, gathers: { count: 20, depth: 0.018 }, seam: 180, hugsHips: true, spacing: 0.03, bend: 0.4 }],
    look: { base: '#a3161c', border: '#d8a23c', line: '#f0c45a', hemBorder: 0.09, topBorder: 0.02, silk: 0.85, buti: { spacing: 0.06, size: 0.012, colour: '#d8a23c' } },
  },
  {
    id: 'saree-nivi',
    name: 'Saree (nivi), the skirt',
    note: 'The nivi saree below the waist: tucked in just under the navel and falling to the feet, with its pleats tucked in at the front, opening towards the hem. Worn with the pallu over the left shoulder. Red silk with a gold border and small gold flowers.',
    layer: 0,
    fitted: {
      top: { from: 'thigh.L', to: 'spine2', t: 0.6, frontDrop: 0.03 },
      bottom: { from: 'thigh.L', to: 'spine2', t: 0.06 },
      // Tied tight at the waist, the cloth following the waist's curve in and the hips' out (a woman's
      // waist stays narrow under it); easing out only at its lower edge, to meet the skirt hung from
      // there (which hangs clear of it) without a step.
      ease: [
        [0, 0.015],
        [0.3, 0.006],
        [1, 0.003],
      ],
      drape: 18,
      minEase: 0.003,
      detail: 2,
      rolls: { top: 0.004 },
    },
    // Seven pleats tucked in just left of the navel, facing left, fanning open towards the feet.
    hanging: [{ kind: 'skirt', bottom: { from: 'shin.L', to: 'foot.L', t: 1.05 }, flare: 1.4, pleats: { angle: 6, width: 0.12, count: 7, depth: 0.035, spread: 2.4 }, seam: 180, hugsHips: true, spacing: 0.03, bend: 0.45 }],
    look: { base: '#a3161c', border: '#d8a23c', line: '#f0c45a', hemBorder: 0.08, topBorder: 0.014, silk: 0.85, buti: { spacing: 0.07, size: 0.012, colour: '#d8a23c' } },
  },
  {
    id: 'saree-pallu',
    name: 'Saree (nivi), the pallu',
    note: "The saree's end, the pallu: pleated from the right of the waist, gathered up across the breast to a pin on the left shoulder, and falling down the back in a fan of pleats. Worn with the nivi saree, in its colours.",
    layer: 1,
    fitted: {
      // Across the front from the right of the waist to the left shoulder, and just over it: pleated from
      // the waist, the pleats gathering in as it narrows to the pin on the shoulder.
      band: {
        from: { joint: 'upperArm.L', offset: [-0.04, 0.075, 0] },
        to: { joint: 'thigh.R', offset: [0, 0.12, 0.01] },
        width: 0.085,
        widthTo: 0.18,
        back: 0.09,
        pleats: { count: 5, depth: 0.016 },
      },
      region: ['pelvis', 'spine1', 'spine2', 'spine3', 'clavicle.L', 'clavicle.R'],
      ease: [
        [0, 0.008],
        [1, 0.007],
      ],
      drape: 30,
      wrapped: true,
      minEase: 0.004,
      detail: 2,
      rolls: { top: 0.003, edge: 0.003 },
    },
    hanging: [
      // The fall: the same five pleats, from the pin on the band behind the shoulder (over the band's end, a
      // little wider than the band there), bunched at the pin and fanning out down the back.
      {
        kind: 'pleats',
        from: { joint: 'upperArm.L', offset: [-0.062, 0.055, -0.045] },
        bone: 'spine3',
        angle: 180,
        pleats: 5,
        widthTop: 0.11,
        pressed: 0.1,
        widthBottom: 0.42,
        depth: 0.022,
        bottom: { from: 'thigh.L', to: 'shin.L', t: 0.62 },
        spacing: 0.025,
        bend: 0.35,
        stagger: 0.02,
        bow: 0.008,
        end: true,
      },
    ],
    look: { base: '#a3161c', border: '#d8a23c', line: '#f0c45a', hemBorder: 0.035, topBorder: 0.014, silk: 0.85, buti: { spacing: 0.07, size: 0.012, colour: '#d8a23c' } },
  },
  {
    id: 'kuchabandha',
    name: 'Breast band, knotted behind (kuchabandha)',
    note: 'A band of cloth bound round the breast and knotted at the back, as women are dressed in temple sculpture and painting (kuchabandha, stanapatta): spanning the breasts, as cloth does. Worn under a saree’s pallu.',
    layer: 0,
    fitted: {
      top: { from: 'spine3', to: 'neck', t: 0.2 },
      bottom: { from: 'spine2', to: 'spine3', t: 0.32 },
      region: ['spine1', 'spine2', 'spine3'],
      ease: [
        [0, 0.004],
        [1, 0.004],
      ],
      drape: 20,
      wrapped: true,
      minEase: 0.003,
      detail: 2,
      rolls: { top: 0.004, edge: 0.004 },
    },
    // Tied at the back, to the right of the spine: clear of a pallu falling down the left of the back.
    hanging: [
      { kind: 'strip', from: { joint: 'spine3', offset: [-0.07, -0.05, -0.16] }, bone: 'spine3', across: [1, 0, 0.2], width: 0.03, widthEnd: 0.022, length: 0.12, spacing: 0.012, bend: 0.4 },
      { kind: 'strip', from: { joint: 'spine3', offset: [-0.09, -0.05, -0.16] }, bone: 'spine3', across: [1, 0, -0.2], width: 0.028, widthEnd: 0.02, length: 0.09, spacing: 0.012, bend: 0.4 },
      { kind: 'strip', from: { joint: 'spine3', offset: [-0.1, -0.045, -0.16] }, to: { joint: 'spine3', offset: [-0.06, -0.045, -0.16] }, bone: 'spine3', across: [0, 1, 0], width: 0.024, length: 0.055, spacing: 0.01, bend: 0.5 },
    ],
    look: { base: '#a3161c', border: '#d8a23c', line: '#f0c45a', hemBorder: 0.006, topBorder: 0.006, silk: 0.85 },
  },
  {
    id: 'choli',
    name: 'Blouse (choli)',
    note: 'The saree blouse: fitted to just below the bust, spanning the breasts as cloth does, with a round neck, short sleeves and a deep U at the back. Gold silk, its edges piped in red.',
    layer: 0,
    fitted: {
      bottom: { from: 'spine2', to: 'spine3', t: 0.3 },
      region: ['spine1', 'spine2', 'spine3', 'clavicle.L', 'clavicle.R', 'upperArm.L', 'upperArm.R'],
      neckline: { front: 0.13, back: 0.19, width: 0.085, backWidth: 0.1, shape: 'round' },
      sleeves: 0.11,
      ease: [
        [0, 0.003],
        [1, 0.003],
      ],
      drape: 16,
      wrapped: true,
      minEase: 0.0025,
      detail: 2,
      rolls: { top: 0.003, edge: 0.003 },
    },
    hanging: [],
    look: { base: '#d8a23c', border: '#a3161c', line: '#a3161c', hemBorder: 0.01, topBorder: 0.008, silk: 0.7 },
  },
  {
    id: 'choli-sleeveless',
    name: 'Blouse, sleeveless (choli)',
    note: 'A sleeveless saree blouse with a sweetheart neck (a notch at the middle between two scoops) and a deep U at the back. Gold silk, piped in red.',
    layer: 0,
    fitted: {
      bottom: { from: 'spine2', to: 'spine3', t: 0.3 },
      region: ['spine1', 'spine2', 'spine3', 'clavicle.L', 'clavicle.R'],
      neckline: { front: 0.2, back: 0.22, width: 0.1, backWidth: 0.1, shape: 'sweetheart' },
      ease: [
        [0, 0.003],
        [1, 0.003],
      ],
      drape: 16,
      wrapped: true,
      minEase: 0.0025,
      detail: 2,
      rolls: { top: 0.003, edge: 0.003 },
    },
    hanging: [],
    look: { base: '#d8a23c', border: '#a3161c', line: '#a3161c', hemBorder: 0.01, topBorder: 0.008, silk: 0.7 },
  },
  {
    id: 'choli-elbow',
    name: 'Blouse, elbow sleeves (choli)',
    note: 'A saree blouse with a wide, shallow boat neck, sleeves to the elbow and a closed back. Gold silk, a red border at the sleeves.',
    layer: 0,
    fitted: {
      bottom: { from: 'spine2', to: 'spine3', t: 0.3 },
      region: ['spine1', 'spine2', 'spine3', 'clavicle.L', 'clavicle.R', 'upperArm.L', 'upperArm.R'],
      neckline: { front: 0.07, back: 0.08, width: 0.12, shape: 'round' },
      sleeves: 0.22,
      ease: [
        [0, 0.003],
        [1, 0.003],
      ],
      drape: 16,
      wrapped: true,
      minEase: 0.0025,
      detail: 2,
      rolls: { top: 0.003, edge: 0.003 },
    },
    hanging: [],
    look: { base: '#d8a23c', border: '#a3161c', line: '#a3161c', hemBorder: 0.03, topBorder: 0.008, silk: 0.7 },
  },
  {
    id: 'petticoat',
    name: 'Petticoat (underskirt)',
    note: 'The cotton underskirt a saree is tucked into: tied with a drawstring just below the navel and falling to the ankles. Hidden under a saree (its own skirt takes the petticoat’s part in the drape, so the two are not worn together here); on its own, a plain long skirt.',
    layer: 0,
    fitted: {
      top: { from: 'thigh.L', to: 'spine2', t: 0.6, frontDrop: 0.03 },
      bottom: { from: 'thigh.L', to: 'spine2', t: 0.1 },
      // Tied tight at the waist, the cloth following the waist's curve in and the hips' out (a woman's
      // waist stays narrow under it); easing out only at its lower edge, to meet the skirt hung from
      // there (which hangs clear of it) without a step.
      ease: [
        [0, 0.015],
        [0.3, 0.006],
        [1, 0.003],
      ],
      drape: 18,
      minEase: 0.003,
      detail: 2,
      rolls: { top: 0.004 },
    },
    hanging: [
      { kind: 'skirt', bottom: { from: 'shin.L', to: 'foot.L', t: 0.9 }, flare: 1.3, seam: 180, hugsHips: true, spacing: 0.03, bend: 0.25 },
      // The drawstring, tied at the front a little right of the middle: its two ends.
      { kind: 'strip', from: { joint: 'pelvis', offset: [-0.025, 0.07, 0.13] }, across: [1, 0, 0], width: 0.008, length: 0.15, spacing: 0.006, bend: 0.2 },
      { kind: 'strip', from: { joint: 'pelvis', offset: [-0.035, 0.07, 0.13] }, across: [1, 0, 0], width: 0.008, length: 0.12, spacing: 0.006, bend: 0.2 },
    ],
    look: { base: '#efe6d2', border: '#efe6d2', line: '#e2d6bc', hemBorder: 0, topBorder: 0, silk: 0 },
  },
  {
    id: 'stanapatta',
    name: 'Breast band, knotted in front (stanapatta)',
    note: 'A band of cloth bound round the breast and knotted in front between the breasts, its ends hanging, as goddesses and women are carved in temple sculpture (stanapatta, kuchabandha): spanning the breasts, as cloth does. Worn on its own (under a saree’s pallu, the band knotted behind).',
    layer: 0,
    fitted: {
      top: { from: 'spine3', to: 'neck', t: 0.2 },
      bottom: { from: 'spine2', to: 'spine3', t: 0.32 },
      region: ['spine1', 'spine2', 'spine3'],
      ease: [
        [0, 0.004],
        [1, 0.004],
      ],
      drape: 20,
      wrapped: true,
      minEase: 0.003,
      detail: 2,
      rolls: { top: 0.004, edge: 0.004 },
    },
    // Tied at the front between the breasts: the knot's two short ends.
    hanging: [
      { kind: 'strip', from: { joint: 'spine3', offset: [0.008, -0.05, 0.16] }, bone: 'spine3', across: [1, 0, 0.15], width: 0.034, widthEnd: 0.026, length: 0.13, spacing: 0.012, bend: 0.4 },
      { kind: 'strip', from: { joint: 'spine3', offset: [-0.01, -0.05, 0.16] }, bone: 'spine3', across: [1, 0, -0.15], width: 0.03, widthEnd: 0.022, length: 0.1, spacing: 0.012, bend: 0.4 },
      // The knot: a short loop across the ends' tops.
      { kind: 'strip', from: { joint: 'spine3', offset: [-0.02, -0.045, 0.16] }, to: { joint: 'spine3', offset: [0.02, -0.045, 0.16] }, bone: 'spine3', across: [0, 1, 0], width: 0.026, length: 0.06, spacing: 0.01, bend: 0.5 },
    ],
    look: { base: '#a3161c', border: '#d8a23c', line: '#f0c45a', hemBorder: 0.006, topBorder: 0.006, silk: 0.85 },
  },
  {
    id: 'sash-hips',
    name: 'Sash at the hips',
    note: 'A cloth tied round the hips over the dhoti, its two ends hanging at the left hip. White silk by default (Valmiki gives Ravana white silk as well as yellow).',
    layer: 1,
    fitted: {
      top: { from: 'thigh.L', to: 'spine2', t: 0.42, frontDrop: 0.03 },
      bottom: { from: 'thigh.L', to: 'spine2', t: 0, frontDrop: 0.03 },
      ease: [
        [0, 0.006],
        [1, 0.005],
      ],
      drape: 30,
      minEase: 0.004,
      detail: 2,
      rolls: { top: 0.003, edge: 0.003 },
    },
    hanging: [
      { kind: 'strip', from: { joint: 'thigh.L', offset: [0.05, 0.07, 0.03] }, across: [0, -0.2, 1], width: 0.075, widthEnd: 0.09, length: 0.42, spacing: 0.02, bend: 0.3 },
      { kind: 'strip', from: { joint: 'thigh.L', offset: [0.06, 0.06, -0.02] }, across: [0, -0.2, 1], width: 0.07, widthEnd: 0.085, length: 0.32, spacing: 0.02, bend: 0.3 },
    ],
    look: { base: '#efe9dc', border: '#d8a23c', line: '#9e1f1a', hemBorder: 0.03, topBorder: 0.012, silk: 0.85, buti: { spacing: 0.035, size: 0.008 } },
  },
  {
    id: 'uttariya',
    name: 'Uttariya',
    note: 'An upper cloth worn over the left shoulder, across the chest and back to the right hip, knotted there with its end hanging. Yellow, with a gold border.',
    layer: 1,
    fitted: {
      band: { from: { joint: 'upperArm.L', offset: [-0.035, 0.075, 0] }, to: { joint: 'thigh.R', offset: [-0.07, 0.11, 0] }, width: 0.13 },
      region: ['pelvis', 'spine1', 'spine2', 'spine3', 'clavicle.L', 'clavicle.R'],
      ease: [
        [0, 0.007],
        [1, 0.006],
      ],
      drape: 30,
      minEase: 0.004,
      detail: 2,
      rolls: { top: 0.003, edge: 0.003 },
    },
    hanging: [
      { kind: 'strip', from: { joint: 'thigh.R', offset: [-0.1, 0.1, 0.02] }, across: [0, -0.3, 1], width: 0.1, widthEnd: 0.13, length: 0.45, spacing: 0.02, bend: 0.3 },
    ],
    look: { base: '#efb72e', border: '#d8a23c', line: '#9e1f1a', hemBorder: 0.025, topBorder: 0.025, silk: 0.7 },
  },
  {
    id: 'tiger-skin',
    name: 'Tiger skin (vyaghra-charma)',
    note: "A tiger's skin wrapped round the hips to above the knee, its forepaws hanging in front and its tail behind: Shiva's garment in his images (Krittivasa, clad in a hide). Its stripes are drawn in code.",
    layer: 1,
    fitted: {
      top: { from: 'thigh.L', to: 'spine2', t: 0.5, frontDrop: 0.03 },
      bottom: { from: 'thigh.L', to: 'spine2', t: 0.04 },
      ease: [
        [0, 0.02],
        [1, 0.034],
      ],
      drape: 40,
      minEase: 0.008,
      detail: 2,
      rolls: { top: 0.012 },
    },
    hanging: [
      { kind: 'skirt', bottom: { from: 'thigh.L', to: 'shin.L', t: 0.8 }, flare: 1.3, seam: 30, wrap: 0.25, ragged: 0.035, spacing: 0.028, bend: 0.35 },
      // The forepaws, knotted at the front; the tail behind.
      { kind: 'strip', from: { joint: 'thigh.R', offset: [0.05, 0.12, 0.11] }, across: [1, 0, 0], width: 0.04, widthEnd: 0.03, length: 0.28, spacing: 0.015, bend: 0.3 },
      { kind: 'strip', from: { joint: 'thigh.L', offset: [-0.05, 0.12, 0.11] }, across: [1, 0, 0], width: 0.04, widthEnd: 0.03, length: 0.24, spacing: 0.015, bend: 0.3 },
      { kind: 'strip', from: { joint: 'thigh.L', offset: [-0.09, 0.1, -0.14] }, across: [1, 0, 0], width: 0.045, widthEnd: 0.025, length: 0.6, spacing: 0.02, bend: 0.3 },
    ],
    look: { base: '#c97a26', border: '#c97a26', line: '#c97a26', hemBorder: 0, topBorder: 0, silk: 0.15, hide: { pattern: 'stripes', colour: '#17100a' } },
  },
  {
    id: 'deer-skin',
    name: 'Deer skin (ajina)',
    note: "A deer's skin (ajina) worn over the left shoulder and across the body to the right hip, as sages and students of the Veda wear it, its legs hanging at the hip. Spotted, as it is painted; the spots are drawn in code.",
    layer: 1,
    fitted: {
      band: { from: { joint: 'upperArm.L', offset: [-0.035, 0.075, 0] }, to: { joint: 'thigh.R', offset: [-0.07, 0.11, 0] }, width: 0.2 },
      region: ['pelvis', 'spine1', 'spine2', 'spine3', 'clavicle.L', 'clavicle.R'],
      ease: [
        [0, 0.008],
        [1, 0.007],
      ],
      drape: 30,
      minEase: 0.004,
      detail: 2,
      rolls: { top: 0.003, edge: 0.003 },
    },
    hanging: [
      { kind: 'strip', from: { joint: 'thigh.R', offset: [-0.1, 0.1, 0.02] }, across: [0, -0.3, 1], width: 0.08, widthEnd: 0.05, length: 0.4, spacing: 0.02, bend: 0.3 },
    ],
    look: { base: '#9a6630', border: '#9a6630', line: '#9a6630', hemBorder: 0, topBorder: 0, silk: 0.1, hide: { pattern: 'spots', colour: '#f1e6cf' } },
  },
  {
    id: 'valkala',
    name: 'Bark cloth (valkala)',
    note: 'Cloth of bark (cīra, valkala) wrapped round the waist to below the knee, as Rama and Lakshmana put it on to leave Ayodhya for the forest (Valmiki, Ayodhya Kanda 37). Brown, streaked with its fibres, drawn in code.',
    layer: 0,
    fitted: {
      top: { from: 'thigh.L', to: 'spine2', t: 0.55, frontDrop: 0.025 },
      bottom: { from: 'thigh.L', to: 'spine2', t: 0.04 },
      // Tied snug at the waist (a man's waist does not widen under it either), easing out only at its
      // lower edge, to meet the cloth hung from there.
      ease: [
        [0, 0.016],
        [0.3, 0.008],
        [1, 0.004],
      ],
      drape: 40,
      minEase: 0.004,
      detail: 2,
      rolls: { top: 0.006 },
    },
    hanging: [{ kind: 'skirt', bottom: { from: 'shin.L', to: 'foot.L', t: 0.3 }, flare: 1.15, seam: 35, wrap: 0.3, ragged: 0.025, spacing: 0.028, bend: 0.3 }],
    look: { base: '#7b5a3c', border: '#7b5a3c', line: '#7b5a3c', hemBorder: 0, topBorder: 0, silk: 0, hide: { pattern: 'fibre', colour: '#3f2a1a' } },
  },
  {
    id: 'valkala-uttariya',
    name: 'Bark cloth over the shoulder',
    note: 'An upper cloth of bark worn over the left shoulder and across the body to the right hip, its end hanging there: with the bark cloth at the waist, the dress of the exiles.',
    layer: 1,
    fitted: {
      band: { from: { joint: 'upperArm.L', offset: [-0.035, 0.075, 0] }, to: { joint: 'thigh.R', offset: [-0.07, 0.11, 0] }, width: 0.14 },
      region: ['pelvis', 'spine1', 'spine2', 'spine3', 'clavicle.L', 'clavicle.R'],
      ease: [
        [0, 0.008],
        [1, 0.007],
      ],
      drape: 30,
      minEase: 0.004,
      detail: 2,
      rolls: { top: 0.003, edge: 0.003 },
    },
    hanging: [
      { kind: 'strip', from: { joint: 'thigh.R', offset: [-0.1, 0.1, 0.02] }, across: [0, -0.3, 1], width: 0.1, widthEnd: 0.12, length: 0.4, spacing: 0.02, bend: 0.3 },
    ],
    look: { base: '#7b5a3c', border: '#7b5a3c', line: '#7b5a3c', hemBorder: 0, topBorder: 0, silk: 0, hide: { pattern: 'fibre', colour: '#3f2a1a' } },
  },
  {
    id: 'kati-bandha',
    name: 'Girdle (kati-bandha)',
    note: 'A cloth girdle on the hips over the dhoti, dipping low in front, with a loop of cloth hanging on each thigh, as on Chola bronzes. Red silk with gold.',
    layer: 1,
    fitted: {
      // On the hips at the back, dipping low in front.
      top: { from: 'thigh.L', to: 'spine2', t: 0.3, frontDrop: 0.09 },
      bottom: { from: 'thigh.L', to: 'spine2', t: 0.06, frontDrop: 0.09 },
      ease: [
        [0, 0.006],
        [1, 0.005],
      ],
      drape: 30,
      minEase: 0.004,
      detail: 2,
      rolls: { top: 0.003, edge: 0.003 },
    },
    hanging: [
      { kind: 'strip', from: { joint: 'thigh.L', offset: [0, -0.05, 0.1] }, to: { joint: 'thigh.L', offset: [0.09, 0.01, 0] }, across: [0, 1, 0], width: 0.04, length: 0.26, spacing: 0.02, bend: 0.4 },
      { kind: 'strip', from: { joint: 'thigh.R', offset: [0, -0.05, 0.1] }, to: { joint: 'thigh.R', offset: [-0.09, 0.01, 0] }, across: [0, 1, 0], width: 0.04, length: 0.26, spacing: 0.02, bend: 0.4 },
    ],
    look: { base: '#a3161c', border: '#d8a23c', line: '#f0c45a', hemBorder: 0.012, topBorder: 0.012, silk: 0.85 },
  },
];

export const GARMENT_MAP: ReadonlyMap<string, GarmentDef> = new Map(GARMENTS.map((g) => [g.id, g]));
