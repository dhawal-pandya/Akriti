import { OrbitControls } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useEffect, useRef, type ComponentRef } from 'react';
import { MOUSE, TOUCH } from 'three';
import { getBodyModel } from '../../data/models/bodyModels';
import { useFigureStore } from '../../store/figureStore';
import {
  CAMERA_FOV_DEG,
  DEFAULT_CAMERA,
  DEFAULT_VIEW_DIRECTION,
  useWorkspaceStore,
  type CameraState,
} from '../../store/workspaceStore';
import { frameSubject } from '../camera/framing';

const round = (n: number) => Math.round(n * 1000) / 1000;
const SETTLE_MS = 120;

/**
 * Orbit / pan / zoom camera. Gesture mapping (see docs/MOBILE_UX.md):
 *  - mouse: left = orbit, right = pan, wheel/middle = zoom
 *  - touch: one finger = orbit, two fingers = pinch-zoom + pan
 * The settled camera state is written to the workspace store once motion
 * stops, so it can later be saved with a project.
 */
export function CameraRig() {
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const camera = useThree((s) => s.camera);
  const invalidate = useThree((s) => s.invalidate);
  const getThree = useThree((s) => s.get);
  const resetToken = useWorkspaceStore((s) => s.cameraResetToken);
  const setCamera = useWorkspaceStore((s) => s.setCamera);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(settleTimer.current), []);

  // Frame the figure on first mount and whenever a reset is requested — not on
  // every resize, so a chosen view survives a device rotation.
  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    const { width, height } = getThree().size;
    const figureHeight = getBodyModel(useFigureStore.getState().bodyModelId)?.heightM ?? 1.8;
    const framed = frameSubject({
      height: figureHeight,
      width: figureHeight * 1.05, // T-pose arm span ≈ standing height
      aspect: width / height,
      fovDeg: CAMERA_FOV_DEG,
      direction: DEFAULT_VIEW_DIRECTION,
    });
    camera.position.set(...framed.position);
    c.target.set(...framed.target);
    c.update();
    clearTimeout(settleTimer.current);
    setCamera(framed);
    invalidate();
  }, [resetToken, camera, getThree, invalidate, setCamera]);

  // Record the camera once motion settles. Not on "end": damping keeps the
  // camera moving after the gesture ends, and wheel zoom has no drag phase.
  const handleChange = () => {
    clearTimeout(settleTimer.current);
    settleTimer.current = setTimeout(() => {
      const c = controls.current;
      if (!c) return;
      const state: CameraState = {
        position: [round(camera.position.x), round(camera.position.y), round(camera.position.z)],
        target: [round(c.target.x), round(c.target.y), round(c.target.z)],
      };
      setCamera(state);
    }, SETTLE_MS);
  };

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      target={DEFAULT_CAMERA.target}
      enableDamping
      dampingFactor={0.15}
      minDistance={0.4}
      maxDistance={14}
      maxPolarAngle={Math.PI * 0.98}
      mouseButtons={{ LEFT: MOUSE.ROTATE, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.PAN }}
      touches={{ ONE: TOUCH.ROTATE, TWO: TOUCH.DOLLY_PAN }}
      onChange={handleChange}
    />
  );
}
