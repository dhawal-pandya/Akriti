/// <reference lib="webworker" />
import type { CreatureData } from './creatureBuild';
import { CREATURE_BUILDERS } from './creatureSpecies';

/** Builds a creature's arrays off the main thread (a skin takes a few seconds). */
const ctx = self as unknown as DedicatedWorkerGlobalScope;

function buffers(d: CreatureData): ArrayBuffer[] {
  const meshes = [d.body, ...d.parts];
  const arrays: ArrayBufferView[] = [d.body.regions];
  const { scales, marks } = d.body as { scales?: Float32Array; marks?: Float32Array };
  if (scales) arrays.push(scales);
  if (marks) arrays.push(marks);
  for (const m of meshes) arrays.push(m.position, m.normal, m.index, m.skinIndex, m.skinWeight);
  for (const s of Object.values(d.strands)) arrays.push(s.points, s.widths, s.skinIndex, s.skinWeight);
  return [...new Set(arrays.map((a) => a.buffer as ArrayBuffer))];
}

ctx.onmessage = (e: MessageEvent<{ species: string; cell?: number }>) => {
  try {
    const build = CREATURE_BUILDERS[e.data.species];
    if (!build) throw new Error(`No such creature: ${e.data.species}`);
    const data = build(e.data.cell);
    ctx.postMessage({ data }, buffers(data));
  } catch (err) {
    ctx.postMessage({ error: err instanceof Error ? err.message : String(err) });
  }
};
