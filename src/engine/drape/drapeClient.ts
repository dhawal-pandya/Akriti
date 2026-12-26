import type { ColliderInput } from './bodyColliders';
import type { DrapeItemResult, DrapeRequest } from './drapeSolve';
import type { FittedShape } from '../garments/clothYield';

/**
 * The drape worker's client (Phase 5.8). One worker for the app; a body's
 * colliders are sent once per body key. Without Web Workers (tests, very old
 * browsers) `available` is false and soft items keep their rest shapes.
 */

let worker: Worker | null = null;
const sent = new Set<string>();
const pending = new Map<number, (r: DrapeItemResult[] | null) => void>();

export const drapeAvailable = () => typeof Worker !== 'undefined';

function start(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('./drape.worker.ts', import.meta.url), { type: 'module', name: 'akriti-drape' });
  worker.onmessage = (e: MessageEvent<{ seq: number; results?: DrapeItemResult[] }>) => {
    const done = pending.get(e.data.seq);
    pending.delete(e.data.seq);
    done?.(e.data.results ?? null);
  };
  worker.onerror = () => {
    for (const done of pending.values()) done(null);
    pending.clear();
    sent.clear();
    shapesSent.clear();
    worker?.terminate();
    worker = null;
  };
  return worker;
}

export const hasColliders = (bodyKey: string) => sent.has(bodyKey);

export function sendColliders(input: ColliderInput): void {
  const w = start();
  sent.add(input.bodyKey);
  w.postMessage({ type: 'colliders', input }, [input.points.buffer, input.normals.buffer, input.bones.buffer, input.weights.buffer, input.rest.buffer, ...(input.clear ? [input.clear.buffer] : [])]);
}

const shapesSent = new Set<string>();

/** Sends a fitted garment's shape to the worker, once (the arrays are copied: the caller keeps its own). */
export function sendGarmentShape(shape: FittedShape): void {
  if (shapesSent.has(shape.key)) return;
  const w = start();
  shapesSent.add(shape.key);
  w.postMessage({ type: 'shape', shape });
}

/** Each figure numbers its own requests: the client gives every request a unique id on the wire. */
let wireSeq = 0;

export function requestDrape(req: DrapeRequest): Promise<DrapeItemResult[] | null> {
  const w = start();
  const id = ++wireSeq;
  return new Promise((resolve) => {
    pending.set(id, resolve);
    w.postMessage({ type: 'solve', req: { ...req, seq: id } });
  });
}
