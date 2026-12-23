/// <reference lib="webworker" />
import type { GarmentBody } from './fitted';
import { buildBuffers, buildStack, type BuildReply, type BuildRequest } from './garmentBuild';

/** Builds fitted garments off the main thread; keeps each body it is sent. */
const ctx = self as unknown as DedicatedWorkerGlobalScope;
const bodies = new Map<string, GarmentBody>();
ctx.onmessage = (e: MessageEvent<BuildRequest>) => {
  const { seq, bodyKey, body, items } = e.data;
  try {
    if (body) bodies.set(bodyKey, body);
    const known = bodies.get(bodyKey);
    if (!known) throw new Error(`Body ${bodyKey} was never sent`);
    const builds = buildStack(known, items);
    const reply: BuildReply = { seq, builds };
    ctx.postMessage(reply, builds.flatMap(buildBuffers));
  } catch (err) {
    const reply: BuildReply = { seq, error: err instanceof Error ? err.message : String(err) };
    ctx.postMessage(reply);
  }
};
