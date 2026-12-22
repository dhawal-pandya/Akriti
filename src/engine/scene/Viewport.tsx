import { Grid } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { Component, Suspense, useEffect, type ReactNode } from 'react';
import { getBodyModel } from '../../data/models/bodyModels';
import { useFigureStore } from '../../store/figureStore';
import { CAMERA_FOV_DEG, DEFAULT_CAMERA, useWorkspaceStore } from '../../store/workspaceStore';
import { CameraRig } from './CameraRig';
import { FigureModel } from './FigureModel';
import { SceneObjects } from './SceneObjects';
import { gizmoPress } from './Manipulators';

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
class ModelErrorBoundary extends Component<{ children: ReactNode; resetKey: string }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    useFigureStore.getState().reportModelError(message);
  }
  componentDidUpdate(prev: { resetKey: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.failed) this.setState({ failed: false });
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function Viewport() {
  const theme = useWorkspaceStore((s) => s.theme);
  const materialMode = useWorkspaceStore((s) => s.materialMode);
  const showSkeleton = useWorkspaceStore((s) => s.showSkeleton);
  const showGrid = useWorkspaceStore((s) => s.showGrid);
  const setRendererStatus = useWorkspaceStore((s) => s.setRendererStatus);
  const bodyModelId = useFigureStore((s) => s.bodyModelId);
  const model = getBodyModel(bodyModelId);
  const colors = THEME_SCENE[theme];

  return (
    <Canvas
      shadows="percentage"
      dpr={[1, 2]}
      frameloop="demand"
      camera={{ position: DEFAULT_CAMERA.position, fov: CAMERA_FOV_DEG, near: 0.05, far: 100 }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => {
        gl.domElement.addEventListener('webglcontextlost', (e) => {
          e.preventDefault();
          setRendererStatus('lost');
        });
        gl.domElement.addEventListener('webglcontextrestored', () => setRendererStatus('ok'));
      }}
      style={{ touchAction: 'none' }}
      onPointerMissed={() => {
        // A tap on empty space deselects — unless it was a press on a gizmo handle.
        // It also re-centres the view on the whole figure (a tapped part had become the centre).
        if (performance.now() - gizmoPress.at > 400) {
          const w = useWorkspaceStore.getState();
          w.select(null);
          w.requestFocus(null);
        }
      }}
      data-testid="viewport-canvas"
    >
      <color attach="background" args={[colors.background]} />
      <hemisphereLight args={['#fffaf2', '#5a534c', 0.9]} />
      <directionalLight
        castShadow
        position={[2.2, 4.2, 3.0]}
        intensity={2.2}
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-camera-left={-2}
        shadow-camera-right={2}
        shadow-camera-top={2.5}
        shadow-camera-bottom={-1}
        shadow-camera-near={0.5}
        shadow-camera-far={12}
      />
      <directionalLight position={[-3, 2.5, -2.5]} intensity={0.7} color="#dfe8ff" />

      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[30, 30]} />
        <shadowMaterial transparent opacity={colors.shadow} />
      </mesh>
      {showGrid && (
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

      {model && (
        <ModelErrorBoundary resetKey={model.id}>
          <Suspense fallback={<LoadingReporter />}>
            <FigureModel key={model.id} model={model} materialMode={materialMode} showSkeleton={showSkeleton} />
          </Suspense>
        </ModelErrorBoundary>
      )}
      <SceneObjects />

      <CameraRig />
    </Canvas>
  );
}
