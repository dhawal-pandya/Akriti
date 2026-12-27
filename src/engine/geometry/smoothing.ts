/**
 * Surface smoothing shared by the body's soft morph and the soft face (Roadmap
 * 2, Phase 13.7): a mesh welded where its vertices share a position (UV seams
 * split them), each welded vertex's neighbours, and Taubin smoothing over them.
 */

/** Welded ids for each vertex (vertices at one position share an id) and each welded vertex's neighbours. */
export function weldedNeighbours(positions: ArrayLike<number>, index: ArrayLike<number> | null): { weld: Int32Array; neighbours: Set<number>[] } {
  const count = positions.length / 3;
  const weld = new Int32Array(count);
  const ids = new Map<string, number>();
  for (let i = 0; i < count; i++) {
    const k = `${positions[i * 3]!.toFixed(5)},${positions[i * 3 + 1]!.toFixed(5)},${positions[i * 3 + 2]!.toFixed(5)}`;
    let id = ids.get(k);
    if (id === undefined) ids.set(k, (id = ids.size));
    weld[i] = id;
  }
  const neighbours = Array.from({ length: ids.size }, () => new Set<number>());
  const corners = index ? index.length : count;
  for (let t = 0; t + 2 < corners; t += 3) {
    const c = [0, 1, 2].map((k) => weld[index ? index[t + k]! : t + k]!);
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) if (a !== b) neighbours[c[a]!]!.add(c[b]!);
  }
  return { weld, neighbours };
}

/** Taubin smoothing of welded positions in place: each pass pulls towards the neighbours' mean, then pushes back out (so the volume stays). */
export function taubin(at: Float32Array, neighbours: Set<number>[], passes: number): void {
  const n = neighbours.length;
  const next = new Float32Array(n * 3);
  const step = (f: number) => {
    for (let v = 0; v < n; v++) {
      const ns = neighbours[v]!;
      if (!ns.size) {
        next[v * 3] = at[v * 3]!;
        next[v * 3 + 1] = at[v * 3 + 1]!;
        next[v * 3 + 2] = at[v * 3 + 2]!;
        continue;
      }
      let x = 0;
      let y = 0;
      let z = 0;
      for (const u of ns) {
        x += at[u * 3]!;
        y += at[u * 3 + 1]!;
        z += at[u * 3 + 2]!;
      }
      const k = 1 / ns.size;
      next[v * 3] = at[v * 3]! + f * (x * k - at[v * 3]!);
      next[v * 3 + 1] = at[v * 3 + 1]! + f * (y * k - at[v * 3 + 1]!);
      next[v * 3 + 2] = at[v * 3 + 2]! + f * (z * k - at[v * 3 + 2]!);
    }
    at.set(next);
  };
  for (let i = 0; i < passes; i++) {
    step(0.5);
    step(-0.53);
  }
}
