import { useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Color, Group, InstancedMesh, Matrix4, Quaternion, Vector3, type Bone, type BufferGeometry, type Object3D } from 'three';
import { SET_MAP } from '../../data/sets/sets';
import { useCompositionStore } from '../../store/compositionStore';
import { useFigureStore } from '../../store/figureStore';
import type { CrowdGroup } from '../../types/crowd';
import type { SceneSet } from '../../types/set';
import { groundHeight } from '../sets/ground';
import { waterEdge } from '../sets/water';
import { rampartGround } from '../sets/rampart';
import { CROWD_NAME } from './crowdExport';
import { crowdSpots, type CrowdSpot } from './crowdSpots';
import { CROWD_MATTE, CROWD_METAL, lightCopy, mirrored, type LightCopy } from './lightCopy';

/**
 * The crowds in the scene (Roadmap 2, Phase 15.9). Each figure a crowd copies
 * is baked into a light copy once it has been still for a moment (after a pose,
 * a look or its cloth has settled, not at every step of a drag), and the copies
 * are drawn as instances at the crowd's spots, standing on the set's ground.
 * Lighter drawing keeps a third of them. They take no taps and cast no shadow.
 */

interface Copy {
  /** What the figure looked like when baked. */
  signature: string;
  /** What it looks like now, if different: baked when it holds still for one more look. */
  pending?: string;
  copy: LightCopy;
  mirror?: LightCopy;
}

/** Checks for changed figures this often (ms). */
const WATCH_MS = 700;

/** A cheap fingerprint of how a figure is drawn: its meshes, their vertices' versions (cloth settling), its bones' turns. */
export function figureSignature(figure: Object3D): string {
  const parts: string[] = [];
  let bones = 0;
  figure.traverse((o) => {
    if ((o as Bone).isBone) {
      const q = o.quaternion;
      bones += q.x * 1.3 + q.y * 1.7 + q.z * 1.9 + q.w * 0.7 + o.position.y * 0.3;
    } else if ((o as { isMesh?: boolean }).isMesh && o.visible) {
      const g = (o as unknown as { geometry: BufferGeometry }).geometry;
      const p = g.getAttribute('position') as { version?: number } | undefined;
      parts.push(`${g.id}.${p?.version ?? 0}`);
    }
  });
  return `${parts.join(',')}|${bones.toFixed(5)}|${figure.scale.x.toFixed(3)}`;
}

function disposeCopy(c: Copy) {
  for (const l of [c.copy, c.mirror]) {
    l?.matte?.dispose();
    l?.metal?.dispose();
  }
}

const _m = new Matrix4();
const _q = new Quaternion();
const _up = new Vector3(0, 1, 0);
const _p = new Vector3();
const _s = new Vector3();
const _c = new Color();

/** The instances of one light copy at its spots: one mesh per material. */
function instancesOf(copy: LightCopy, spots: readonly CrowdSpot[], y: (x: number, z: number) => number, name: string): InstancedMesh[] {
  const out: InstancedMesh[] = [];
  for (const [geometry, material] of [
    [copy.matte, CROWD_MATTE],
    [copy.metal, CROWD_METAL],
  ] as const) {
    if (!geometry) continue;
    const mesh = new InstancedMesh(geometry, material, spots.length);
    mesh.name = name;
    spots.forEach((s, i) => {
      _q.setFromAxisAngle(_up, (s.turn * Math.PI) / 180);
      _m.compose(_p.set(s.x, y(s.x, s.z), s.z), _q, _s.setScalar(s.scale));
      mesh.setMatrixAt(i, _m);
      // A little warmer or cooler as well as lighter or darker.
      const warm = (s.tint - 0.95) * 0.25;
      mesh.setColorAt(i, _c.setRGB(s.tint * (1 + warm), s.tint, s.tint * (1 - warm)));
    });
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.raycast = () => {};
    mesh.computeBoundingSphere();
    out.push(mesh);
  }
  return out;
}

/** Where a copy's feet go on the set (its rolling ground, a bridge's deck), and where it may not stand (water, a rampart). */
function groundOf(set: SceneSet | null): { y: (x: number, z: number) => number; keep: (x: number, z: number) => boolean } {
  const def = set ? SET_MAP.get(set.id) : undefined;
  if (!set || !def) return { y: () => 0, keep: () => true };
  const turn = set.turn ?? 0;
  const placed = { ...def, turn };
  const water = def.water;
  const fort = def.rampart ? rampartGround(def.rampart, turn) : null;
  const dry = (x: number, z: number) => !water || waterEdge(x, z, { water, turn, seed: set.seed }) > 0.8;
  return {
    y: (x, z) => fort?.floor(x, z) ?? groundHeight(x, z, placed, set.seed),
    // On a bridge over the moat, yes; in the wall, no.
    keep: (x, z) => (fort ? fort.clear(x, z) && (dry(x, z) || fort.floor(x, z) !== null) : dry(x, z)),
  };
}

export function CrowdScene({ light }: { light: boolean }) {
  const crowd = useCompositionStore((s) => s.crowd);
  const set = useFigureStore((s) => s.set);
  const live = useFigureStore((s) => s.transform);
  const parked = useCompositionStore((s) => s.parked);
  const scene = useThree((s) => s.scene);
  const invalidate = useThree((s) => s.invalidate);
  const root = useMemo(() => {
    const g = new Group();
    g.name = CROWD_NAME;
    return g;
  }, []);
  const copies = useRef(new Map<string, Copy>());
  const [baked, setBaked] = useState(0);

  const sources = useMemo(() => [...new Set(crowd.flatMap((g) => g.of))], [crowd]);

  // Watch the figures copied; bake one that changed once it holds still (one a look, so no frame waits on many).
  useEffect(() => {
    if (!sources.length) return;
    // A figure seen for the first time is baked at its second look too, once it holds still.
    const pendingFirst = new Set<string>();
    const look = () => {
      for (const [id, c] of copies.current) {
        if (sources.includes(id)) continue;
        disposeCopy(c);
        copies.current.delete(id);
      }
      for (const id of sources) {
        const figure = scene.getObjectByName(`figure:${id}`);
        if (!figure) continue;
        const signature = figureSignature(figure);
        const known = copies.current.get(id);
        if (known?.signature === signature) continue;
        if (known ? known.pending !== signature : !pendingFirst.has(`${id}|${signature}`)) {
          if (known) known.pending = signature;
          else pendingFirst.add(`${id}|${signature}`);
          continue;
        }
        pendingFirst.delete(`${id}|${signature}`);
        const copy = lightCopy(figure);
        if (known) disposeCopy(known);
        copies.current.set(id, { signature, copy });
        setBaked((n) => n + 1);
        return;
      }
    };
    look();
    const timer = window.setInterval(look, WATCH_MS);
    return () => window.clearInterval(timer);
  }, [sources, scene]);

  // Who stands in the composition: the copies keep clear of them.
  const avoid = useMemo(() => [live, ...Object.values(parked).map((d) => d.transform)].filter((t) => !t.rides).map((t) => [t.position[0], t.position[2]] as const), [live, parked]);

  useLayoutEffect(() => {
    const meshes: InstancedMesh[] = [];
    const ground = groundOf(set);
    for (const g of crowd) placeCrowd(g);
    function placeCrowd(g: CrowdGroup) {
      const all = crowdSpots(g, avoid, ground.keep);
      const spots = light ? all.slice(0, Math.ceil(all.length / 3)) : all;
      const bySource = new Map<string, CrowdSpot[]>();
      for (const s of spots) {
        const key = `${s.source}:${s.mirrored ? 1 : 0}`;
        bySource.set(key, [...(bySource.get(key) ?? []), s]);
      }
      for (const [key, at] of bySource) {
        const [source, mirror] = key.split(':');
        const c = copies.current.get(g.of[Number(source)]!);
        if (!c) continue;
        let copy = c.copy;
        if (mirror === '1') {
          c.mirror ??= { matte: c.copy.matte && mirrored(c.copy.matte), metal: c.copy.metal && mirrored(c.copy.metal), triangles: c.copy.triangles, strands: c.copy.strands };
          copy = c.mirror;
        }
        meshes.push(...instancesOf(copy, at, ground.y, `crowd:${g.id}`));
      }
    }
    if (meshes.length) root.add(...meshes);
    invalidate();
    return () => {
      for (const m of meshes) {
        root.remove(m);
        m.dispose();
      }
    };
  }, [crowd, set, light, avoid, baked, root, invalidate]);

  useEffect(
    () => () => {
      for (const c of copies.current.values()) disposeCopy(c);
      copies.current.clear();
    },
    [],
  );

  return <primitive object={root} />;
}
