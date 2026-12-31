import type { CanonicalJointId } from '../engine/rigging/canonicalRig';
import type { Pose, Vec3 } from './pose';
import type { BodyShape } from './bodyShape';

/** Whole-figure placement in the scene. Rotation in degrees (XYZ), position in metres. */
export interface FigureTransform {
  position: [number, number, number];
  rotation: [number, number, number];
  /** Uniform size of the whole figure (Phase 6); absent = 1. Joint data is unaffected. */
  scale?: number;
  /**
   * The creature figure this one rides (Phase 14, task 9). Its position and rotation
   * are then on the creature's seat, about the rider's pelvis: zero sits it in the
   * saddle, and it moves as the creature moves.
   */
  rides?: string;
}

/** Whole-figure size limits (a giant deity beside small attendants). */
export const FIGURE_SCALE_RANGE = [0.25, 4] as const;


export const IDENTITY_TRANSFORM: Readonly<FigureTransform> = Object.freeze({
  position: [0, 0, 0] as [number, number, number],
  rotation: [0, 0, 0] as [number, number, number],
});

/**
 * Where an additional arm attaches, relative to the base shoulder on the same
 * side, in side-symmetric figure terms (ADR 0004):
 *  - offset: [out (+away from the midline), up, forward] in metres;
 *  - rotation: shoulder orientation with the upper arm's anatomical axes
 *    [twist, swing forward, raise] in degrees;
 *  - scale: uniform arm length/proportion (1 = same as the body's arms).
 * Mirroring an arm only flips its side.
 */
/** Torso joints an additional limb may hang from. */
export type LimbParentJoint = 'spine1' | 'spine2' | 'spine3';

export interface LimbAttach {
  /** The torso joint the arm hangs from (follows its motion). */
  parentJoint: LimbParentJoint;
  offset: Vec3;
  rotation: Vec3;
  scale: number;
}

/** What an additional limb is: an arm, or a head on its own neck (Roadmap 2, Phase 11). */
export type LimbTemplateId = 'arm' | 'head';

/**
 * An additional limb instance: an arm, or a head. A head is placed like an
 * arm, from the base of the body's neck: `offset` [out, up, forward] and
 * `rotation` [nod, turn out, tilt out] in degrees (mirrored on the right),
 * `scale` its size.
 */
export interface LimbInstance {
  /** Stable id — never an array index. */
  id: string;
  template: LimbTemplateId;
  side: 'L' | 'R';
  attach: LimbAttach;
  visible: boolean;
  /**
   * Rotations of this limb's own joints: an arm's keyed by canonical ids of
   * its side (`upperArm.L`, `index2.L`, …); a head's by `neck` and `head`.
   */
  pose: Pose;
}

/** How a figure's extra heads are arranged (see `headLayout`). */
export const HEAD_LAYOUTS = ['row', 'tiers', 'around'] as const;
export type HeadLayout = (typeof HEAD_LAYOUTS)[number];

export const isArm = (l: LimbInstance) => l.template === 'arm';
export const isHead = (l: LimbInstance) => l.template === 'head';

/** A joint of the base rig (`limbId` absent) or of an additional limb. */
export interface JointRef {
  jointId: CanonicalJointId;
  limbId?: string;
}

export interface AttachmentTransform {
  /** Metres, in the joint's frame (figure axes carried by the joint). */
  position: Vec3;
  /** Degrees, XYZ order, in the same frame. */
  rotation: Vec3;
  scale: number;
}

/** A catalogue asset (hair, crown, held object…) attached to a joint. */
export interface Attachment {
  id: string;
  assetId: string;
  target: JointRef;
  transform: AttachmentTransform;
  visible: boolean;
  /** Hair settings (Phase 5.8, hair items only); missing values use the style's defaults. */
  hair?: HairParams;
  /** The metal of a piece of jewellery (Phase 11); missing = gold. */
  metal?: ItemMetal;
  /** The cloth or leather of a creature's trappings (Phase 14), `#rrggbb`; missing = the piece's own. */
  colour?: string;
}

export const ITEM_METALS = ['gold', 'silver'] as const;
export type ItemMetal = (typeof ITEM_METALS)[number];

/** How a head of hair is grown and draped (Phase 5.8). */
export interface HairParams {
  /** Multiplier on the style’s length (0.2–2.5). */
  length?: number;
  /** 0 flat … 1 full. */
  volume?: number;
  /** 0 straight … 1 tight curls. */
  curl?: number;
  /** 0 straight … 1 deep waves. A tail: 0 smooth … 1 lashing, an S along it. */
  wave?: number;
  /** A tail (Phase 13.9): swung towards the figure's left (+1) or right (−1), 0 straight behind. */
  swing?: number;
  parting?: 'centre' | 'left' | 'right' | 'none';
  /** sRGB `#rrggbb`. */
  colour?: string;
  /** 0 neat … 1 wild loose strands. */
  flyaways?: number;
  /** Where a ponytail is tied: 0 high on the crown … 1 at the nape. */
  tie?: number;
}

/** Static wind (Phase 5.8): a frozen moment, for hair and flowing items. */
export interface Wind {
  /** Direction the wind blows towards, degrees about the vertical: 0 = +Z (towards the default camera), 90 = +X. */
  direction: number;
  /** 0 calm … 1 strong (pushes as hard as gravity pulls). */
  strength: number;
}

/** No wind (the default). */
export const STILL_AIR: Wind = { direction: 90, strength: 0 };

/**
 * A catalogue asset standing on its own in the scene (detached from any body):
 * transform in world space (metres, degrees XYZ). Ids share one namespace with
 * attachments, so an item keeps its id when it is detached or re-attached.
 */
export interface SceneObject {
  id: string;
  assetId: string;
  transform: AttachmentTransform;
  visible: boolean;
  metal?: ItemMetal;
}

/**
 * The figure's skin colour: a tone on the natural scale (0 = deep ebony,
 * 1 = pale), or any sRGB colour. `null` (in the store and files) means none
 * chosen: neutral clay, or the body's own texture.
 */
export type SkinColour = { mode: 'natural'; tone: number } | { mode: 'custom'; rgb: string } | { mode: 'coat'; coat: string };

export const refKey = (ref: JointRef) => (ref.limbId ? `${ref.limbId}/${ref.jointId}` : ref.jointId);
export const sameRef = (a: JointRef, b: JointRef) => a.jointId === b.jointId && (a.limbId ?? null) === (b.limbId ?? null);

/**
 * Everything that describes one figure of a composition (Phase 6), as plain data.
 * The figure being edited lives in the figure store; the others are kept as these
 * records in the composition store and swap in when selected.
 */
/** A face expression (Roadmap 2, Phase 9): one of the face shapes, at a strength from 0 to 1. */
export interface FaceExpression {
  expression: 'serene' | 'smile' | 'fierce';
  amount: number;
}

/**
 * Colours of the face and body beyond the skin (Roadmap 2, Phase 9.5), each
 * `#rrggbb` or null (as modelled): the irises, the bare face, the lips, the
 * eyelids, the palms and fingertips, and the soles.
 */
export interface BodyColours {
  eyes: string | null;
  /** The bare face round the eyes, nose and mouth (Phase 13.5): a vanara's face. */
  face: string | null;
  lips: string | null;
  lids: string | null;
  hands: string | null;
  feet: string | null;
}

/**
 * A garment worn by a figure (Roadmap 2, Phase 10): which garment from the
 * catalogue, and its colours (null: the garment's own).
 */
export interface GarmentInstance {
  id: string;
  garmentId: string;
  /** The cloth, its border, and its woven flowers (buti, where it has them). */
  colours: { base: string | null; border: string | null; motif: string | null } | null;
  /** Its weave (Phase 13.8; data/garments/weaves.ts), replacing the garment's own pattern; null: the garment's. */
  weave: string | null;
}

export interface FigureData {
  bodyModelId: string;
  pose: Pose;
  hips: Vec3;
  transform: FigureTransform;
  limbs: LimbInstance[];
  attachments: Attachment[];
  skin: SkinColour | null;
  shape: BodyShape | null;
  /** null: the body's own neutral face. */
  face: FaceExpression | null;
  /** null: every part as modelled. */
  colours: BodyColours | null;
  /** Garments worn (Phase 10), innermost first. */
  garments: GarmentInstance[];
}

/** A figure's entry in the composition (display order). */
export interface FigureEntry {
  id: string;
  name: string;
}
