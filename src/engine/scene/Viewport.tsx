import { CreatureFigure } from './CreatureFigure';
import { getCreatureBody } from '../creatures/creatureJoints';
import { Grid } from '@react-three/drei';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Component, Suspense, lazy, useEffect, useLayoutEffect, useMemo, type ReactNode } from 'react';
import { Color, Object3D } from 'three';
import { isPhone, useCompositionStore } from '../../store/compositionStore';
import { lightingPreset, type LightingPreset } from '../../data/defaults/lighting';
import { hourPreset } from '../../data/sets/hours';
import { SET_MAP } from '../../data/sets/sets';
import type { SceneSet } from '../../types/set';
import { SetScene } from '../sets/SetScene';
import { CrowdScene } from '../crowd/CrowdScene';
import { MeasureGuide } from './Guides';
import { getBodyModel } from '../../data/models/bodyModels';
import { useFigureStore } from '../../store/figureStore';
import { CAMERA_FOV_DEG, DEFAULT_CAMERA, useWorkspaceStore } from '../../store/workspaceStore';
import { CameraRig } from './CameraRig';
import { FigureModel } from './FigureModel';
import { SceneObjects } from './SceneObjects';
import { gizmoPress } from './Manipulators';
import { ExportBridge } from './ExportBridge';
import { Reflections } from './Reflections';
import { getFigureRuntime } from './figureRuntime';
import { ASSET_MATERIALS } from '../attachments/assetKit';
import { ASSET_MAP, assetReach } from '../../data/assets/catalogue';
import { applyFinish, finishMaterials, isCompositionRoot } from '../materials/finishes';
import { setSceneWind } from '../materials/foliageWind';

/** The horse spike's study view (Phase 14): on the dev server only, never in a build. */
const CreatureStudy = import.meta.env.DEV && new URLSearchParams(location.search).has('study') ? lazy(() => import('./CreatureStudy')) : null;
/** The study shows its creatures alone; `&figures` shows the project's figures beside them (for scale). */
const STUDY_ALONE = !!CreatureStudy && !new URLSearchParams(location.search).has('figures');

const THEME_SCENE = {
  dark: { background: '#1f1e1d', cell: '#3a3734', section: '#57514b', shadow: 0.35 },
  light: { background: '#e8e5e0', cell: '#cfcac3', section: '#b3aca3', shadow: 0.18 },
} as const;

/** Marks the figure as loading while its Suspense boundary is pending. */
function LoadingReporter() {
  const reportModelLoading = useFigureStore((s) => s.reportModelLoading);
  useEffect(() => reportModelLoading(), [reportModelLoading]);
  return null;
}

/** Catches model load/parse errors inside the canvas so the scene keeps running. */
class ModelErrorBoundary extends Component<{ children: ReactNode; resetKey: string; active: boolean }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    if (this.props.active) useFigureStore.getState().reportModelError(message);
  }
  componentDidUpdate(prev: { resetKey: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.failed) this.setState({ failed: false });
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** One figure of the composition: its own load boundary, so a figure that fails never takes the scene down. */
function FigureSlot({ id, active, reduced }: { id: string; active: boolean; reduced: boolean }) {
  const materialMode = useWorkspaceStore((s) => s.materialMode);
  const showSkeleton = useWorkspaceStore((s) => s.showSkeleton);
  const liveBody = useFigureStore((s) => s.bodyModelId);
  const parkedBody = useCompositionStore((s) => s.parked[id]?.bodyModelId);
  const bodyId = active ? liveBody : (parkedBody ?? liveBody);
  // A creature's body (Phase 14): built in code, posed like the figures.
  const creature = getCreatureBody(bodyId);
  if (creature)
    return (
      <ModelErrorBoundary resetKey={creature.id} active={active}>
        <Suspense fallback={active ? <LoadingReporter /> : null}>
          <CreatureFigure key={creature.id} figureId={id} active={active} reduced={reduced} body={creature} showSkeleton={showSkeleton} />
        </Suspense>
      </ModelErrorBoundary>
    );
  const model = getBodyModel(bodyId);
  if (!model) return null;
  return (
    <ModelErrorBoundary resetKey={model.id} active={active}>
      <Suspense fallback={active ? <LoadingReporter /> : null}>
        <FigureModel key={model.id} figureId={id} active={active} reduced={reduced} model={model} materialMode={materialMode} showSkeleton={showSkeleton} />
      </Suspense>
    </ModelErrorBoundary>
  );
}

/** Where the figures stand: the centre and half-size of the floor area they cover. */
function useCompositionExtent(): { centre: [number, number]; half: number } {
  const live = useFigureStore((s) => s.transform);
  const held = useFigureStore((s) => s.attachments);
  const parked = useCompositionStore((s) => s.parked);
  return useMemo(() => {
    const figures = [{ transform: live, attachments: held }, ...Object.values(parked)];
    const spots = figures.map((d) => d.transform);
    const xs = spots.map((t) => t.position[0]);
    const zs = spots.map((t) => t.position[2]);
    // A figure's own reach, or farther where it holds something long (a tree).
    const reach = Math.max(
      ...figures.map((d) => {
        let r = 1.6;
        for (const a of d.attachments) {
          const asset = ASSET_MAP.get(a.assetId);
          if (asset) r = Math.max(r, 0.9 + assetReach(asset) * (a.transform.scale ?? 1));
        }
        return r * (d.transform.scale ?? 1);
      }),
    );
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cz = (Math.min(...zs) + Math.max(...zs)) / 2;
    const half = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) / 2 + reach;
    return { centre: [cx, cz], half };
  }, [live, held, parked]);
}

/** The light: the scene's preset, or with a set, the set's sun by the hour. */
function useScenePreset(): LightingPreset {
  const presetId = useWorkspaceStore((s) => s.lighting);
  const hour = useFigureStore((s) => s.set?.hour);
  const sunFrom = useFigureStore((s) => s.set?.sunFrom);
  return useMemo(() => (hour !== undefined && sunFrom !== undefined ? hourPreset({ hour, sunFrom }) : lightingPreset(presetId)), [presetId, hour, sunFrom]);
}

function SceneLights({ shadowsOn }: { shadowsOn: boolean }) {
  const k = useWorkspaceStore((s) => s.lightIntensity);
  const preset = useScenePreset();
  const presetId = preset.label;
  const { centre, half } = useCompositionExtent();
  const [cx, cz] = centre;
  const target = useMemo(() => new Object3D(), []);
  useLayoutEffect(() => {
    target.position.set(cx, 0.9, cz);
    target.updateMatrixWorld();
  }, [target, cx, cz]);
  const at = (p: [number, number, number]): [number, number, number] => [p[0] + cx, p[1], p[2] + cz];
  const { key, fill, rim, hemisphere } = preset;
  // A low sun throws long shadows: the shadow camera reaches past where they fall.
  const keyDistance = Math.hypot(...key.position);
  const shadowFar = Math.max(14, keyDistance + Math.min(60, 2.4 / Math.max(0.05, key.position[1] / keyDistance)) + half);
  return (
    <>
      <primitive object={target} />
      <hemisphereLight args={[hemisphere.sky, hemisphere.ground, hemisphere.intensity * k]} />
      {key.intensity > 0 && (
        <directionalLight
          key={`${presetId}:${half.toFixed(1)}`}
          castShadow={shadowsOn}
          position={at(key.position)}
          target={target}
          intensity={key.intensity * k}
          color={key.colour}
          shadow-mapSize={[1024, 1024]}
          shadow-bias={-0.0004}
          shadow-normalBias={0.02}
          shadow-radius={key.shadowRadius}
          shadow-camera-left={-half}
          shadow-camera-right={half}
          shadow-camera-top={half + 0.5}
          shadow-camera-bottom={-half}
          shadow-camera-near={0.3}
          shadow-camera-far={shadowFar}
        />
      )}
      {fill && <directionalLight position={at(fill.position)} target={target} intensity={fill.intensity * k} color={fill.colour} />}
      {rim && <directionalLight position={at(rim.position)} target={target} intensity={rim.intensity * k} color={rim.colour} />}
    </>
  );
}

const ITEM_MATERIALS = [...Object.values(ASSET_MATERIALS), ...finishMaterials()];

/** Shows the scene's finish (as it is, bronze or stone) on every figure and item, each frame before drawing. */
function FinishPass() {
  const finish = useWorkspaceStore((s) => s.finish);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => invalidate(), [finish, invalidate]);
  useFrame(({ scene }) => {
    for (const child of scene.children) if (isCompositionRoot(child)) applyFinish(child, finish);
  });
  return null;
}

/** The scene's wind in the leaves of its trees and bushes (Phase 15.5). */
function LeafWind() {
  const wind = useFigureStore((s) => s.wind);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    if (setSceneWind(wind)) invalidate();
  }, [wind, invalidate]);
  return null;
}

/** Reflections for the metals (gold, steel, copper, a bronze finish) under the current light. */
function ItemReflections() {
  const k = useWorkspaceStore((s) => s.lightIntensity);
  return <Reflections preset={useScenePreset()} intensity={k} materials={ITEM_MATERIALS} />;
}

/** The floor: catches shadows (default), shows as a surface, or is absent. Taps on it measure or deselect. */
function Floor({ colour, shadowOpacity, underSet }: { colour: string; shadowOpacity: number; underSet: boolean }) {
  const floor = useWorkspaceStore((s) => s.floor);
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    const w = useWorkspaceStore.getState();
    if (w.guides.measure) {
      const r = (n: number) => Math.round(n * 1e4) / 1e4;
      w.addMeasurePoint([r(e.point.x), 0, r(e.point.z)]);
      return;
    }
    missedTap(e.nativeEvent.clientX, e.nativeEvent.clientY);
  };
  return (
    <mesh rotation-x={-Math.PI / 2} receiveShadow onClick={onClick} name="akriti-floor">
      <planeGeometry args={[30, 30]} />
      {underSet ? (
        // Under a set the floor only takes taps (and a see-through picture's shadows): the set's ground is what shows.
        <meshBasicMaterial colorWrite={false} depthWrite={false} />
      ) : floor === 'solid' ? (
        <meshStandardMaterial color={colour} roughness={0.95} metalness={0} />
      ) : (
        <shadowMaterial transparent opacity={floor === 'shadow' ? shadowOpacity : 0} depthWrite={false} />
      )}
    </mesh>
  );
}

/** How near (pixels) a tap must come to a bone to pick it when it misses the skin: a fingertip on touch screens. */
const NEAR_PX = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches ? 24 : 12;

/**
 * A tap that missed every figure: it picks the joint whose bone runs within a
 * finger's width of it (post-roadmap review #2: thin parts on a phone), or else
 * deselects and re-centres the view on the figures — unless it was a press on a gizmo handle.
 */
function missedTap(clientX?: number, clientY?: number) {
  if (performance.now() - gizmoPress.at <= 400) return;
  const w = useWorkspaceStore.getState();
  const near = clientX !== undefined && clientY !== undefined ? getFigureRuntime()?.nearestJoint?.(clientX, clientY, NEAR_PX) : null;
  if (near) {
    w.pick({ kind: 'joint', jointId: near.jointId, ...(near.limbId ? { limbId: near.limbId } : {}) });
    w.requestFocus(near.world);
    return;
  }
  w.select(null);
  w.requestFocus(null);
}

/** A set is drawn lighter on phones, with Light drawing, or when its detail says so. */
function setLight(set: SceneSet, lightDrawing: boolean): boolean {
  return set.detail === 'light' || lightDrawing || isPhone();
}

/** A colour a little darker (or lighter, on a dark background) than the background, for a solid floor. */
function floorColour(bg: string): string {
  const c = new Color(bg);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s * 0.8, hsl.l > 0.5 ? hsl.l - 0.12 : Math.min(1, hsl.l + 0.08));
  return `#${c.getHexString()}`;
}

export function Viewport() {
  const theme = useWorkspaceStore((s) => s.theme);
  const showGrid = useWorkspaceStore((s) => s.showGrid);
  const capturing = useWorkspaceStore((s) => s.capturing);
  const background = useWorkspaceStore((s) => s.background);
  const setRendererStatus = useWorkspaceStore((s) => s.setRendererStatus);
  const figures = useCompositionStore((s) => s.figures);
  const activeId = useCompositionStore((s) => s.activeId);
  const colors = THEME_SCENE[theme];
  const bg = background ?? colors.background;
  // A phone showing several figures (a project made on a laptop): lighter rendering of the others.
  const reduced = figures.length > 1 && isPhone();
  // Light drawing (Settings → View, for older phones): every figure drawn light, fewer pixels, no shadows or reflections.
  const light = useWorkspaceStore((s) => s.lightDrawing);
  const set = useFigureStore((s) => s.set);
  const setDef = set ? SET_MAP.get(set.id) : undefined;

  return (
    <Canvas
      shadows="percentage"
      dpr={light ? 1 : [1, reduced ? 1.5 : 2]}
      frameloop="demand"
      camera={{ position: DEFAULT_CAMERA.position, fov: CAMERA_FOV_DEG, near: 0.05, far: 400 }}
      gl={{ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false }}
      onCreated={({ gl }) => {
        gl.domElement.addEventListener('webglcontextlost', (e) => {
          e.preventDefault();
          setRendererStatus('lost');
        });
        gl.domElement.addEventListener('webglcontextrestored', () => setRendererStatus('ok'));
      }}
      style={{ touchAction: 'none' }}
      onPointerMissed={(e) => {
        // Measuring keeps the selection: a missed tap does nothing.
        if (!useWorkspaceStore.getState().guides.measure) missedTap(e.clientX, e.clientY);
      }}
      data-testid="viewport-canvas"
    >
      {set && setDef ? <SetScene set={set} def={setDef} light={setLight(set, light)} /> : <color attach="background" args={[bg]} />}
      <CrowdScene light={set ? setLight(set, light) : light || isPhone()} />
      <SceneLights shadowsOn={!light} />
      {!light && <ItemReflections />}
      <FinishPass />
      <LeafWind />
      <Floor colour={floorColour(bg)} shadowOpacity={colors.shadow} underSet={!!setDef} />
      {showGrid && !capturing && (
        <Grid
          position={[0, 0.001, 0]}
          infiniteGrid
          cellSize={0.25}
          sectionSize={1}
          cellThickness={0.6}
          sectionThickness={1}
          cellColor={colors.cell}
          sectionColor={colors.section}
          fadeDistance={16}
          fadeStrength={1.5}
        />
      )}

      {/* Each figure a child of the scene itself (the camera's framing measures those). The study shows its creatures alone: the figures load, hidden. */}
      {STUDY_ALONE ? (
        <group visible={false}>
          {figures.map((f) => (
            <FigureSlot key={f.id} id={f.id} active={f.id === activeId} reduced />
          ))}
        </group>
      ) : (
        figures.map((f) => <FigureSlot key={f.id} id={f.id} active={f.id === activeId} reduced={light || (reduced && f.id !== activeId)} />)
      )}
      <SceneObjects />
      {CreatureStudy && (
        <Suspense fallback={null}>
          <CreatureStudy />
        </Suspense>
      )}
      {!capturing && <MeasureGuide />}
      <ExportBridge />

      <CameraRig />
    </Canvas>
  );
}
