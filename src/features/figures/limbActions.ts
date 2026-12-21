import { useFigureStore } from '../../store/figureStore';
import { asHistoryStep } from '../../store/historyStore';
import { showNotice } from '../../store/projectStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import type { LimbAttach, LimbInstance } from '../../types/figure';
import type { Vec3 } from '../../types/pose';
import { createId } from '../projects/projectDocument';
import { mirrorPose } from '../posing/poseOps';

/**
 * Additional-arm operations (ADR 0004). Every operation is a single undo step
 * and keeps references valid: removing an arm removes what was attached to it
 * and clears a selection pointing into it.
 */

/** Practical runtime limit (the data model has none; files allow up to 64). */
export const MAX_EXTRA_ARMS = 16;

export const DEFAULT_ATTACH: LimbAttach = { parentJoint: 'spine3', offset: [0, 0, 0], rotation: [0, 0, 0], scale: 1 };

/**
 * Placement of the k-th additional arm on a side (k = 0 for the first extra
 * arm): a fan around the shoulder, alternating above and below the natural
 * arm, each layer slightly further behind so the arms do not collide.
 */
export function fanAttach(k: number): LimbAttach {
  const layer = Math.floor(k / 2) + 1;
  const up = k % 2 === 0;
  const raise = (up ? 1 : -1) * 28 * layer;
  return {
    parentJoint: 'spine3',
    offset: [round(-0.012 * layer), round(up ? 0.012 * layer : -0.022 * layer), round(-0.035 * layer)],
    rotation: [0, round(-6 * layer), raise],
    scale: 1,
  };
}

const round = (n: number) => Math.round(n * 1000) / 1000 + 0;

export function extraArms(side?: 'L' | 'R'): LimbInstance[] {
  const limbs = useFigureStore.getState().limbs;
  return side ? limbs.filter((l) => l.side === side) : limbs;
}

/** User-facing name: base arms are "1", extras count on from 2 per side. */
export function limbLabel(limb: LimbInstance, limbs: readonly LimbInstance[]): string {
  const n = limbs.filter((l) => l.side === limb.side).indexOf(limb) + 2;
  return `${limb.side === 'L' ? 'Left' : 'Right'} arm ${n}`;
}

function newLimb(side: 'L' | 'R', attach: LimbAttach): LimbInstance {
  return { id: createId(), template: 'arm', side, attach: structuredClone(attach), visible: true, pose: {} };
}

function roomFor(count: number): boolean {
  if (extraArms().length + count <= MAX_EXTRA_ARMS) return true;
  showNotice('error', `A figure can have at most ${MAX_EXTRA_ARMS} additional arms.`);
  return false;
}

/** Adds one arm on a side, in the next free fan position. Returns its id. */
export function addArm(side: 'L' | 'R'): string | null {
  if (!roomFor(1)) return null;
  const limb = newLimb(side, fanAttach(extraArms(side).length));
  asHistoryStep(() => useFigureStore.getState().addLimb(limb));
  return limb.id;
}

/** Adds a symmetric pair (left + right). Returns their ids. */
export function addArmPair(): [string, string] | null {
  if (!roomFor(2)) return null;
  const k = Math.max(extraArms('L').length, extraArms('R').length);
  const l = newLimb('L', fanAttach(k));
  const r = newLimb('R', fanAttach(k));
  asHistoryStep(() => {
    const store = useFigureStore.getState();
    store.addLimb(l);
    store.addLimb(r);
  });
  return [l.id, r.id];
}

/** Sets the total arm count (2, 4, 6, 8 …) as symmetric pairs in the fan arrangement. Existing arms keep their poses. */
export function arrangeArms(totalArms: number): void {
  const pairs = Math.max(0, Math.floor((totalArms - 2) / 2));
  if (pairs * 2 > MAX_EXTRA_ARMS) {
    showNotice('error', `A figure can have at most ${MAX_EXTRA_ARMS} additional arms.`);
    return;
  }
  const { limbs, attachments } = useFigureStore.getState();
  const next: LimbInstance[] = [];
  for (const side of ['L', 'R'] as const) {
    const existing = limbs.filter((l) => l.side === side);
    for (let k = 0; k < pairs; k++) {
      const keep = existing[k];
      next.push(keep ? { ...keep, attach: fanAttach(k), visible: true } : newLimb(side, fanAttach(k)));
    }
  }
  // Interleave L/R so the list reads pair by pair.
  next.sort((a, b) => order(next, a) - order(next, b));
  const kept = new Set(next.map((l) => l.id));
  const removed = limbs.filter((l) => !kept.has(l.id));
  const lostItems = attachments.filter((a) => a.target.limbId && !kept.has(a.target.limbId)).length;
  asHistoryStep(() => useFigureStore.getState().setLimbs(next));
  clearStaleSelection();
  if (removed.length) {
    showNotice(
      'info',
      `Removed ${removed.length} arm${removed.length === 1 ? '' : 's'}${lostItems ? ` and ${lostItems} held item${lostItems === 1 ? '' : 's'}` : ''}. Undo to restore.`,
    );
  }
}

function order(list: LimbInstance[], l: LimbInstance) {
  const k = list.filter((x) => x.side === l.side).indexOf(l);
  return k * 2 + (l.side === 'L' ? 0 : 1);
}

export function removeArm(limbId: string): void {
  asHistoryStep(() => useFigureStore.getState().removeLimb(limbId));
  clearStaleSelection();
}

export function removeAllArms(): void {
  if (!extraArms().length) return;
  asHistoryStep(() => useFigureStore.getState().setLimbs([]));
  clearStaleSelection();
}

export function setArmVisible(limbId: string, visible: boolean): void {
  asHistoryStep(() => useFigureStore.getState().setLimbVisible(limbId, visible));
}

/** Continuous edit (slider / number field): coalesced into one undo step by the history store. */
export function setArmAttach(limbId: string, patch: Partial<LimbAttach>): void {
  useFigureStore.getState().updateLimbAttach(limbId, patch);
}

export function setArmAttachAxis(limbId: string, field: 'offset' | 'rotation', axis: 0 | 1 | 2, value: number): void {
  if (!Number.isFinite(value)) return;
  const limb = useFigureStore.getState().limbs.find((l) => l.id === limbId);
  if (!limb) return;
  const v = [...limb.attach[field]] as Vec3;
  v[axis] = value;
  setArmAttach(limbId, { [field]: v });
}

export function resetArmAttach(limbId: string, k?: number): void {
  const limb = useFigureStore.getState().limbs.find((l) => l.id === limbId);
  if (!limb) return;
  const index = k ?? extraArms(limb.side).indexOf(limb);
  asHistoryStep(() => useFigureStore.getState().updateLimbAttach(limbId, fanAttach(Math.max(0, index))));
}

/** Duplicates an arm onto the other side as its mirror image (placement and pose). */
export function mirrorArmToOtherSide(limbId: string): string | null {
  const limb = useFigureStore.getState().limbs.find((l) => l.id === limbId);
  if (!limb || !roomFor(1)) return null;
  const copy: LimbInstance = { ...structuredClone(limb), id: createId(), side: limb.side === 'L' ? 'R' : 'L', pose: mirrorPose(limb.pose) };
  asHistoryStep(() => useFigureStore.getState().addLimb(copy));
  return copy.id;
}

/** Copies this arm's pose from the base arm on the same side (a starting point for a new arm). */
export function copyBaseArmPose(limbId: string): void {
  const { limbs, pose } = useFigureStore.getState();
  const limb = limbs.find((l) => l.id === limbId);
  if (!limb) return;
  const armPose = Object.fromEntries(Object.entries(pose).filter(([id]) => id.endsWith(`.${limb.side}`) && isArmJoint(id)));
  asHistoryStep(() => useFigureStore.setState({ limbs: limbs.map((l) => (l.id === limbId ? { ...l, pose: armPose } : l)) }));
}

const ARM_JOINT = /^(upperArm|forearm|hand|thumb\d|index\d|middle\d|ring\d|pinky\d)\./;
const isArmJoint = (id: string) => ARM_JOINT.test(id);

/** Drops a selection that points at an arm or item that no longer exists. */
export function clearStaleSelection(): void {
  const sel = useWorkspaceStore.getState().selection;
  const { limbs, attachments } = useFigureStore.getState();
  if (sel?.kind === 'joint' && sel.limbId && !limbs.some((l) => l.id === sel.limbId)) useWorkspaceStore.getState().select(null);
  if (sel?.kind === 'attachment' && !attachments.some((a) => a.id === sel.id)) useWorkspaceStore.getState().select(null);
}
