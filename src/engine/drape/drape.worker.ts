/// <reference lib="webworker" />
import { buildColliders, type ColliderInput, type Colliders } from './bodyColliders';
import { solveDrape, type DrapeRequest } from './drapeSolve';

/** The drape worker (Phase 5.8): colliders built once per body key, then solves on request. */
const colliders = new Map<string, Colliders>();

type Message = { type: 'colliders'; input: ColliderInput } | { type: 'solve'; req: DrapeRequest };

self.onmessage = (e: MessageEvent<Message>) => {
  const m = e.data;
  if (m.type === 'colliders') {
    colliders.set(m.input.bodyKey, buildColliders(m.input));
    // A handful of bodies at most (one per figure, plus recent sculpts).
    while (colliders.size > 6) colliders.delete(colliders.keys().next().value!);
    return;
  }
  try {
    const results = solveDrape(m.req, colliders.get(m.req.bodyKey) ?? null);
    const transfer = results.flatMap((r) => [...r.chains.map((c) => c.buffer), ...(r.strands ? [r.strands.buffer] : []), ...(r.cloth ? [r.cloth.buffer] : [])]);
    (self as unknown as Worker).postMessage({ seq: m.req.seq, results }, transfer as Transferable[]);
  } catch (err) {
    (self as unknown as Worker).postMessage({ seq: m.req.seq, error: String(err) });
  }
};
