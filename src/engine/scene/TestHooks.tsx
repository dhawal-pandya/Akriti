import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { Color, Vector3, type Material, type Mesh, type Object3D, type SkinnedMesh } from 'three';
import { useWorkspaceStore } from '../../store/workspaceStore';
import type { FigureParts } from './figureParts';
import { sceneObjectNodes } from './SceneObjects';
import { getFigureRuntime } from './figureRuntime';
import { FACE_STEPS, faceMorphName } from '../rigging/faceExpressions';
import { solveTiming } from '../../features/posing/contactActions';
import { HAND_POINTS } from '../../data/assets/catalogue';
import { GARLAND_FITS } from '../../data/assets/garlandFits.data';
import { HAIR_FALLS } from '../../data/assets/hairFalls.data';
import { SKULL_FITS } from '../../data/assets/skullFits.data';
import { drapeStats } from '../drape/drapeScheduler';
import { measuredFits } from '../../data/assets/measuredFits';
import { minGap, surfaceSamples } from './itemGap';

export interface AkritiE2EHooks {
  /** Client (CSS pixel) coordinates of a joint, or null if unknown/behind camera. */
  projectJoint: (id: string) => { x: number; y: number } | null;
  /** Client coordinates of a point a fraction of the way from joint `a` to joint `b`. */
  projectBetween: (a: string, b: string, t: number) => { x: number; y: number } | null;
  /** World position of a joint (`id` or `limbId/id`). */
  jointWorld: (id: string) => [number, number, number] | null;
  /** World position of an item's object (attached or free in the scene), or null when it is not in the scene. */
  attachmentWorld: (id: string) => [number, number, number] | null;
  /** The clearance between two items' surfaces (metres; 0 when they touch or cross), or null when either is not in the scene. */
  itemGap: (a: string, b: string) => number | null;
  /** Client coordinates of an attachment's object. */
  projectAttachment: (id: string) => { x: number; y: number } | null;
  /** Ids of the extra-arm rigs currently in the scene, and whether each is shown. */
  limbRigs: () => { id: string; visible: boolean }[];
  /** The body's skin material (colour as #rrggbb, sRGB) and whether every extra arm shows that same material. */
  skin: () => { hex: string; material: string; armsMatch: boolean } | null;
  /** Face and body colours as shown: each skin part's colour (#rrggbb, or null as modelled), the eye material's name, and whether the body and every extra arm carry the part weights. */
  bodyColours: () => { parts: Record<string, string | null>; eyes: string | null; regions: boolean } | null;
  /** The strength each expression shows on the body and on the brows (expression → 0–1, from its step morphs). */
  face: () => { body: Record<string, number>; brows: Record<string, number> } | null;
  /** Fits the displayed body in the browser (Web Worker) and compares with the stored fits: worst differences in metres, and timings. */
  fitInBrowser: () => Promise<{ skull: number; garlands: number; hair: number; grip: number; palm: number; tip: number; timings: Record<string, number>; ms: number }>;
  /** Milliseconds the last contact solve took on the main thread. */
  lastSolveMs: () => number;
  drapeStats: () => { coarse: number; full: number; failed: number; lastFullMs: number };
  /** The active figure's garment meshes: fitted (skinned) or hanging sheets, their vertex counts, world bounds and material. */
  garments: (sample?: number[]) => { name: string; kind: 'fitted' | 'sheet'; vertices: number; min: [number, number, number]; max: [number, number, number]; centre: [number, number, number]; material: string; samples: [number, number, number][] }[];
  /** World scale of an item's object (its size as seen), or null when it is not in the scene. */
  attachmentWorldScale: (id: string) => number | null;
  /** The displayed body's key (`<body>` or `<body>~<shape>`), and whether fits were measured for it in the browser. */
  body: () => { key: string; measured: boolean } | null;
  /** Points the camera at a joint (moved by `shift`) from `offset` (world metres), for close-up audits. */
  lookAtJoint: (id: string, offset: [number, number, number], shift?: [number, number, number]) => boolean;
  /** A world point on screen (client px), or null behind the camera. */
  projectWorld: (p: [number, number, number]) => { x: number; y: number } | null;
  /** The camera in use: its kind and orthographic zoom. */
  cameraInfo: () => { orthographic: boolean; zoom: number };
  /** Frames rendered so far, and the triangles and draw calls of the last frame (performance checks). */
  renderStats: () => { frames: number; triangles: number; calls: number };
}

declare global {
  interface Window {
    __akritiE2E?: AkritiE2EHooks;
  }
}

const ENABLED = typeof location !== 'undefined' && new URLSearchParams(location.search).has('e2e');

/**
 * Read-only hooks for Playwright, installed only when the URL has `?e2e`.
 * They let tests tap real body parts on screen instead of guessing pixels.
 */
export function TestHooks({ parts, bodyMesh }: { parts: FigureParts; bodyMesh: Mesh | null }) {
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);

  useEffect(() => {
    if (!ENABLED) return;
    const toClient = (world: Vector3) => {
      const p = world.clone().project(camera);
      if (p.z > 1) return null;
      const rect = gl.domElement.getBoundingClientRect();
      return { x: rect.left + ((p.x + 1) / 2) * rect.width, y: rect.top + ((1 - p.y) / 2) * rect.height };
    };
    const pos = (key: string) => {
      const [limbId, jointId] = key.includes('/') ? key.split('/') : [undefined, key];
      return parts.resolve({ jointId: jointId!, limbId })?.bone.getWorldPosition(new Vector3()) ?? null;
    };
    const itemPos = (id: string) => {
      const item = parts.items.get(id);
      if (item?.anchor.parent) return item.object.getWorldPosition(new Vector3());
      const free = sceneObjectNodes.get(id);
      return free?.parent ? free.getWorldPosition(new Vector3()) : null;
    };
    const itemObject = (id: string) => {
      const item = parts.items.get(id);
      if (item?.anchor.parent) return item.object;
      const free = sceneObjectNodes.get(id);
      return free?.parent ? free : null;
    };
    window.__akritiE2E = {
      itemGap: (a, b) => {
        const oa = itemObject(a);
        const ob = itemObject(b);
        return oa && ob ? minGap(surfaceSamples(oa), surfaceSamples(ob)) : null;
      },
      projectWorld: (p) => toClient(new Vector3(...p)),
      renderStats: () => ({ frames: gl.info.render.frame, triangles: gl.info.render.triangles, calls: gl.info.render.calls }),
      cameraInfo: () => ({ orthographic: (camera as { isOrthographicCamera?: boolean }).isOrthographicCamera === true, zoom: camera.zoom }),
      projectJoint: (id) => {
        const p = pos(id);
        return p ? toClient(p) : null;
      },
      projectBetween: (a, b, t) => {
        const pa = pos(a);
        const pb = pos(b);
        return pa && pb ? toClient(pa.lerp(pb, t)) : null;
      },
      jointWorld: (id) => (pos(id)?.toArray() as [number, number, number] | undefined) ?? null,
      attachmentWorld: (id) => (itemPos(id)?.toArray() as [number, number, number] | undefined) ?? null,
      projectAttachment: (id) => {
        const p = itemPos(id);
        return p ? toClient(p) : null;
      },
      limbRigs: () => [...parts.rigs].map(([id, rig]) => ({ id, visible: rig.socket.visible })),
      skin: () => {
        const m = bodyMesh?.material as (Material & { color?: { getHexString: () => string } }) | undefined;
        if (!m?.color) return null;
        return { hex: `#${m.color.getHexString()}`, material: m.name, armsMatch: [...parts.rigs.values()].every((r) => r.mesh.material === m) };
      },
      bodyColours: () => {
        if (!bodyMesh) return null;
        const u = (bodyMesh.material as Material).userData.akritiParts as { akritiTint: { value: { x: number; y: number; z: number; w: number }[] } } | undefined;
        const shown: Record<string, string | null> = {};
        (['lips', 'lids', 'hands', 'feet'] as const).forEach((p, i) => {
          const t = u?.akritiTint.value[i];
          shown[p] = t && t.w > 0 ? `#${new Color(t.x, t.y, t.z).getHexString()}` : null;
        });
        let root: Object3D = bodyMesh;
        while (root.parent && !root.name.startsWith('figure:')) root = root.parent;
        const eyes = root.getObjectsByProperty('isSkinnedMesh', true).find((m) => /Eye/i.test(((m as Mesh).material as Material).name)) as Mesh | undefined;
        const regions = !!bodyMesh.geometry.getAttribute('akritiRegion') && [...parts.rigs.values()].every((r) => !!r.mesh.geometry.getAttribute('akritiRegion'));
        return { parts: shown, eyes: eyes ? (eyes.material as Material).name : null, regions };
      },
      face: () => {
        if (!bodyMesh) return null;
        const weights = (m: Mesh | undefined) => {
          const out: Record<string, number> = {};
          for (const [name, i] of Object.entries(m?.morphTargetDictionary ?? {})) {
            const e = /^akriti:face-(\w+)-\d+$/.exec(name)?.[1];
            if (e) out[e] = Math.round(((out[e] ?? 0) + m!.morphTargetInfluences![i]! / FACE_STEPS) * 1000) / 1000;
          }
          return out;
        };
        let root: Object3D = bodyMesh;
        while (root.parent && !root.name.startsWith('figure:')) root = root.parent;
        const arms = new Set([...parts.rigs.values()].map((r) => r.mesh as Object3D));
        const brows = root.getObjectsByProperty('isSkinnedMesh', true).find((m) => m !== bodyMesh && !arms.has(m) && (m as Mesh).morphTargetDictionary?.[faceMorphName('serene', 1)] !== undefined) as Mesh | undefined;
        return { body: weights(bodyMesh as Mesh), brows: weights(brows) };
      },
      lastSolveMs: () => solveTiming.lastMs,
      drapeStats: () => ({ ...drapeStats }),
      garments: (sample = []) => {
        if (!bodyMesh) return [];
        let root: Object3D = bodyMesh;
        while (root.parent && !root.name.startsWith('figure:')) root = root.parent;
        root.updateMatrixWorld(true);
        const out: ReturnType<AkritiE2EHooks['garments']> = [];
        root.traverse((o) => {
          const mesh = o as Mesh;
          if (!mesh.isMesh || !mesh.name.startsWith('garment:')) return;
          const v = new Vector3();
          const min = new Vector3(Infinity, Infinity, Infinity);
          const max = new Vector3(-Infinity, -Infinity, -Infinity);
          const centre = new Vector3();
          const count = mesh.geometry.getAttribute('position').count;
          for (let i = 0; i < count; i++) {
            mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld);
            min.min(v);
            max.max(v);
            centre.add(v);
          }
          centre.divideScalar(count || 1);
          const r = (p: Vector3) => [Math.round(p.x * 1e4) / 1e4, Math.round(p.y * 1e4) / 1e4, Math.round(p.z * 1e4) / 1e4] as [number, number, number];
          const samples = sample.filter((i) => i < count).map((i) => r(mesh.getVertexPosition(i, new Vector3()).applyMatrix4(mesh.matrixWorld)));
          out.push({ name: mesh.name, kind: (mesh as SkinnedMesh).isSkinnedMesh ? 'fitted' : 'sheet', vertices: count, min: r(min), max: r(max), centre: r(centre), material: (mesh.material as Material).name, samples });
        });
        return out;
      },
      attachmentWorldScale: (id) => {
        const item = parts.items.get(id);
        return item?.anchor.parent ? item.object.getWorldScale(new Vector3()).x : null;
      },
      body: () => {
        const runtime = getFigureRuntime();
        if (!runtime) return null;
        const key = runtime.bodyKey ?? runtime.bodyModelId;
        return { key, measured: !!measuredFits(key) };
      },
      fitInBrowser: async () => {
        const runtime = getFigureRuntime();
        if (!runtime?.measureFits) throw new Error('No figure');
        const body = runtime.bodyModelId;
        const t0 = performance.now();
        const fits = await runtime.measureFits();
        const ms = Math.round(performance.now() - t0);
        const worst = (a: readonly number[], b: readonly number[]) => Math.max(0, ...a.map((v, i) => Math.abs(v - b[i]!)));
        const skull = SKULL_FITS[body]!;
        const hand = HAND_POINTS[body]!;
        return {
          skull: Math.max(worst(fits.skull.radii, skull.radii), worst(fits.skull.centre, skull.centre)),
          garlands: Math.max(...Object.entries(fits.garlands).map(([k, v]) => worst(v, GARLAND_FITS[body]![k]!))),
          // The hair is draped on the fresh skull here (the generator drapes on the stored one).
          hair: Math.max(...fits.hairFall.map((s, i) => worst(s, HAIR_FALLS[body]![i]!))),
          grip: worst(fits.hand.grip.slice(0, 2), hand.grip.slice(0, 2)),
          palm: worst(fits.hand.palm, hand.palm),
          tip: worst(fits.hand.tip, hand.tip),
          timings: fits.timings,
          ms,
        };
      },
      lookAtJoint: (id, offset, shift = [0, 0, 0]) => {
        const p = pos(id);
        if (!p) return false;
        const target = p.add(new Vector3(...shift)).toArray() as [number, number, number];
        useWorkspaceStore.getState().requestCamera({ target, position: [target[0] + offset[0], target[1] + offset[1], target[2] + offset[2]] });
        return true;
      },
    };
    return () => {
      delete window.__akritiE2E;
    };
  }, [parts, bodyMesh, camera, gl]);

  return null;
}
