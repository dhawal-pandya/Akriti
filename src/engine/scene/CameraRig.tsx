import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef, type ComponentRef } from 'react';
import { MOUSE, TOUCH, Vector3 } from 'three';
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
import { viewDirection } from '../camera/views';
import { getFigureRuntime } from './figureRuntime';

const round = (n: number) => Math.round(n * 1000) / 1000;
const SETTLE_MS = 120;
const TRANSITION_MS = 280;
/** OrbitControls ignores unknown values: used to disable one-finger orbit in Edit mode. */
const NO_TOUCH_ACTION = -1 as TOUCH;

interface Transition {
  fromPos: Vector3;
  toPos: Vector3;
  fromTarget: Vector3;
  toTarget: Vector3;
  start: number;
}

/**
 * Orbit / pan / zoom camera and named views. Gesture mapping (docs/MOBILE_UX.md):
 *  - Camera mode: one finger orbits; two fingers pinch-zoom + pan.
 *  - Edit mode:   one finger is reserved for the gizmo; two fingers zoom + rotate.
 *  - Mouse (both modes): left orbits (the gizmo wins when grabbed), right pans, wheel zooms.
 * The settled camera state is written to the store once motion stops.
 */
export function CameraRig() {
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const camera = useThree((s) => s.camera);
  const invalidate = useThree((s) => s.invalidate);
  const getThree = useThree((s) => s.get);
  const resetToken = useWorkspaceStore((s) => s.cameraResetToken);
  const viewRequest = useWorkspaceStore((s) => s.viewRequest);
  const cameraRequest = useWorkspaceStore((s) => s.cameraRequest);
  const focusRequest = useWorkspaceStore((s) => s.focusRequest);
  const mode = useWorkspaceStore((s) => s.mode);
  const setCamera = useWorkspaceStore((s) => s.setCamera);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const transition = useRef<Transition | null>(null);
  const firstFrame = useRef(true);
  useEffect(() => () => clearTimeout(settleTimer.current), []);

  /** Fits the figure into view along `direction`, centred on the figure's current position. */
  const framedState = (direction: [number, number, number]): CameraState => {
    const { width, height } = getThree().size;
    const { bodyModelId, transform, hips } = useFigureStore.getState();
    const figureHeight = getBodyModel(bodyModelId)?.heightM ?? 1.8;
    const framed = frameSubject({
      height: figureHeight,
      width: figureHeight * 1.05, // T-pose arm span ≈ standing height
      // Raised hips (jumps) lift the figure; crouches stay framed as standing height.
      baseY: transform.position[1] + Math.max(0, hips[1]),
      aspect: width / height,
      fovDeg: CAMERA_FOV_DEG,
      direction,
    });
    const [ox, , oz] = transform.position;
    return {
      position: [round(framed.position[0] + ox), framed.position[1], round(framed.position[2] + oz)],
      target: [round(framed.target[0] + ox), framed.target[1], round(framed.target[2] + oz)],
    };
  };

  const moveTo = (state: CameraState, animate: boolean) => {
    const c = controls.current;
    if (!c) return;
    if (!animate) {
      transition.current = null;
      camera.position.set(...state.position);
      c.target.set(...state.target);
      c.update();
      clearTimeout(settleTimer.current);
      setCamera(state);
    } else {
      // Drain any damping momentum left by the last gesture first; otherwise it
      // keeps nudging the camera during and after the transition, and "reset"
      // would not land exactly on the default view.
      for (let i = 0; i < 120; i++) c.update();
      transition.current = {
        fromPos: camera.position.clone(),
        toPos: new Vector3(...state.position),
        fromTarget: c.target.clone(),
        toTarget: new Vector3(...state.target),
        start: performance.now(),
      };
    }
    invalidate();
  };

  // Default framing on first mount (instant) and on "reset camera" (animated).
  useEffect(() => {
    moveTo(framedState(DEFAULT_VIEW_DIRECTION), !firstFrame.current);
    firstFrame.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs on reset requests only
  }, [resetToken]);

  useEffect(() => {
    if (!viewRequest) return;
    const rotation = useFigureStore.getState().transform.rotation;
    moveTo(framedState(viewDirection(viewRequest.view, rotation)), true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs on view requests only
  }, [viewRequest]);

  // Exact camera restore (opening a saved project). Declared after the default
  // framing so, on first mount, a pending restore wins.
  useEffect(() => {
    if (cameraRequest) moveTo(cameraRequest.state, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs on restore requests only
  }, [cameraRequest]);

  // Centre on a tapped part (or back on the figure), keeping the direction and distance of view.
  useEffect(() => {
    const c = controls.current;
    if (!focusRequest || !c) return;
    const target = focusRequest.target
      ? new Vector3(...focusRequest.target)
      : new Vector3(...framedState(DEFAULT_VIEW_DIRECTION).target);
    if (target.distanceTo(c.target) < 0.005) return;
    const offset = camera.position.clone().sub(c.target);
    const pos = target.clone().add(offset);
    moveTo({ position: [pos.x, pos.y, pos.z], target: [target.x, target.y, target.z] }, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs on focus requests only
  }, [focusRequest]);

  useFrame(() => {
    const t = transition.current;
    const c = controls.current;
    if (!c) return;
    if (!t) {
      // Never inside the body: zooming or orbiting into a part stops just outside its skin.
      const outside = getFigureRuntime()?.keepOutside?.(camera.position, 0.15);
      if (outside) {
        camera.position.copy(outside);
        c.update();
        handleChange();
      }
      return;
    }
    const k = Math.min(1, (performance.now() - t.start) / TRANSITION_MS);
    const e = 1 - (1 - k) ** 3; // ease-out cubic
    camera.position.lerpVectors(t.fromPos, t.toPos, e);
    c.target.lerpVectors(t.fromTarget, t.toTarget, e);
    c.update();
    if (k < 1) {
      invalidate();
    } else {
      transition.current = null;
      handleChange(); // record the final state
    }
  });

  function handleChange() {
    clearTimeout(settleTimer.current);
    settleTimer.current = setTimeout(() => {
      const c = controls.current;
      if (!c || transition.current) return;
      setCamera({
        position: [round(camera.position.x), round(camera.position.y), round(camera.position.z)],
        target: [round(c.target.x), round(c.target.y), round(c.target.z)],
      });
    }, SETTLE_MS);
  }

  // A user gesture cancels any running view transition.
  const handleStart = () => {
    transition.current = null;
  };

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      target={DEFAULT_CAMERA.target}
      enableDamping
      dampingFactor={0.15}
      minDistance={0.3}
      zoomToCursor
      maxDistance={14}
      mouseButtons={{ LEFT: MOUSE.ROTATE, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.PAN }}
      touches={mode === 'edit' ? { ONE: NO_TOUCH_ACTION, TWO: TOUCH.DOLLY_ROTATE } : { ONE: TOUCH.ROTATE, TWO: TOUCH.DOLLY_PAN }}
      onStart={handleStart}
      onChange={handleChange}
    />
  );
}
