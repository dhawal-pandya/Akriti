import type { Camera } from 'three';
import type { CanonicalJointId } from '../rigging/canonicalRig';
import type { JointHandle } from '../rigging/limbRig';

/**
 * What the main viewport shares with the corner joint handle, which draws in
 * its own small canvas: the camera's orientation and the selected joint.
 * Runtime only; nothing here is saved.
 */
export const liveView = {
  /** The main viewport's camera (read when the corner draws, after the main frame has settled it). */
  camera: null as Camera | null,
  joint: null as { handle: JointHandle; jointId: CanonicalJointId; limbId?: string } | null,
};

const listeners = new Set<() => void>();

/** Called after every frame the main viewport draws. */
export function publishLiveView(): void {
  for (const l of listeners) l();
}

export function onLiveView(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
