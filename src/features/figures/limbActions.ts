import { useFigureStore } from '../../store/figureStore';
import { asHistoryStep } from '../../store/historyStore';
import { showNotice } from '../../store/projectStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { HEAD_LAYOUTS, type HeadLayout, type LimbAttach, type LimbInstance, type LimbTemplateId } from '../../types/figure';
import type { Vec3 } from '../../types/pose';
import { createId } from '../projects/projectDocument';
import { mirrorPose } from '../posing/poseOps';

/**
 * Additional-arm and -head operations (ADR 0004). Every operation is a single
 * undo step and keeps references valid: removing a limb removes what was
 * attached to it and clears a selection pointing into it.
 */

/**
 * Practical runtime limits (the data model has none; files allow 64 limbs).
 * Ravana's twenty arms need 18 extra; his ten heads 9.
 */
export const MAX_EXTRA_ARMS = 24;
export const MAX_EXTRA_HEADS = 12;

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
  const limbs = useFigureStore.getState().limbs.filter((l) => l.template === 'arm');
  return side ? limbs.filter((l) => l.side === side) : limbs;
}

export function extraHeads(side?: 'L' | 'R'): LimbInstance[] {
  const limbs = useFigureStore.getState().limbs.filter((l) => l.template === 'head');
  return side ? limbs.filter((l) => l.side === side) : limbs;
}

/** The joint a limb hangs by: an arm's shoulder, a head's neck (selecting it shows the placement). */
export const limbRootJoint = (limb: Pick<LimbInstance, 'template' | 'side'>) => (limb.template === 'head' ? 'neck' : `upperArm.${limb.side}`);

/** User-facing name: the body's own arms and head are "1", extras count on from 2 per side. */
export function limbLabel(limb: LimbInstance, limbs: readonly LimbInstance[]): string {
  const n = limbs.filter((l) => l.side === limb.side && l.template === limb.template).indexOf(limb) + 2;
  return `${limb.side === 'L' ? 'Left' : 'Right'} ${limb.template === 'head' ? 'head' : 'arm'} ${n}`;
}

function newLimb(side: 'L' | 'R', attach: LimbAttach, template: LimbTemplateId = 'arm'): LimbInstance {
  return { id: createId(), template, side, attach: structuredClone(attach), visible: true, pose: {} };
}

function roomFor(count: number): boolean {
  if (extraArms().length + count <= MAX_EXTRA_ARMS) return true;
  showNotice('error', `A figure can have at most ${MAX_EXTRA_ARMS} additional arms.`);
  return false;
}

function roomForHeads(count: number): boolean {
  if (extraHeads().length + count <= MAX_EXTRA_HEADS) return true;
  showNotice('error', `A figure can have at most ${MAX_EXTRA_HEADS} additional heads.`);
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
  const { limbs: all, attachments } = useFigureStore.getState();
  const limbs = all.filter((l) => l.template === 'arm');
  const heads = all.filter((l) => l.template !== 'arm');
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
  const kept = new Set([...next, ...heads].map((l) => l.id));
  const removed = limbs.filter((l) => !kept.has(l.id));
  const lostItems = attachments.filter((a) => a.target.limbId && !kept.has(a.target.limbId)).length;
  asHistoryStep(() => useFigureStore.getState().setLimbs([...next, ...heads]));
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
  asHistoryStep(() => useFigureStore.getState().setLimbs(useFigureStore.getState().limbs.filter((l) => l.template !== 'arm')));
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
  if (limb.template === 'head') {
    const index = k ?? extraHeads(limb.side).indexOf(limb);
    asHistoryStep(() => useFigureStore.getState().updateLimbAttach(limbId, headRowAttach(Math.max(0, index) + 1)));
    return;
  }
  const index = k ?? extraArms(limb.side).indexOf(limb);
  asHistoryStep(() => useFigureStore.getState().updateLimbAttach(limbId, fanAttach(Math.max(0, index))));
}

/** Duplicates an arm or head onto the other side as its mirror image (placement and pose). */
export function mirrorArmToOtherSide(limbId: string): string | null {
  const limb = useFigureStore.getState().limbs.find((l) => l.id === limbId);
  if (!limb || !(limb.template === 'head' ? roomForHeads(1) : roomFor(1))) return null;
  const copy: LimbInstance = { ...structuredClone(limb), id: createId(), side: limb.side === 'L' ? 'R' : 'L', pose: mirrorPose(limb.pose) };
  asHistoryStep(() => useFigureStore.getState().addLimb(copy));
  return copy.id;
}

/** Copies this arm's pose from the base arm on the same side (a head: the body's neck and head). */
export function copyBaseArmPose(limbId: string): void {
  const { limbs, pose } = useFigureStore.getState();
  const limb = limbs.find((l) => l.id === limbId);
  if (!limb) return;
  // A head copies the body's neck and head.
  const armPose = Object.fromEntries(Object.entries(pose).filter(([id]) => (limb.template === 'head' ? id === 'neck' || id === 'head' : id.endsWith(`.${limb.side}`) && isArmJoint(id))));
  asHistoryStep(() => useFigureStore.setState({ limbs: limbs.map((l) => (l.id === limbId ? { ...l, pose: armPose } : l)) }));
}

const ARM_JOINT = /^(upperArm|forearm|hand|thumb\d|index\d|middle\d|ring\d|pinky\d)\./;
const isArmJoint = (id: string) => ARM_JOINT.test(id);

// ---- heads (Roadmap 2, Phase 11) ----------------------------------------------

/**
 * How extra heads are arranged:
 *  - row: side by side, each further out a little lower, further back and
 *    turned outward, so the row sits on the shoulders (Ravana's ten, after
 *    effigies and Pahari pages; Dattatreya's three);
 *  - tiers: a lower row beside the head and the rest in a row above and
 *    behind it;
 *  - around: facing outward round the head, the way Brahma's four faces and
 *    Kartikeya's six are carved.
 */
export { HEAD_LAYOUTS, type HeadLayout };

/**
 * Spacing of a row of heads, centre to centre (metres; a head with its ears
 * is about 0.16 wide). The heads overlap: each one stands a little behind
 * the one inside it and hides most of its neck, as in Pahari paintings,
 * and ten of them span no more than the shoulders and arms.
 */
export const HEAD_SPACING = 0.09;

/** The k-th head out from the body's own (k ≥ 1) in a row. */
export function headRowAttach(k: number): LimbAttach {
  return {
    parentJoint: 'spine3',
    offset: [round(HEAD_SPACING * k), round(-0.012 * k - 0.002 * k * k), round(-0.045 * k)],
    rotation: [0, round(9 * k), round(2 * k)],
    scale: 1,
  };
}

/** Every extra head of a layout of `total` heads (the body's own is one of them), with its side. */
export function headLayout(layout: HeadLayout, total: number): { side: 'L' | 'R'; attach: LimbAttach }[] {
  const extra = Math.max(0, Math.round(total) - 1);
  const out: { side: 'L' | 'R'; attach: LimbAttach }[] = [];
  if (layout === 'row') {
    // The left gets the smaller half (Ravana: four on the left, five on the right).
    const left = Math.floor(extra / 2);
    for (let k = 1; k <= extra - left; k++) {
      if (k <= left) out.push({ side: 'L', attach: headRowAttach(k) });
      out.push({ side: 'R', attach: headRowAttach(k) });
    }
    return out;
  }
  if (layout === 'tiers') {
    // Up to two each side in the lower row; the rest centred in a row above and behind.
    const lower = Math.min(4, extra);
    for (let k = 1; k <= Math.ceil(lower / 2); k++) {
      out.push({ side: 'L', attach: headRowAttach(k) });
      if (out.length < lower) out.push({ side: 'R', attach: headRowAttach(k) });
    }
    const upper = extra - lower;
    for (let i = 0; i < upper; i++) {
      const x = (i - (upper - 1) / 2) * HEAD_SPACING;
      const side = x < 0 ? 'R' : 'L';
      out.push({
        side,
        attach: { parentJoint: 'spine3', offset: [round(Math.abs(x)), 0.2, -0.07], rotation: [-6, round(Math.abs(x) * 40), 0], scale: 0.92 },
      });
    }
    return out;
  }
  // Around: N faces outward round a centre behind the head's middle, the body's face to the front.
  const n = extra + 1;
  const r = n <= 2 ? 0.05 : 0.07;
  for (let i = 1; i < n; i++) {
    const a = (360 * i) / n;
    const turn = a > 180 ? 360 - a : a;
    const side: 'L' | 'R' = a <= 180 ? 'L' : 'R';
    const t = (turn * Math.PI) / 180;
    // Head middle at r from the centre, the neck's base under it (the turn swings the head about the neck).
    const hx = r * Math.sin(t);
    const hz = r * Math.cos(t) - r;
    out.push({ side, attach: { parentJoint: 'spine3', offset: [round(hx), 0, round(hz)], rotation: [0, round(turn), 0], scale: 1 } });
  }
  return out;
}

/** Arranges the figure's heads: `total` heads (the body's own included) in a layout. Existing heads keep their poses and items. */
export function arrangeHeads(layout: HeadLayout, total: number): void {
  const wanted = headLayout(layout, total);
  if (wanted.length > MAX_EXTRA_HEADS) {
    showNotice('error', `A figure can have at most ${MAX_EXTRA_HEADS} additional heads.`);
    return;
  }
  const { limbs, attachments } = useFigureStore.getState();
  const heads = limbs.filter((l) => l.template === 'head');
  const pool = { L: heads.filter((l) => l.side === 'L'), R: heads.filter((l) => l.side === 'R') };
  const next = wanted.map(({ side, attach }) => {
    const keep = pool[side].shift();
    return keep ? { ...keep, attach: structuredClone(attach), visible: true } : newLimb(side, attach, 'head');
  });
  const kept = new Set(next.map((l) => l.id));
  const removed = heads.filter((l) => !kept.has(l.id));
  const lostItems = attachments.filter((a) => a.target.limbId && removed.some((l) => l.id === a.target.limbId)).length;
  asHistoryStep(() => useFigureStore.getState().setLimbs([...limbs.filter((l) => l.template !== 'head'), ...next]));
  clearStaleSelection();
  if (removed.length) {
    showNotice(
      'info',
      `Removed ${removed.length} head${removed.length === 1 ? '' : 's'}${lostItems ? ` and ${lostItems} item${lostItems === 1 ? '' : 's'} on them` : ''}. Undo to restore.`,
    );
  }
}

/** Adds one head on a side, next in its row. Returns its id. */
export function addHead(side: 'L' | 'R'): string | null {
  if (!roomForHeads(1)) return null;
  const limb = newLimb(side, headRowAttach(extraHeads(side).length + 1), 'head');
  asHistoryStep(() => useFigureStore.getState().addLimb(limb));
  return limb.id;
}

export function removeAllHeads(): void {
  if (!extraHeads().length) return;
  asHistoryStep(() => useFigureStore.getState().setLimbs(useFigureStore.getState().limbs.filter((l) => l.template !== 'head')));
  clearStaleSelection();
}

/** Drops a selection that points at an arm or item that no longer exists. */
export function clearStaleSelection(): void {
  const sel = useWorkspaceStore.getState().selection;
  const { limbs, attachments } = useFigureStore.getState();
  if (sel?.kind === 'joint' && sel.limbId && !limbs.some((l) => l.id === sel.limbId)) useWorkspaceStore.getState().select(null);
  if (sel?.kind === 'attachment' && !attachments.some((a) => a.id === sel.id)) useWorkspaceStore.getState().select(null);
}
