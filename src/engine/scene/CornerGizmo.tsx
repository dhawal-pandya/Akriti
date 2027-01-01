import { TransformControls } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CylinderGeometry, Object3D, Quaternion, Vector3, type Mesh } from 'three';
import { jointRefLabel } from '../../features/figures/labels';
import { getJointRotation, setJoint } from '../../features/posing/poseActions';
import { beginHistoryGesture, endHistoryGesture } from '../../store/historyStore';
import { useFigureStore } from '../../store/figureStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { ZERO_ROTATION } from '../../types/pose';
import { jointRotationToQuaternion, quaternionToJointRotation } from '../rigging/jointFrames';
import { jointFrameWorld } from './Manipulators';
import { liveView, onLiveView } from './liveView';

/** Camera distance and field of view inside the corner panel (the joint sits at the origin). */
const DISTANCE = 4;
const FOV = 30;
/** TransformControls size at which the outer (view) ring nearly fills the panel. */
const SIZE = 2.35;

const _frame = new Quaternion();
const _q = new Quaternion();
const _a = new Vector3();
const _b = new Vector3();
const _up = new Vector3(0, 1, 0);

/**
 * The selected joint's rotation handle, drawn in a small panel in the
 * viewport's corner instead of on the body, so it is never hidden by the
 * figure or too small to grab. Its camera turns with the main camera, so the
 * rings point the same way as on the body. Drags write through `setJoint`,
 * the same path as the sliders (limits and collision included).
 */
function CornerScene({ onReady }: { onReady: () => void }) {
  const invalidate = useThree((s) => s.invalidate);
  const camera = useThree((s) => s.camera);
  const space = useWorkspaceStore((s) => s.gizmoSpace);
  const proxy = useMemo(() => new Object3D(), []);
  const needle = useRef<Mesh>(null);
  // Cone from the joint (origin) out along +Y; turned onto the bone each frame.
  const needleGeometry = useMemo(() => new CylinderGeometry(0.025, 0.08, 0.9, 12, 1).translate(0, 0.45, 0), []);
  useEffect(() => () => needleGeometry.dispose(), [needleGeometry]);

  useEffect(() => onLiveView(invalidate), [invalidate]);
  useEffect(() => invalidate(), [space, invalidate]);

  useFrame(() => {
    const main = liveView.camera;
    if (main) {
      camera.quaternion.copy(main.quaternion);
      camera.position.set(0, 0, DISTANCE).applyQuaternion(main.quaternion);
      camera.updateMatrixWorld();
    }
    const joint = liveView.joint;
    if (!joint) return;
    onReady();
    const r = getJointRotation(joint.jointId, joint.limbId) ?? ZERO_ROTATION;
    jointFrameWorld(joint.handle, _frame);
    proxy.quaternion.copy(_frame).multiply(jointRotationToQuaternion(joint.jointId, r, _q));
    proxy.updateMatrixWorld();
    // A short needle along the bone, so it is clear what turns.
    const bone = joint.handle.bone;
    const child = bone.children.find((c) => (c as { isBone?: boolean }).isBone);
    const n = needle.current;
    if (n) {
      n.visible = !!child;
      if (child) {
        bone.getWorldPosition(_a);
        child.getWorldPosition(_b);
        _b.sub(_a);
        if (_b.lengthSq() > 1e-10) n.quaternion.setFromUnitVectors(_up, _b.normalize());
      }
    }
  });

  const handleChange = () => {
    const joint = liveView.joint;
    if (!joint) return;
    jointFrameWorld(joint.handle, _frame);
    const local = _frame.invert().multiply(proxy.quaternion);
    setJoint(joint.jointId, quaternionToJointRotation(joint.jointId, local, getJointRotation(joint.jointId, joint.limbId)), joint.limbId);
  };

  return (
    <>
      <primitive object={proxy} />
      <mesh ref={needle} name="corner-bone" geometry={needleGeometry}>
        <meshBasicMaterial color="#e0a84f" transparent opacity={0.55} depthTest={false} />
      </mesh>
      <mesh name="corner-joint">
        <sphereGeometry args={[0.09, 16, 12]} />
        <meshBasicMaterial color="#e0a84f" />
      </mesh>
      <TransformControls
        object={proxy}
        mode="rotate"
        space={space}
        size={SIZE}
        onObjectChange={handleChange}
        onMouseDown={beginHistoryGesture}
        onMouseUp={endHistoryGesture}
      />
    </>
  );
}

/** The corner panel: shown in Edit mode while a joint is selected and the handle is set to the corner. */
export function CornerGizmo() {
  const mode = useWorkspaceStore((s) => s.mode);
  const selection = useWorkspaceStore((s) => s.selection);
  const placement = useWorkspaceStore((s) => s.gizmoPlacement);
  const limbs = useFigureStore((s) => s.limbs);
  const [ready, setReady] = useState(false);
  if (mode !== 'edit' || placement !== 'corner' || selection?.kind !== 'joint') return null;
  const label = jointRefLabel({ jointId: selection.jointId, limbId: selection.limbId }, limbs);
  return (
    <div
      data-testid="corner-gizmo"
      data-ready={ready}
      className="pointer-events-auto absolute right-3 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-10 h-36 w-36 overflow-hidden rounded-lg border border-line bg-surface/80 shadow-lg backdrop-blur md:bottom-3 md:h-44 md:w-44"
    >
      <Canvas
        frameloop="demand"
        dpr={[1, 2]}
        camera={{ position: [0, 0, DISTANCE], fov: FOV, near: 0.1, far: 20 }}
        gl={{ alpha: true, antialias: true }}
        style={{ touchAction: 'none' }}
        data-testid="corner-gizmo-canvas"
      >
        <CornerScene onReady={() => !ready && setReady(true)} />
      </Canvas>
      <span className="pointer-events-none absolute top-1 left-2 text-[11px] font-medium text-fg-muted">{label}</span>
    </div>
  );
}
