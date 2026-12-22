import type { BodyFits } from './fitBody';
import type { FitInput } from './fitInput';

/**
 * Runs `fitBody` in a Web Worker, so draping never blocks the UI. One worker
 * is started on first use and reused; requests are answered in order.
 */
let worker: Worker | null = null;
let seq = 0;
const pending = new Map<number, { resolve: (f: BodyFits) => void; reject: (e: Error) => void }>();

function start(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('./fit.worker.ts', import.meta.url), { type: 'module', name: 'akriti-fit' });
  worker.onmessage = (e: MessageEvent<{ id: number; fits?: BodyFits; error?: string }>) => {
    const p = pending.get(e.data.id);
    if (!p) return;
    pending.delete(e.data.id);
    if (e.data.fits) p.resolve(e.data.fits);
    else p.reject(new Error(e.data.error ?? 'Fitting failed'));
  };
  worker.onerror = (e) => {
    for (const p of pending.values()) p.reject(new Error(e.message || 'Fitting worker failed'));
    pending.clear();
    worker?.terminate();
    worker = null;
  };
  return worker;
}

export function fitInWorker(input: FitInput): Promise<BodyFits> {
  const w = start();
  const id = ++seq;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    w.postMessage({ id, input }, [input.surface.buffer, input.headVerts.buffer, input.headCore.buffer]);
  });
}
