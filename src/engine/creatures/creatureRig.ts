import { Bone } from 'three';

/**
 * Creatures (Roadmap 2, Phase 14): a four-legged animal's skeleton as data.
 *
 * Each species lists its bones in its rest pose, standing square, in the
 * creature's own space: metres, +Y up, +Z the way it faces, +X its left (as
 * a figure's). A bone's `head` is the joint it turns about; it runs to its
 * first child's head, or to its own `tail` when it has no child. Bones rest
 * unrotated, so a pose's angles are about the creature's own axes.
 */

export type P3 = [number, number, number];

export interface CreatureBoneDef {
  id: string;
  /** The joint the user turns when they turn this bone ("Left knee"). */
  label: string;
  parent: string | null;
  head: P3;
  /** Where a bone with no child ends. */
  tail?: P3;
  /** How far its body reaches round it (a serpent's girth there), so it is grounded on its belly, not its centre. */
  radius?: number;
}

/** Bone weights at a point: bone id → share (summing to 1). */
export type BoneWeights = Array<[string, number]>;

/** Rotation offsets from rest, in degrees, by bone (absent bones at rest). */
export type CreaturePose = Record<string, { x: number; y: number; z: number }>;

/** Where each bone ends: its first child's head, else its tail, else its head. */
export function boneEnds(bones: readonly CreatureBoneDef[]): Map<string, P3> {
  const out = new Map<string, P3>();
  for (const b of bones) {
    const child = bones.find((c) => c.parent === b.id);
    out.set(b.id, child ? child.head : (b.tail ?? b.head));
  }
  return out;
}

/** The bones as a three.js hierarchy at rest, by id (the root first). */
export function buildBones(defs: readonly CreatureBoneDef[]): { bones: Bone[]; byId: Map<string, Bone> } {
  const byId = new Map<string, Bone>();
  const bones: Bone[] = [];
  for (const d of defs) {
    const bone = new Bone();
    bone.name = d.id;
    const parent = d.parent ? defs.find((p) => p.id === d.parent) : undefined;
    if (d.parent && !byId.has(d.parent)) throw new Error(`Bone ${d.id} is listed before its parent ${d.parent}`);
    const base = parent?.head ?? [0, 0, 0];
    bone.position.set(d.head[0] - base[0], d.head[1] - base[1], d.head[2] - base[2]);
    if (d.parent) byId.get(d.parent)!.add(bone);
    byId.set(d.id, bone);
    bones.push(bone);
  }
  return { bones, byId };
}

/** Mirror-symmetric bones in pairs: `X.L` ↔ `X.R`. */
export function sided(base: string, x: number): string {
  return `${base}.${x >= 0 ? 'L' : 'R'}`;
}

/** Channels of a creature skin's per-vertex regions (coat markings), their meaning each species' own (a horse's points, hoof, muzzle, star, dock; a lion's mouth and the skin under its crown hair). */
export const REGIONS = 7;
