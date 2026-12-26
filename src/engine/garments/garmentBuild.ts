import { buildFitted, type FittedBuild, type FittedSpec, type GarmentBody } from './fitted';
import { weldKeys, type Surface } from './garmentSurface';

/**
 * Building a figure's fitted garments (Roadmap 2, Phase 10), layer by layer:
 * each garment stands off the skin and off every garment beneath it. Built
 * in a worker (a few hundred milliseconds each), and kept: a body and the
 * same garments under it give the same build, so a pose, a sculpt or a
 * colour never rebuilds one.
 */

export interface StackItem {
  /** The garment's catalogue id. */
  id: string;
  spec: FittedSpec;
}

/** Builds garments in order, each over the ones before it. */
export function buildStack(body: GarmentBody, items: readonly StackItem[]): FittedBuild[] {
  const under = new Float32Array(body.surface.n);
  let near: number[][] | null = null;
  return items.map((item) => {
    // A cloth over another spans its creases and rolls rather than following each one: what lies beneath
    // is widened (each point as high as its highest neighbour), then softened.
    const beneath = under.some((u) => u > 0) ? bridged(under, (near ??= neighbours(body.surface))) : under.slice();
    const build = buildFitted({ ...body, surface: { ...body.surface, under: beneath } }, item.spec);
    for (let i = 0; i < under.length; i++) under[i] = Math.max(under[i]!, build.cover[i]!);
    return build;
  });
}

/** Each vertex's neighbours on the body (its UV seams welded). */
function neighbours(s: Surface): number[][] {
  const weld = weldKeys(s);
  const sets = Array.from({ length: s.n }, () => new Set<number>());
  for (let t = 0; t < s.index.length; t += 3)
    for (let k = 0; k < 3; k++) {
      const a = weld[s.index[t + k]!]!, b = weld[s.index[t + ((k + 1) % 3)]!]!;
      if (a === b) continue;
      sets[a]!.add(b);
      sets[b]!.add(a);
    }
  // Seam copies share their twin's neighbours.
  return Array.from({ length: s.n }, (_, i) => [...sets[weld[i]!]!]);
}

/** The height beneath, widened twice (max of the neighbours) and softened twice (their mean), never lowered. */
function bridged(under: Float32Array, near: number[][]): Float32Array {
  let h = under.slice();
  const pass = (f: (i: number) => number) => {
    const next = new Float32Array(h.length);
    for (let i = 0; i < h.length; i++) next[i] = f(i);
    h = next;
  };
  for (let k = 0; k < 2; k++) pass((i) => near[i]!.reduce((m, j) => Math.max(m, h[j]!), h[i]!));
  for (let k = 0; k < 2; k++) pass((i) => (near[i]!.length ? (h[i]! + near[i]!.reduce((sum, j) => sum + h[j]!, 0)) / (near[i]!.length + 1) : h[i]!));
  for (let i = 0; i < h.length; i++) h[i] = Math.max(h[i]!, under[i]!);
  return h;
}

/** Identifies a garment's build: the body and every garment from the skin up to it. */
export const stackKey = (bodyKey: string, items: readonly StackItem[], upTo: number) => `${bodyKey}|${items.slice(0, upTo + 1).map((i) => i.id).join('+')}`;

// ---- the worker ---------------------------------------------------------------

export interface BuildRequest {
  seq: number;
  bodyKey: string;
  /** Sent the first time a body is built on; the worker keeps it. */
  body?: GarmentBody;
  items: StackItem[];
}

export type BuildReply = { seq: number; builds: FittedBuild[] } | { seq: number; error: string };

const surfaceBuffers = (s: Surface): ArrayBuffer[] =>
  [s.pos, s.nrm, s.rest, s.bones, s.weights, s.index, s.under, s.source, ...s.morphPos, ...s.morphNrm].map((a) => a.buffer as ArrayBuffer);

export const buildBuffers = (b: FittedBuild): ArrayBuffer[] => [...surfaceBuffers(b.surface), b.fromHem.buffer as ArrayBuffer, b.fromTop.buffer as ArrayBuffer, b.offset.buffer as ArrayBuffer, b.cover.buffer as ArrayBuffer, b.skin.buffer as ArrayBuffer];

function copySurface(s: Surface): Surface {
  return {
    ...s,
    pos: s.pos.slice(),
    nrm: s.nrm.slice(),
    rest: s.rest.slice(),
    bones: s.bones.slice(),
    weights: s.weights.slice(),
    index: s.index.slice(),
    under: s.under.slice(),
    source: s.source.slice(),
    morphPos: s.morphPos.map((m) => m.slice()),
    morphNrm: s.morphNrm.map((m) => m.slice()),
  };
}

let worker: Worker | null = null;
let seq = 0;
const sent = new Set<string>();
const pending = new Map<number, { resolve: (b: FittedBuild[]) => void; reject: (e: Error) => void }>();
const cache = new Map<string, Promise<FittedBuild>>();

function start(): Worker | null {
  if (worker) return worker;
  if (typeof Worker === 'undefined') return null;
  worker = new Worker(new URL('./garment.worker.ts', import.meta.url), { type: 'module', name: 'akriti-garments' });
  worker.onmessage = (e: MessageEvent<BuildReply>) => {
    const p = pending.get(e.data.seq);
    if (!p) return;
    pending.delete(e.data.seq);
    if ('builds' in e.data) p.resolve(e.data.builds);
    else p.reject(new Error(e.data.error));
  };
  worker.onerror = (e) => {
    for (const p of pending.values()) p.reject(new Error(e.message || 'Garment worker failed'));
    pending.clear();
    sent.clear();
    worker?.terminate();
    worker = null;
  };
  return worker;
}

/**
 * The builds of a stack of garments on a body (`body` is read only when the
 * body has not been built on before). Kept per body and stack.
 */
export function buildGarments(bodyKey: string, body: () => GarmentBody, items: readonly StackItem[]): Promise<FittedBuild[]> {
  const keys = items.map((_, k) => stackKey(bodyKey, items, k));
  if (keys.every((k) => cache.has(k))) return Promise.all(keys.map((k) => cache.get(k)!));
  const w = start();
  let all: Promise<FittedBuild[]>;
  if (!w) {
    all = Promise.resolve().then(() => buildStack(body(), items));
  } else {
    const id = ++seq;
    const first = !sent.has(bodyKey);
    const message: BuildRequest = { seq: id, bodyKey, items: [...items] };
    const transfer: ArrayBuffer[] = [];
    if (first) {
      const b = body();
      message.body = { ...b, surface: copySurface(b.surface) };
      transfer.push(...surfaceBuffers(message.body.surface));
      sent.add(bodyKey);
    }
    all = new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      w.postMessage(message, transfer);
    });
  }
  keys.forEach((k, j) => {
    if (cache.has(k)) return;
    const one = all.then((b) => b[j]!);
    one.catch(() => cache.delete(k));
    cache.set(k, one);
  });
  return Promise.all(keys.map((k) => cache.get(k)!));
}
