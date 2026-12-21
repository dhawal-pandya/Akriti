import { TransformControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { Euler, MathUtils, Object3D, Quaternion, type Group, type Mesh } from 'three';
import { setJoint } from '../../features/posing/poseActions';
import { beginHistoryGesture, endHistoryGesture } from '../../store/historyStore';
import { useFigureStore } from '../../store/figureStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { ZERO_ROTATION } from '../../types/pose';
import { jointRotationToQuaternion, quaternionToJointRotation } from '../rigging/jointFrames';
import type { RigBinding } from '../rigging/rigBinding';

const COARSE_POINTER = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
/** Larger handles on touch screens; TransformControls sizes in screen space. */
const GIZMO_SIZE = COARSE_POINTER ? 0.95 : 0.8;

const _parentQ = new Quaternion();
const _frame = new Quaternion();
const _q = new Quaternion();

/** Suppresses the "tap empty space → deselect" handler right after a gizmo press. */
export const gizmoPress = { at: 0 };

/**
 * World rotation of a joint's FRAME (figure axes carried by the parent's
 * current motion): frame = parentWorld · parentRest⁻¹. See jointFrames.ts.
 */
function jointFrameWorld(binding: RigBinding, id: string, target: Quaternion): Quaternion {
  const bone = binding.bones.get(id)!;
  const parentRest = binding.parentRestInRoot.get(id)!;
  (bone.parent ?? binding.root).getWorldQuaternion(_parentQ);
  return target.copy(_parentQ).multiply(_q.copy(parentRest).invert());
}

/**
 * Rotation gizmo for the selected joint. The gizmo drives an invisible proxy
 * object; each change is converted to an anatomical rotation and written to
 * the store through `setJoint` (same path as the sliders). The proxy is
 * re-synced from the store every frame, so limits are visible while dragging.
 */
export function JointManipulator({ binding }: { binding: RigBinding }) {
  const selection = useWorkspaceStore((s) => s.selection);
  const mode = useWorkspaceStore((s) => s.mode);
  const space = useWorkspaceStore((s) => s.gizmoSpace);
  const invalidate = useThree((s) => s.invalidate);
  const proxy = useMemo(() => new Object3D(), []);
  const marker = useRef<Mesh>(null);

  const jointId = selection?.kind === 'joint' && binding.bones.has(selection.jointId) ? selection.jointId : null;

  useEffect(() => invalidate(), [jointId, mode, space, invalidate]);

  useFrame(() => {
    if (!jointId) return;
    const bone = binding.bones.get(jointId)!;
    bone.getWorldPosition(proxy.position);
    const r = useFigureStore.getState().pose[jointId] ?? ZERO_ROTATION;
    jointFrameWorld(binding, jointId, _frame);
    proxy.quaternion.copy(_frame).multiply(jointRotationToQuaternion(jointId, r, _q));
    proxy.updateMatrixWorld();
    marker.current?.position.copy(proxy.position);
  });

  const handleChange = () => {
    if (!jointId) return;
    jointFrameWorld(binding, jointId, _frame);
    const local = _frame.invert().multiply(proxy.quaternion);
    setJoint(jointId, quaternionToJointRotation(jointId, local));
  };

  if (!jointId) return null;
  return (
    <>
      <primitive object={proxy} />
      <mesh ref={marker} renderOrder={10} name="joint-marker">
        <sphereGeometry args={[0.022, 16, 12]} />
        <meshBasicMaterial color="#e0a84f" depthTest={false} transparent opacity={0.95} />
      </mesh>
      {mode === 'edit' && (
        <TransformControls
          object={proxy}
          mode="rotate"
          space={space}
          size={GIZMO_SIZE}
          onObjectChange={handleChange}
          onMouseDown={() => {
            gizmoPress.at = performance.now();
            beginHistoryGesture();
          }}
          onMouseUp={endHistoryGesture}
        />
      )}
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
    useFigureStore.getState().setTransform({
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
        onMouseDown={() => {
            gizmoPress.at = performance.now();
            beginHistoryGesture();
          }}
          onMouseUp={endHistoryGesture}
      />
    </>
  );
}
