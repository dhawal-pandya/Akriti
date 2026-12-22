/**
 * Minimises `f` over `x` within bounds (Nelder–Mead with clamping). Deterministic.
 * Stops early once the simplex's values differ by less than `tolerance` (0: never).
 */
export function minimise(f: (x: number[]) => number, x0: number[], bounds: [number, number][], iterations = 400, tolerance = 0): number[] {
  const clamp = (x: number[]) => x.map((v, i) => Math.min(bounds[i]![1], Math.max(bounds[i]![0], v)));
  const n = x0.length;
  let simplex = [clamp(x0)];
  for (let i = 0; i < n; i++) {
    const x = [...x0];
    x[i] = x[i]! + Math.max(5, (bounds[i]![1] - bounds[i]![0]) * 0.1);
    simplex.push(clamp(x));
  }
  let values = simplex.map(f);
  for (let it = 0; it < iterations; it++) {
    const order = values.map((v, i) => [v, i] as const).sort((a, b) => a[0] - b[0]);
    simplex = order.map(([, i]) => simplex[i]!);
    values = order.map(([v]) => v);
    if (tolerance > 0 && values[n]! - values[0]! < tolerance) break;
    const centroid = Array.from({ length: n }, (_, d) => simplex.slice(0, n).reduce((s, p) => s + p[d]!, 0) / n);
    const worst = simplex[n]!;
    const along = (t: number) => clamp(centroid.map((c, d) => c + t * (c - worst[d]!)));
    const xr = along(1);
    const fr = f(xr);
    if (fr < values[0]!) {
      const xe = along(2);
      const fe = f(xe);
      [simplex[n], values[n]] = fe < fr ? [xe, fe] : [xr, fr];
    } else if (fr < values[n - 1]!) {
      [simplex[n], values[n]] = [xr, fr];
    } else {
      const xc = along(-0.5);
      const fc = f(xc);
      if (fc < values[n]!) {
        [simplex[n], values[n]] = [xc, fc];
      } else {
        for (let i = 1; i <= n; i++) {
          simplex[i] = clamp(simplex[i]!.map((v, d) => simplex[0]![d]! + 0.5 * (v - simplex[0]![d]!)));
          values[i] = f(simplex[i]!);
        }
      }
    }
  }
  const best = values.indexOf(Math.min(...values));
  return simplex[best]!;
}
