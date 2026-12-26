/// <reference lib="webworker" />
import { buildColliders, type ColliderInput, type Colliders } from './bodyColliders';
import { solveDrape, type DrapeRequest } from './drapeSolve';
import type { FittedShape } from '../garments/clothYield';

/** The drape worker (Phase 5.8): colliders built once per body key, then solves on request. */
const colliders = new Map<string, Colliders>();
/** Fitted garments' shapes (Phase 10), once per build. */
const shapes = new Map<string, FittedShape>();

type Message = { type: 'colliders'; input: ColliderInput } | { type: 'shape'; shape: FittedShape } | { type: 'solve'; req: DrapeRequest };

self.onmessage = (e: MessageEvent<Message>) => {
  const m = e.data;
  if (m.type === 'colliders') {
    colliders.set(m.input.bodyKey, buildColliders(m.input));
    // A handful of bodies at most (one per figure, plus recent sculpts).
    while (colliders.size > 6) colliders.delete(colliders.keys().next().value!);
    return;
  }
  if (m.type === 'shape') {
    shapes.set(m.shape.key, m.shape);
    // Three figures' garments, a few layers each.
    while (shapes.size > 48) shapes.delete(shapes.keys().next().value!);
    return;
  }
  try {
    const results = solveDrape(m.req, colliders.get(m.req.bodyKey) ?? null, shapes);
    const transfer = results.flatMap((r) => [...r.chains.map((c) => c.buffer), ...(r.strands ? [r.strands.buffer] : []), ...(r.cloth ? [r.cloth.buffer] : []), ...(r.push ? [r.push.buffer] : [])]);
    (self as unknown as Worker).postMessage({ seq: m.req.seq, results }, transfer as Transferable[]);
  } catch (err) {
    (self as unknown as Worker).postMessage({ seq: m.req.seq, error: String(err) });
  }
};
