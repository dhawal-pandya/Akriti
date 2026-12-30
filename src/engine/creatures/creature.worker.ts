/// <reference lib="webworker" />
import { horseData, type CreatureData } from './horseBuild';

/** Builds a creature's arrays off the main thread (the horse's skin takes a few seconds). */
const ctx = self as unknown as DedicatedWorkerGlobalScope;

function buffers(d: CreatureData): ArrayBuffer[] {
  const meshes = [d.body, ...d.ears];
  const arrays: ArrayBufferView[] = [d.body.regions];
  for (const m of meshes) arrays.push(m.position, m.normal, m.index, m.skinIndex, m.skinWeight);
  for (const s of Object.values(d.strands)) arrays.push(s.points, s.widths, s.skinIndex, s.skinWeight);
  return [...new Set(arrays.map((a) => a.buffer as ArrayBuffer))];
}

ctx.onmessage = (e: MessageEvent<{ species: string; cell?: number }>) => {
  try {
    if (e.data.species !== 'horse') throw new Error(`No such creature: ${e.data.species}`);
    const data = horseData(e.data.cell);
    ctx.postMessage({ data }, buffers(data));
  } catch (err) {
    ctx.postMessage({ error: err instanceof Error ? err.message : String(err) });
  }
};
