import { TransformControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { Euler, MathUtils, Matrix4, Object3D, Quaternion, Vector3, type Group, type Mesh } from 'three';
import { getJointRotation, setJoint } from '../../features/posing/poseActions';
import { beginHistoryGesture, endHistoryGesture } from '../../store/historyStore';
import { useFigureStore } from '../../store/figureStore';
import { setFigureTransform } from '../../features/figures/compositionActions';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { ZERO_ROTATION } from '../../types/pose';
import { jointRotationToQuaternion, quaternionToJointRotation } from '../rigging/jointFrames';
import type { JointHandle } from '../rigging/limbRig';
import { anchorWorld, type FigureParts } from './figureParts';
import { sceneObjectNodes } from './SceneObjects';
import { liveView, publishLiveView } from './liveView';

const COARSE_POINTER = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
/** Larger handles on touch screens; TransformControls sizes in screen space. */
const GIZMO_SIZE = COARSE_POINTER ? 0.95 : 0.8;

const _parentQ = new Quaternion();
const _frame = new Quaternion();
const _q = new Quaternion();

/** Suppresses the "tap empty space → deselect" handler right after a gizmo press. */
export const gizmoPress = { at: 0 };

const startGesture = () => {
  gizmoPress.at = performance.now();
  beginHistoryGesture();
};

/**
 * World rotation of a joint's FRAME (figure axes carried by the parent's
 * current motion): frame = parentWorld · P⁻¹. See jointFrames.ts / limbRig.ts.
 */
export function jointFrameWorld(handle: JointHandle, target: Quaternion): Quaternion {
  (handle.bone.parent ?? handle.bone).getWorldQuaternion(_parentQ);
  return target.copy(_parentQ).multiply(_q.copy(handle.P).invert());
}

/**
 * Rotation gizmo for the selected joint — on the base rig or an additional arm.
 * The gizmo drives an invisible proxy object; each change is converted to an
 * anatomical rotation and written to the store through `setJoint` (same path
 * as the sliders). The proxy is re-synced from the store every frame, so
 * limits are visible while dragging.
 */
export function JointManipulator({ parts, version }: { parts: Pick<FigureParts, 'resolve'>; version: number }) {
  const selection = useWorkspaceStore((s) => s.selection);
  const mode = useWorkspaceStore((s) => s.mode);
  const space = useWorkspaceStore((s) => s.gizmoSpace);
  const placement = useWorkspaceStore((s) => s.gizmoPlacement);
  const invalidate = useThree((s) => s.invalidate);
  const proxy = useMemo(() => new Object3D(), []);
  const marker = useRef<Mesh>(null);

  const jointSel = selection?.kind === 'joint' ? selection : null;
  // `version` changes when arm rigs are created or removed.
  const handle = useMemo(
    () => (jointSel ? parts.resolve({ jointId: jointSel.jointId, limbId: jointSel.limbId }) : null),
    [parts, jointSel?.jointId, jointSel?.limbId, version],
  );
  const jointId = handle && jointSel ? jointSel.jointId : null;
  const limbId = jointSel?.limbId;

  useEffect(() => invalidate(), [handle, mode, space, placement, invalidate]);

  // Share the joint with the corner handle (its own canvas).
  useEffect(() => {
    liveView.joint = handle && jointId ? { handle, jointId, limbId } : null;
    publishLiveView();
    return () => {
      liveView.joint = null;
    };
  }, [handle, jointId, limbId]);

  useFrame(({ camera }) => {
    // After the pose and camera are updated for this frame, the corner handle redraws to match.
    liveView.camera = camera;
    publishLiveView();
    if (!handle || !jointId) return;
    handle.bone.getWorldPosition(proxy.position);
    const r = getJointRotation(jointId, limbId) ?? ZERO_ROTATION;
    jointFrameWorld(handle, _frame);
    proxy.quaternion.copy(_frame).multiply(jointRotationToQuaternion(jointId, r, _q));
    proxy.updateMatrixWorld();
    marker.current?.position.copy(proxy.position);
  });

  const handleChange = () => {
    if (!handle || !jointId) return;
    jointFrameWorld(handle, _frame);
    const local = _frame.invert().multiply(proxy.quaternion);
    setJoint(jointId, quaternionToJointRotation(jointId, local, getJointRotation(jointId, limbId)), limbId);
  };

  if (!handle) return null;
  return (
    <>
      <primitive object={proxy} />
      <mesh ref={marker} renderOrder={10} name="joint-marker">
        <sphereGeometry args={[0.022, 16, 12]} />
        <meshBasicMaterial color="#e0a84f" depthTest={false} transparent opacity={0.95} />
      </mesh>
      {mode === 'edit' && placement === 'body' && (
        <TransformControls
          object={proxy}
          mode="rotate"
          space={space}
          size={GIZMO_SIZE}
          onObjectChange={handleChange}
          onMouseDown={startGesture}
          onMouseUp={endHistoryGesture}
        />
      )}
    </>
  );
}

const _anchor = new Matrix4();
const _local = new Matrix4();
const _pos = new Vector3();
const _scale = new Vector3();
const _rot = new Quaternion();

/**
 * Move / rotate / resize gizmo for the selected item: an attachment (in its
 * joint's frame) or an object standing in the scene (world frame). Resizing
 * is uniform: the handle dragged furthest sets the size.
 */
export function AttachmentManipulator({ parts }: { parts: FigureParts }) {
  const selection = useWorkspaceStore((s) => s.selection);
  const mode = useWorkspaceStore((s) => s.mode);
  const gizmoMode = useWorkspaceStore((s) => s.itemGizmoMode);
  const space = useWorkspaceStore((s) => s.gizmoSpace);
  const invalidate = useThree((s) => s.invalidate);
  const proxy = useMemo(() => new Object3D(), []);
  const id = selection?.kind === 'attachment' ? selection.id : null;
  const active = id !== null && mode === 'edit';

  useEffect(() => invalidate(), [active, gizmoMode, invalidate]);

  /** The rendered object and the frame its transform is expressed in (null = world). */
  const locate = (itemId: string): { object: Object3D; anchor: Matrix4 | null; scale: number; attached: boolean } | null => {
    const store = useFigureStore.getState();
    const a = store.attachments.find((x) => x.id === itemId);
    if (a) {
      const item = parts.items.get(itemId);
      if (!item?.anchor.parent || !anchorWorld(parts, itemId, _anchor)) return null;
      return { object: item.object, anchor: _anchor, scale: a.transform.scale, attached: true };
    }
    const o = store.sceneObjects.find((x) => x.id === itemId);
    const node = sceneObjectNodes.get(itemId);
    return o && node ? { object: node, anchor: null, scale: o.transform.scale, attached: false } : null;
  };

  useFrame(() => {
    if (!active || !id) return;
    const found = locate(id);
    if (!found) return;
    found.object.updateWorldMatrix(true, false);
    found.object.matrixWorld.decompose(proxy.position, proxy.quaternion, _scale);
    proxy.scale.setScalar(gizmoMode === 'scale' ? found.scale : 1);
    proxy.updateMatrixWorld();
  });

  const handleChange = () => {
    if (!id) return;
    const found = locate(id);
    if (!found) return;
    const r4 = (n: number) => Math.round(n * 10000) / 10000 + 0;
    const r1 = (n: number) => Math.round(n * 10) / 10 + 0;
    const store = useFigureStore.getState();
    const current = found.attached ? store.attachments.find((x) => x.id === id)!.transform : store.sceneObjects.find((x) => x.id === id)!.transform;
    if (gizmoMode === 'scale') {
      const s = found.scale;
      const pick = [proxy.scale.x, proxy.scale.y, proxy.scale.z].reduce((best, v) => (Math.abs(v - s) > Math.abs(best - s) ? v : best), s);
      const scale = Math.min(10, Math.max(0.05, r4(pick)));
      if (found.attached) store.updateAttachment(id, { transform: { ...current, scale } });
      else store.updateSceneObject(id, { transform: { ...current, scale } });
      return;
    }
    // proxy (world, unscaled) → frame-local position / rotation.
    _local.compose(proxy.position, proxy.quaternion, _scale.setScalar(1));
    if (found.anchor) _local.premultiply(found.anchor.invert());
    _local.decompose(_pos, _rot, _scale);
    _euler.setFromQuaternion(_rot, 'XYZ');
    const transform = {
      position: [r4(_pos.x), r4(_pos.y), r4(_pos.z)] as [number, number, number],
      rotation: [r1(MathUtils.radToDeg(_euler.x)), r1(MathUtils.radToDeg(_euler.y)), r1(MathUtils.radToDeg(_euler.z))] as [number, number, number],
      scale: current.scale,
    };
    if (found.attached) store.updateAttachment(id, { transform });
    else store.updateSceneObject(id, { transform });
  };

  if (!active) return null;
  return (
    <>
      <primitive object={proxy} />
      <TransformControls
        object={proxy}
        mode={gizmoMode}
        space={gizmoMode === 'scale' ? 'local' : space}
        size={GIZMO_SIZE * 0.8}
        onObjectChange={handleChange}
        onMouseDown={startGesture}
        onMouseUp={endHistoryGesture}
      />
    </>
  );
}

const _euler = new Euler();

/** Move / rotate gizmo for the whole figure (never touches joint rotations). */
export function FigureManipulator({ figure }: { figure: RefObject<Group | null> }) {
  const selection = useWorkspaceStore((s) => s.selection);
  const mode = useWorkspaceStore((s) => s.mode);
  const gizmoMode = useWorkspaceStore((s) => s.figureGizmoMode);
  const space = useWorkspaceStore((s) => s.gizmoSpace);
  const invalidate = useThree((s) => s.invalidate);
  const proxy = useMemo(() => new Object3D(), []);
  const active = selection?.kind === 'figure' && mode === 'edit';

  useEffect(() => invalidate(), [active, gizmoMode, invalidate]);

  useFrame(() => {
    if (!active || !figure.current) return;
    const { position, rotation } = useFigureStore.getState().transform;
    proxy.position.set(...position);
    proxy.rotation.set(...(rotation.map((d) => MathUtils.degToRad(d)) as [number, number, number]), 'XYZ');
    proxy.updateMatrixWorld();
  });

  const handleChange = () => {
    const r2 = (n: number) => Math.round(n * 1000) / 1000;
    const r1 = (n: number) => Math.round(n * 10) / 10 + 0;
    _euler.setFromQuaternion(proxy.quaternion, 'XYZ');
    setFigureTransform({
      position: [r2(proxy.position.x), r2(proxy.position.y), r2(proxy.position.z)],
      rotation: [r1(MathUtils.radToDeg(_euler.x)), r1(MathUtils.radToDeg(_euler.y)), r1(MathUtils.radToDeg(_euler.z))],
    });
  };

  if (!active) return null;
  return (
    <>
      <primitive object={proxy} />
      <TransformControls
        object={proxy}
        mode={gizmoMode}
        space={gizmoMode === 'translate' ? 'world' : space}
        size={GIZMO_SIZE}
        onObjectChange={handleChange}
        onMouseDown={startGesture}
        onMouseUp={endHistoryGesture}
      />
    </>
  );
}
