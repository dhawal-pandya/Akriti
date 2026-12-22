import { OrbitControls, OrthographicCamera } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef, type ComponentRef } from 'react';
import { MOUSE, TOUCH, Vector3, type OrthographicCamera as ThreeOrtho } from 'three';
import { getBodyModel } from '../../data/models/bodyModels';
import { useFigureStore } from '../../store/figureStore';
import {
  CAMERA_FOV_DEG,
  DEFAULT_CAMERA,
  DEFAULT_VIEW_DIRECTION,
  useWorkspaceStore,
  type CameraState,
} from '../../store/workspaceStore';
import { compositionBounds, distanceForZoom, frameSubject, orthoZoomFor } from '../camera/framing';
import { allFigures } from '../../features/figures/compositionActions';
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
  fromZoom: number;
  toZoom: number;
  start: number;
}

/** An orthographic camera stands at least this far back, so nothing in the scene is cut by its near plane. */
const ORTHO_STANDOFF = 9;

const isOrtho = (c: unknown): c is ThreeOrtho => (c as { isOrthographicCamera?: boolean }).isOrthographicCamera === true;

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
  const projection = useWorkspaceStore((s) => s.projection);
  const viewportHeight = useThree((s) => s.size.height);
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

  /** Fits every figure into view along `direction`, centred on the composition. */
  const framedState = (direction: [number, number, number]): CameraState => {
    const { width, height } = getThree().size;
    const bounds = compositionBounds(
      allFigures().map(({ data }) => {
        const scale = data.transform.scale ?? 1;
        const h = (getBodyModel(data.bodyModelId)?.heightM ?? 1.8) * scale;
        // Raised hips (jumps) lift the figure; crouches stay framed as standing height.
        return { x: data.transform.position[0], z: data.transform.position[2], baseY: data.transform.position[1] + Math.max(0, data.hips[1]) * scale, height: h };
      }),
    );
    const framed = frameSubject({ height: bounds.height, width: bounds.width, baseY: bounds.baseY, aspect: width / height, fovDeg: CAMERA_FOV_DEG, direction });
    return {
      position: [round(framed.position[0] + bounds.cx), framed.position[1], round(framed.position[2] + bounds.cz)],
      target: [round(framed.target[0] + bounds.cx), framed.target[1], round(framed.target[2] + bounds.cz)],
    };
  };

  /**
   * A state for the current projection. Views are framed for a perspective camera;
   * an orthographic camera shows the same extent through its zoom and stands further back.
   */
  const forProjection = (state: CameraState): CameraState => {
    const cam = getThree().camera;
    if (!isOrtho(cam)) return { position: state.position, target: state.target };
    const t = new Vector3(...state.target);
    const offset = new Vector3(...state.position).sub(t);
    const d = offset.length() || 1;
    const zoom = state.projection === 'orthographic' && state.zoom ? state.zoom : orthoZoomFor(d, getThree().size.height, CAMERA_FOV_DEG);
    const pos = t.clone().addScaledVector(offset.normalize(), Math.max(d, ORTHO_STANDOFF));
    return { position: [round(pos.x), round(pos.y), round(pos.z)], target: state.target, projection: 'orthographic', zoom: Math.round(zoom * 10) / 10 };
  };

  const moveTo = (requested: CameraState, animate: boolean) => {
    const c = controls.current;
    if (!c) return;
    const state = forProjection(requested);
    const cam = getThree().camera;
    if (!animate) {
      transition.current = null;
      cam.position.set(...state.position);
      if (isOrtho(cam) && state.zoom) {
        cam.zoom = state.zoom;
        cam.updateProjectionMatrix();
      }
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
        fromPos: cam.position.clone(),
        toPos: new Vector3(...state.position),
        fromTarget: c.target.clone(),
        toTarget: new Vector3(...state.target),
        fromZoom: cam.zoom,
        toZoom: state.zoom ?? cam.zoom,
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
    const cam = getThree().camera;
    const offset = cam.position.clone().sub(c.target);
    const pos = target.clone().add(offset);
    moveTo({ position: [pos.x, pos.y, pos.z], target: [target.x, target.y, target.z], ...(isOrtho(cam) ? { projection: 'orthographic' as const, zoom: cam.zoom } : {}) }, true);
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
    if (isOrtho(camera) && t.toZoom !== t.fromZoom) {
      camera.zoom = t.fromZoom + (t.toZoom - t.fromZoom) * e;
      camera.updateProjectionMatrix();
    }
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
      const cam = getThree().camera;
      setCamera({
        position: [round(cam.position.x), round(cam.position.y), round(cam.position.z)],
        target: [round(c.target.x), round(c.target.y), round(c.target.z)],
        ...(isOrtho(cam) ? { projection: 'orthographic' as const, zoom: Math.round(cam.zoom * 10) / 10 } : {}),
      });
    }, SETTLE_MS);
  }

  // A user gesture cancels any running view transition.
  const handleStart = () => {
    transition.current = null;
  };

  // Perspective ↔ orthographic: the new camera takes the old one's place and shows the same extent.
  const orthoStart = useRef<{ position: [number, number, number]; zoom: number } | null>(null);
  const lastProjection = useRef(projection);
  if (projection !== lastProjection.current) {
    lastProjection.current = projection;
    const c = controls.current;
    const cam = getThree().camera;
    if (projection === 'orthographic' && c) {
      const offset = cam.position.clone().sub(c.target);
      const d = offset.length() || 1;
      const pos = c.target.clone().addScaledVector(offset.normalize(), Math.max(d, ORTHO_STANDOFF));
      orthoStart.current = { position: [pos.x, pos.y, pos.z], zoom: orthoZoomFor(d, viewportHeight, CAMERA_FOV_DEG) };
    } else {
      orthoStart.current = null;
    }
  }
  // The last orthographic view and orbit centre: a camera swap re-creates the orbit controls.
  const lastOrtho = useRef<{ zoom: number; position: Vector3 } | null>(null);
  const lastTarget = useRef(new Vector3(...DEFAULT_CAMERA.target));
  useFrame(() => {
    if (controls.current) lastTarget.current.copy(controls.current.target);
    if (isOrtho(camera)) lastOrtho.current = { zoom: camera.zoom, position: camera.position.clone() };
  });
  const swapped = useRef(false);
  useEffect(() => {
    const c = controls.current;
    const cam = getThree().camera;
    if (!c) return;
    // The first run is the mount: the framing above has placed the camera.
    if (!swapped.current) {
      swapped.current = true;
      return;
    }
    c.target.copy(lastTarget.current);
    if (projection === 'perspective' && !isOrtho(cam) && lastOrtho.current) {
      // Back from orthographic: stand where the view was, at the distance that shows what the zoom showed.
      const { zoom, position } = lastOrtho.current;
      const dir = position.clone().sub(c.target).normalize();
      const d = distanceForZoom(zoom, viewportHeight, CAMERA_FOV_DEG);
      cam.position.copy(c.target).addScaledVector(dir, Math.min(14, Math.max(0.3, d)));
      lastOrtho.current = null;
    }
    c.update();
    handleChange();
    invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when the camera is swapped
  }, [projection, camera]);

  const maxZoom = orthoZoomFor(0.3, viewportHeight, CAMERA_FOV_DEG);
  const minZoom = orthoZoomFor(14, viewportHeight, CAMERA_FOV_DEG);
  return (
    <>
    {projection === 'orthographic' && (
      <OrthographicCamera
        makeDefault
        position={orthoStart.current?.position ?? camera.position.toArray()}
        zoom={orthoStart.current?.zoom ?? orthoZoomFor(4, viewportHeight, CAMERA_FOV_DEG)}
        near={0.05}
        far={100}
      />
    )}
    <OrbitControls
      minZoom={minZoom}
      maxZoom={maxZoom}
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
    </>
  );
}
