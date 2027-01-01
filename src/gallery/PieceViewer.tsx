import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls, useGLTF } from '@react-three/drei';
import { Box3, Object3D, PerspectiveCamera, Vector3, type Material, type Mesh } from 'three';
import { ErrorBoundary } from '../components/common/ErrorBoundary';
import { lightingPreset, type LightingPreset } from '../data/defaults/lighting';
import { hourPreset } from '../data/sets/hours';
import { SET_MAP } from '../data/sets/sets';
import { SetScene } from '../engine/sets/SetScene';
import { setSceneWind } from '../engine/materials/foliageWind';
import { isPhone } from '../store/compositionStore';
import type { PieceView } from '../data/gallery/pieces';
import type { LightingPresetId } from '../store/workspaceStore';
import { containedFov } from '../engine/rendering/capture';
import { detectWebGL } from '../engine/rendering/webgl';
import { pieceFile } from './route';
import { Reflections } from '../engine/scene/Reflections';
import { materialsUnder } from '../engine/rendering/reflections';

/**
 * A published piece in 3D (Roadmap 2, Phase 8): the baked, frozen model
 * (`piece.glb`), seen from the view it was staged in (`view.json`), under the
 * studio's light presets. Only orbiting, panning and zooming: nothing here
 * edits the piece. Loaded on demand, so the gallery itself stays light.
 * A piece with a set (Phase 15) has its sky, ground and backdrop drawn here
 * from the set's data, as in the studio, and lit by the set's sun.
 */

/** The piece's light: its set's sun by the hour, or the light preset it was staged under. */
function viewPreset(view: PieceView): LightingPreset {
  return view.set && SET_MAP.has(view.set.id) ? hourPreset(view.set) : lightingPreset(view.lighting as LightingPresetId);
}

const BASE = import.meta.env.BASE_URL;
const THEME = {
  dark: { background: '#1f1e1d', shadow: 0.35 },
  light: { background: '#e8e5e0', shadow: 0.18 },
};

type Status = 'loading' | 'ready' | 'error';

export default function PieceViewer({ id }: { id: string }) {
  const [view, setView] = useState<PieceView | null>(null);
  const [status, setStatus] = useState<Status>(() => (detectWebGL() === 'none' ? 'error' : 'loading'));
  const [message, setMessage] = useState<string>(() => (detectWebGL() === 'none' ? 'This browser cannot show 3D (WebGL is unavailable). The image is still here: press “Show the image”.' : ''));

  useEffect(() => {
    if (status === 'error') return;
    let live = true;
    fetch(pieceFile(BASE, id, 'view'))
      .then((r) => (r.ok ? (r.json() as Promise<PieceView>) : Promise.reject(new Error(`view ${r.status}`))))
      .then((v) => live && setView(v))
      .catch(() => {
        if (!live) return;
        setStatus('error');
        setMessage('This piece has not been published in 3D yet.');
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per piece
  }, [id]);

  const dark = document.documentElement.classList.contains('dark');
  const theme = THEME[dark ? 'dark' : 'light'];

  return (
    <div className="relative h-full w-full" data-testid="piece-viewer" data-status={status}>
      {view && status !== 'error' && (
        <Canvas shadows="percentage" dpr={[1, 2]} frameloop="demand" camera={{ position: view.camera.position, fov: view.fov, near: 0.05, far: 400 }} style={{ touchAction: 'none' }} gl={{ antialias: true }}>
          {!(view.set && SET_MAP.has(view.set.id)) && <color attach="background" args={[view.background ?? theme.background]} />}
          <Piece
            id={id}
            view={view}
            shadowOpacity={theme.shadow}
            onReady={() => setStatus('ready')}
            onError={() => {
              setStatus('error');
              setMessage('The 3D model could not be loaded.');
            }}
          />
        </Canvas>
      )}
      {status === 'loading' && <p className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-fg-subtle">Loading the 3D view…</p>}
      {status === 'error' && <p className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-fg-muted">{message}</p>}
      {status === 'ready' && <p className="pointer-events-none absolute bottom-2 left-3 text-xs text-fg-subtle">Drag to walk around · pinch or scroll to zoom</p>}
    </div>
  );
}

function dispose(root: Object3D) {
  root.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of materials as Material[]) m.dispose();
  });
}

function Piece({ id, view, shadowOpacity, onReady, onError }: { id: string; view: PieceView; shadowOpacity: number; onReady: () => void; onError: () => void }) {
  const [model, setModel] = useState<Object3D | null>(null);

  // Where the piece stands: for the key light's shadow and the floor.
  const extent = useMemo(() => {
    if (!model) return { centre: new Vector3(), half: 2 };
    const box = new Box3().setFromObject(model);
    const centre = box.getCenter(new Vector3());
    const size = box.getSize(new Vector3());
    return { centre, half: Math.max(size.x, size.z) / 2 + 1.2 };
  }, [model]);
  const materials = useMemo(() => (model ? materialsUnder(model) : []), [model]);
  const preset = useMemo(() => viewPreset(view), [view]);
  const setDef = view.set ? SET_MAP.get(view.set.id) : undefined;
  const invalidate = useThree((s) => s.invalidate);
  // The set's trees lean in the wind the piece was staged in (its figures' hair and cloth are in the model).
  useEffect(() => {
    if (setSceneWind(view.wind)) invalidate();
    return () => void setSceneWind(null);
  }, [view.wind, invalidate]);

  return (
    <>
      <FitCamera view={view} />
      <Lights view={view} centre={extent.centre} half={extent.half} />
      {model && <Reflections preset={preset} intensity={view.lightIntensity} materials={materials} />}
      {view.set && setDef && <SetScene set={view.set} def={setDef} light={isPhone()} avoid={view.spots ?? []} />}
      {!setDef && view.floor !== 'none' && (
        <mesh rotation-x={-Math.PI / 2} position={[extent.centre.x, 0, extent.centre.z]} receiveShadow>
          <planeGeometry args={[60, 60]} />
          {view.floor === 'solid' ? <meshStandardMaterial color="#cfc9c1" roughness={1} /> : <shadowMaterial transparent opacity={shadowOpacity} depthWrite={false} />}
        </mesh>
      )}
      <ErrorBoundary fallback={() => null} onError={onError}>
        <Suspense fallback={null}>
          <Model
            url={pieceFile(BASE, id, 'model')}
            onLoaded={(scene) => {
              setModel(scene);
              onReady();
            }}
          />
        </Suspense>
      </ErrorBoundary>
      <OrbitControls
        makeDefault
        target={view.camera.target}
        enableDamping
        minDistance={0.6}
        maxDistance={Math.max(4, new Vector3(...view.camera.position).distanceTo(new Vector3(...view.camera.target)) * 3)}
        maxPolarAngle={lowestPolar(view, view.camera.target[1], new Vector3(...view.camera.position).distanceTo(new Vector3(...view.camera.target)))}
        onChange={(e) => {
          const c = e?.target;
          if (c) c.maxPolarAngle = lowestPolar(view, c.target.y, c.getDistance());
        }}
      />
    </>
  );
}

/**
 * How low the viewer may orbit (the polar angle from straight above): to the horizon, or as low as the
 * piece's own camera if it looks up at its subject (a gate tower, a mountain), but never down into the
 * ground, however far it is zoomed out (the camera kept 0.2 m above it).
 */
export function lowestPolar(view: PieceView, targetY: number, distance: number): number {
  const [px, py, pz] = view.camera.position;
  const [tx, ty, tz] = view.camera.target;
  const own = Math.acos(Math.min(1, Math.max(-1, (py - ty) / Math.max(1e-6, Math.hypot(px - tx, py - ty, pz - tz)))));
  const ground = Math.acos(Math.min(1, Math.max(-1, (0.2 - targetY) / Math.max(1e-6, distance))));
  return Math.max(Math.PI * 0.495, Math.min(own, ground));
}

/**
 * The baked piece. drei's loader is the one the studio already ships (with
 * meshopt decoding), so the gallery adds nothing to the studio's download.
 * Draco is off: no decoder is fetched from elsewhere.
 */
function Model({ url, onLoaded }: { url: string; onLoaded: (scene: Object3D) => void }) {
  const { scene } = useGLTF(url, false, true);
  const invalidate = useThree((s) => s.invalidate);
  useLayoutEffect(() => {
    scene.traverse((o) => {
      const mesh = o as Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
    });
    onLoaded(scene);
    invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per model
  }, [scene]);
  // Let go of the model only once it is really gone. In development, StrictMode
  // unmounts and mounts again at once: clearing the cache then made the piece
  // load again, and Suspense left it hidden (the 3D view drew nothing).
  const shown = useRef<Object3D | null>(null);
  useEffect(() => {
    shown.current = scene;
    return () => {
      shown.current = null;
      setTimeout(() => {
        if (shown.current === scene) return;
        dispose(scene);
        useGLTF.clear(url);
      }, 0);
    };
  }, [scene, url]);
  return <primitive object={scene} />;
}

/** Keeps the sides of the staged view in a narrower frame (a phone held upright). */
function FitCamera({ view }: { view: PieceView }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  useLayoutEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) return;
    camera.fov = containedFov(view.fov, view.aspect, size.width / Math.max(1, size.height));
    camera.updateProjectionMatrix();
    invalidate();
  }, [camera, size, view, invalidate]);
  return null;
}

function Lights({ view, centre, half }: { view: PieceView; centre: Vector3; half: number }) {
  const preset = useMemo(() => viewPreset(view), [view]);
  const k = view.lightIntensity;
  const target = useMemo(() => new Object3D(), []);
  useLayoutEffect(() => {
    target.position.set(centre.x, 0.9, centre.z);
    target.updateMatrixWorld();
  }, [target, centre]);
  const at = (p: [number, number, number]): [number, number, number] => [p[0] + centre.x, p[1], p[2] + centre.z];
  const { key, fill, rim, hemisphere } = preset;
  // A low sun throws long shadows: the shadow camera reaches past where they fall.
  const keyDistance = Math.hypot(...key.position);
  const shadowFar = Math.max(20, keyDistance + Math.min(60, 2.4 / Math.max(0.05, key.position[1] / keyDistance)) + half);
  return (
    <>
      <primitive object={target} />
      <hemisphereLight args={[hemisphere.sky, hemisphere.ground, hemisphere.intensity * k]} />
      {key.intensity > 0 && (
        <directionalLight
          key={half.toFixed(1)}
          castShadow
          position={at(key.position)}
          target={target}
          intensity={key.intensity * k}
          color={key.colour}
          shadow-mapSize={[2048, 2048]}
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
