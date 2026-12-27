import type { Group } from 'three';
import { measuredFits, type MeasuredFits } from '../../data/assets/measuredFits';
import { apeHeadData, apeHeadFromData, type ApeHeadData } from './apeHead';
import { maskData, maskFromData, type MaskData } from './maskBuilders';

/**
 * Items whose build is long, made off the main thread (Phase 13.7): the ape
 * head (about 1.7 s a body) and the monkey mask (about 0.9 s). A worker
 * computes their arrays on the body's fits (sent with each request, as the
 * worker has none of its own); the meshes are made from them here, which is
 * quick. Without workers (tests, an old browser) they are built on the main
 * thread when asked for, as every other item is.
 */
export type ItemData = ApeHeadData | MaskData;

const ITEMS: Record<string, { data: (bodyKey: string | undefined) => ItemData; make: (data: ItemData) => Group }> = {
  'vanara-head': { data: (body) => apeHeadData(body), make: (d) => apeHeadFromData(d as ApeHeadData) },
  'mask-vanara': { data: maskData, make: (d) => maskFromData(d as MaskData) },
};

/** Whether an item (by builder key) is built off the main thread. */
export const builtOffThread = (key: string) => key in ITEMS;

/** An item's arrays (in the worker). */
export function itemData(key: string, bodyKey: string | undefined): ItemData {
  const item = ITEMS[key];
  if (!item) throw new Error(`Item ${key} is not built off the main thread`);
  return item.data(bodyKey);
}

/** The buffers an item's arrays are in, each once (to transfer them back rather than copy). */
export function itemBuffers(d: ItemData): ArrayBuffer[] {
  const arrays = 'attributes' in d ? [...d.attributes.map((a) => a.array), ...(d.index ? [d.index] : []), d.fur.points, d.fur.widths] : [d.pos, d.paint, d.face, d.rim, d.cord];
  return [...new Set(arrays.map((a) => a.buffer as ArrayBuffer))];
}

// ---- the worker ---------------------------------------------------------------

export interface ItemRequest {
  seq: number;
  key: string;
  bodyKey: string;
  /** The body's measured fits, if it has them (the worker builds on the stored ones otherwise). */
  fits: MeasuredFits | null;
}

export type ItemReply = { seq: number; data: ItemData } | { seq: number; error: string };

let worker: Worker | null = null;
let broken = false;
let seq = 0;
const pending = new Map<number, { resolve: (d: ItemData) => void; reject: (e: Error) => void }>();

function start(): Worker | null {
  if (worker) return worker;
  if (broken || typeof Worker === 'undefined') return null;
  worker = new Worker(new URL('./item.worker.ts', import.meta.url), { type: 'module', name: 'akriti-items' });
  worker.onmessage = (e: MessageEvent<ItemReply>) => {
    const p = pending.get(e.data.seq);
    if (!p) return;
    pending.delete(e.data.seq);
    if ('data' in e.data) p.resolve(e.data.data);
    else p.reject(new Error(e.data.error));
  };
  worker.onerror = (e) => {
    // A worker that fails to run: its builds fall back to the main thread from now on.
    for (const p of pending.values()) p.reject(new Error(e.message || 'Item worker failed'));
    pending.clear();
    worker?.terminate();
    worker = null;
    broken = true;
  };
  return worker;
}

/**
 * Builds an item in the worker on the body's current fits; null when it is
 * not one built there, or there is no worker (build it on the main thread).
 */
export function buildOffThread(key: string, bodyKey: string | undefined): Promise<Group> | null {
  const item = ITEMS[key];
  if (!item) return null;
  const w = start();
  if (!w) return null;
  const id = ++seq;
  const request: ItemRequest = { seq: id, key, bodyKey: bodyKey ?? '', fits: measuredFits(bodyKey) ?? null };
  return new Promise<ItemData>((resolve, reject) => {
    pending.set(id, { resolve, reject });
    w.postMessage(request);
  }).then(item.make);
}
