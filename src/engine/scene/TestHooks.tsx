import { useThree } from '@react-three/fiber';
import { assetsBuilding } from '../attachments/proceduralAssets';
import { useEffect } from 'react';
import { BufferAttribute, Color, Matrix4, Vector3, type InstancedMesh, type Material, type Mesh, type Object3D, type SkinnedMesh } from 'three';
import { CROWD_NAME } from '../crowd/crowdExport';
import { CROWD_MATTE } from '../crowd/lightCopy';
import { buildColliders, extractColliders, gapPosed, poseColliders, skinMatrices } from '../drape/bodyColliders';
import { useFigureStore } from '../../store/figureStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import type { FigureParts } from './figureParts';
import { sceneObjectNodes } from './SceneObjects';
import { getFigureRuntime, hasProbe } from './figureRuntime';
import { FACE_STEPS, faceMorphName } from '../rigging/faceExpressions';
import { solveTiming } from '../../features/posing/contactActions';
import { HAND_POINTS } from '../../data/assets/catalogue';
import { GARLAND_FITS } from '../../data/assets/garlandFits.data';
import { HAIR_FALLS } from '../../data/assets/hairFalls.data';
import { SKULL_FITS } from '../../data/assets/skullFits.data';
import { drapeStats } from '../drape/drapeScheduler';
import { measuredFits } from '../../data/assets/measuredFits';
import { minGap, surfaceSamples } from './itemGap';
import { SET_GROUP } from '../rendering/capture';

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
  /** Extra limb rigs in the scene: an arm or a head, shown or not; a head's expression (sum of its face morphs). */
  limbRigs: () => { id: string; visible: boolean; kind: 'arm' | 'head'; face: number }[];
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
  /** Items being built off the main thread (Phase 13.7: the ape head, the mask). */
  itemBuilds: () => number;
  drapeStats: () => { coarse: number; full: number; failed: number; lastFullMs: number };
  /** The active figure's garment meshes: fitted (skinned) or hanging sheets, their vertex counts, world bounds and material. */
  /**
   * The active figure's garment meshes: where they are, their material, sample points, and their cloth's woven figure
   * (`motif`: 1 + its index in MOTIF_KINDS, 0 none; `border`: its border style's index; `end`: the woven end's depth, 0 none).
   */
  garments: (sample?: number[]) => { name: string; kind: 'fitted' | 'sheet'; vertices: number; min: [number, number, number]; max: [number, number, number]; centre: [number, number, number]; material: string; samples: [number, number, number][]; woven: { motif: number; border: number; end: number } }[];
  /**
   * The stress bench's clipping score (Phase 10): for each garment mesh of the
   * active figure as drawn (a fitted garment's give included), the share of
   * its points more than 4 mm inside the posed skin (`unpressed`: the same without the give). A
   * fitted point with no room between its own skin and the part pressing on it (a hand on the
   * hip, thighs together: what the give cannot clear) is under that part, as cloth is: it
   * counts as `buried`, not inside.
   */
  garmentClipping: (where?: boolean) => { name: string; material: string; kind: 'fitted' | 'sheet'; points: number; inside: number; unpressed: number; buried: number; where?: [number, number, number, number][] }[];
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
  /** The drawing's cost settings: the renderer's pixel ratio, and how many lights and meshes cast shadows (light drawing, review #13). */
  renderSettings: () => { pixelRatio: number; shadowLights: number; shadowMeshes: number };
  /** Visible meshes and their triangles, by what they belong to: `body`, `arm`, `head`, `item:<asset>`, `garment`, `other`. */
  sceneCost: () => Record<string, { meshes: number; triangles: number }>;
  /** The set's visible parts by name (Phase 15): sky, ground, panels, scatter, veil. */
  setParts: () => string[];
  /** Copies drawn in the crowds (Phase 15.9), and their meshes. */
  crowdCopies: () => { copies: number; meshes: number };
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
  const scene = useThree((s) => s.scene);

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
      crowdCopies: () => {
        let copies = 0;
        let meshes = 0;
        scene.getObjectByName(CROWD_NAME)?.traverseVisible((o) => {
          const m = o as InstancedMesh;
          if (!m.isInstancedMesh) return;
          meshes++;
          // Each copy is one matte mesh (and a metal one, if it has metal).
          if (m.material === CROWD_MATTE) copies += m.count;
        });
        return { copies, meshes };
      },
      setParts: () => {
        const names: string[] = [];
        scene.getObjectByName(SET_GROUP)?.traverseVisible((o) => {
          if ((o as Mesh).isMesh) names.push(o.name);
        });
        return names;
      },
      renderSettings: () => {
        let shadowLights = 0;
        let shadowMeshes = 0;
        scene.traverseVisible((o) => {
          if ((o as { isLight?: boolean }).isLight && o.castShadow) shadowLights++;
          else if ((o as Mesh).isMesh && o.castShadow) shadowMeshes++;
        });
        return { pixelRatio: gl.getPixelRatio(), shadowLights, shadowMeshes };
      },
      sceneCost: () => {
        const out: Record<string, { meshes: number; triangles: number }> = {};
        const assets = new Map<string, string>();
        for (const [id, item] of parts.items) assets.set(id, item.assetId);
        scene.traverseVisible((o) => {
          const mesh = o as Mesh;
          if (!mesh.isMesh) return;
          let key = 'other';
          for (let p: typeof o | null = o; p; p = p.parent) {
            if (p.userData.attachmentId) {
              key = `item:${assets.get(p.userData.attachmentId as string) ?? (p.userData.assetId as string) ?? '?'}`;
              break;
            }
            if (p.name.startsWith('garment')) {
              key = 'garment';
              break;
            }
            if (p.userData.limbId) {
              key = parts.rigs.get(p.userData.limbId as string)?.template.kind ?? 'limb';
              break;
            }
          }
          // The body's own skin: skinned, and not an item's, a garment's or a limb's (an item may be skinned to it too).
          if (key === 'other' && (mesh as Mesh & { isSkinnedMesh?: boolean }).isSkinnedMesh) key = 'body';
          const g = mesh.geometry;
          const tris = (g.index ? g.index.count : g.getAttribute('position').count) / 3;
          const e = (out[key] ??= { meshes: 0, triangles: 0 });
          e.meshes++;
          e.triangles += Math.round(tris);
        });
        return out;
      },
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
      limbRigs: () =>
        [...parts.rigs].map(([id, rig]) => {
          const dict = rig.mesh.morphTargetDictionary ?? {};
          const inf = rig.mesh.morphTargetInfluences ?? [];
          const face = Object.entries(dict).reduce((sum, [name, i]) => sum + (name.startsWith('akriti:face-') ? (inf[i] ?? 0) : 0), 0);
          return { id, visible: rig.socket.visible, kind: rig.template.kind, face };
        }),
      skin: () => {
        const m = bodyMesh?.material as (Material & { color?: { getHexString: () => string } }) | undefined;
        if (!m?.color) return null;
        return { hex: `#${m.color.getHexString()}`, material: m.name, armsMatch: [...parts.rigs.values()].every((r) => r.mesh.material === m) };
      },
      bodyColours: () => {
        if (!bodyMesh) return null;
        const u = (bodyMesh.material as Material).userData.akritiParts as { akritiTint: { value: { x: number; y: number; z: number; w: number }[] } } | undefined;
        const shown: Record<string, string | null> = {};
        (['lips', 'lids', 'hands', 'feet', 'face'] as const).forEach((p, i) => {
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
      itemBuilds: () => assetsBuilding(),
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
          const u = (mesh.material as Material).userData.textile as { uMotif: { value: number[] }; uBorderStyle: { value: number[] }; uPallu: { value: number } } | undefined;
          const woven = { motif: u?.uMotif.value[0] ?? 0, border: u?.uBorderStyle.value[0] ?? 0, end: u?.uPallu.value ?? 0 };
          out.push({ name: mesh.name, kind: (mesh as SkinnedMesh).isSkinnedMesh ? 'fitted' : 'sheet', vertices: count, min: r(min), max: r(max), centre: r(centre), material: (mesh.material as Material).name, samples, woven });
        });
        return out;
      },
      garmentClipping: (where = false) => {
        const runtime = getFigureRuntime();
        if (!bodyMesh || !hasProbe(runtime)) return [];
        let root: Object3D = bodyMesh;
        while (root.parent && !root.name.startsWith('figure:')) root = root.parent;
        root.updateMatrixWorld(true);
        const meshes: Mesh[] = [];
        root.traverse((o) => {
          const mesh = o as Mesh;
          if (mesh.isMesh && mesh.name.startsWith('garment:')) meshes.push(mesh);
        });
        const { pose, hips } = useFigureStore.getState();
        return runtime.withProbe((probe) => {
          const colliders = buildColliders(extractColliders(probe, 'bench'));
          probe.set(pose, hips);
          const body = poseColliders(colliders, skinMatrices(probe));
          const toFigure = probe.figureToWorld().clone().invert();
          return meshes.map((mesh) => {
            const g = mesh.geometry;
            const pos = g.getAttribute('position') as BufferAttribute;
            const push = g.getAttribute('garmentPush') as BufferAttribute | undefined;
            const skinned = (mesh as SkinnedMesh).isSkinnedMesh ? (mesh as SkinnedMesh) : null;
            const skinAt = mesh.userData.garmentSkin as Float32Array | undefined;
            const morphs = g.morphAttributes.position ?? [];
            const influences = mesh.morphTargetInfluences ?? [];
            const world = new Matrix4().multiplyMatrices(toFigure, mesh.matrixWorld);
            const v = new Vector3();
            const u = new Vector3();
            const sk = new Vector3();
            let inside = 0;
            let unpressed = 0;
            let buried = 0;
            const at: [number, number, number, number][] = [];
            const share = (k: number) => Math.round((k / Math.max(1, pos.count)) * 1e4) / 1e4;
            for (let i = 0; i < pos.count; i++) {
              v.fromBufferAttribute(pos, i);
              if (skinned) {
                if (skinAt) sk.fromArray(skinAt, i * 3);
                morphs.forEach((m, j) => {
                  const w = influences[j] ?? 0;
                  if (!w) return;
                  const d = new Vector3().fromBufferAttribute(m, i);
                  v.addScaledVector(d, w);
                  sk.addScaledVector(d, w);
                });
                if (skinAt) skinned.applyBoneTransform(i, sk).applyMatrix4(world);
                u.copy(v);
                if (push) v.add(new Vector3().fromBufferAttribute(push, i));
                skinned.applyBoneTransform(i, v);
                skinned.applyBoneTransform(i, u).applyMatrix4(world);
                if (gapPosed(body, u.x, u.y, u.z) < -0.004) unpressed++;
              }
              v.applyMatrix4(world);
              const gap = gapPosed(body, v.x, v.y, v.z);
              if (gap < -0.004 && skinned && skinAt) {
                // The give's own test: a clear place (1 mm) from the cloth to 2 mm off its skin.
                const len = v.distanceTo(sk);
                let room = false;
                for (let t = 1; t <= 12 && !room && len > 0.002; t++) {
                  const at = u.lerpVectors(v, sk, ((1 - 0.002 / len) * t) / 12);
                  room = gapPosed(body, at.x, at.y, at.z) >= 0.001;
                }
                if (!room) {
                  buried++;
                  continue;
                }
              }
              if (gap < -0.004) {
                inside++;
                if (where && inside % 7 === 1 && at.length < 60) at.push([+v.x.toFixed(3), +v.y.toFixed(3), +v.z.toFixed(3), +gap.toFixed(4)]);
              }
            }
            return { name: mesh.name, material: (mesh.material as Material).name, kind: skinned ? 'fitted' : 'sheet', points: pos.count, inside: share(inside), unpressed: share(skinned ? unpressed : inside), buried: share(buried), ...(where ? { where: at } : {}) };
          });
        });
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
  }, [parts, bodyMesh, camera, gl, scene]);

  return null;
}
