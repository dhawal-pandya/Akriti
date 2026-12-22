/// <reference lib="webworker" />
import { fitBody } from './fitBody';
import type { FitInput } from './fitInput';

/** Fits a body off the main thread: `{ id, input }` in, `{ id, fits }` or `{ id, error }` out. */
const ctx = self as unknown as DedicatedWorkerGlobalScope;
ctx.onmessage = (e: MessageEvent<{ id: number; input: FitInput }>) => {
  const { id, input } = e.data;
  try {
    ctx.postMessage({ id, fits: fitBody(input) });
  } catch (err) {
    ctx.postMessage({ id, error: err instanceof Error ? err.message : String(err) });
  }
};
