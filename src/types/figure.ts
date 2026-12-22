import type { CanonicalJointId } from '../engine/rigging/canonicalRig';
import type { Pose, Vec3 } from './pose';

/** Whole-figure placement in the scene. Rotation in degrees (XYZ), position in metres. */
export interface FigureTransform {
  position: [number, number, number];
  rotation: [number, number, number];
}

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
/** Torso joints an additional arm may hang from. */
export type LimbParentJoint = 'spine1' | 'spine2' | 'spine3';

export interface LimbAttach {
  /** The torso joint the arm hangs from (follows its motion). */
  parentJoint: LimbParentJoint;
  offset: Vec3;
  rotation: Vec3;
  scale: number;
}

/** An additional limb instance. Only arms exist so far. */
export interface LimbInstance {
  /** Stable id — never an array index. */
  id: string;
  template: 'arm';
  side: 'L' | 'R';
  attach: LimbAttach;
  visible: boolean;
  /** Rotations of this arm's own joints, keyed by canonical ids of its side (`upperArm.L`, `index2.L`, …). */
  pose: Pose;
}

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
}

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
}

/**
 * The figure's skin colour: a tone on the natural scale (0 = deep ebony,
 * 1 = pale), or any sRGB colour. `null` (in the store and files) means none
 * chosen: neutral clay, or the body's own texture.
 */
export type SkinColour = { mode: 'natural'; tone: number } | { mode: 'custom'; rgb: string };

export const refKey = (ref: JointRef) => (ref.limbId ? `${ref.limbId}/${ref.jointId}` : ref.jointId);
export const sameRef = (a: JointRef, b: JointRef) => a.jointId === b.jointId && (a.limbId ?? null) === (b.limbId ?? null);
