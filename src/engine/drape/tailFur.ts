import { CatmullRomCurve3, Vector3 } from 'three';
type P3 = [number, number, number];

/**
 * Fur along a vanara's tail (Phase 13.7): short strands rooted all over the
 * tail's tube, lying along it towards the tip and standing a little off it,
 * longer and fluffed out over the tuft so it ends in a brush rather than a
 * solid teardrop. The strands are laid out once (deterministically) and grown
 * again on the moving tail each time its chain moves, so the fur follows a
 * lashing or swaying tail.
 */
export interface TailFurLayout {
  count: number;
  /** Per strand: where along the tail (0 … 1), angle round it, length (m), lift off it (0 … 1). */
  u: Float32Array;
  angle: Float32Array;
  length: Float32Array;
  lift: Float32Array;
  /** Per strand width (× the fur's width). */
  widths: Float32Array;
}

/** Points per tail strand. */
export const TAIL_FUR_POINTS = 4;
/** Strands on a tail. */
export const TAIL_FUR_COUNT = 1400;
/** Stations along the tail where its frame is sampled. */
const STATIONS = 64;
/** Fur length along the tail and over its tuft (m). */
const FUR = { body: [0.014, 0.022], tuft: [0.03, 0.05] } as const;

function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The strands' places on the tail: spread evenly along it (stratified), denser over the tuft where they are longer. */
export function tailFurLayout(tuft: number, count = TAIL_FUR_COUNT, seed = 7): TailFurLayout {
  const rand = random(seed);
  const out: TailFurLayout = {
    count,
    u: new Float32Array(count),
    angle: new Float32Array(count),
    length: new Float32Array(count),
    lift: new Float32Array(count),
    widths: new Float32Array(count),
  };
  // A quarter of the strands on the tuft (a sixth of the tail), the rest along the body.
  const onTuft = Math.round(count * 0.25);
  for (let i = 0; i < count; i++) {
    const inTuft = i < onTuft;
    const k = inTuft ? i : i - onTuft;
    const n = inTuft ? onTuft : count - onTuft;
    const s = (k + rand()) / n;
    const [lo, hi] = inTuft ? FUR.tuft : FUR.body;
    out.u[i] = inTuft ? tuft + (1 - tuft) * s * 0.97 : tuft * s;
    out.angle[i] = rand() * Math.PI * 2;
    out.length[i] = lo + (hi - lo) * rand();
    out.lift[i] = inTuft ? 0.45 + 0.35 * rand() : 0.22 + 0.2 * rand();
    out.widths[i] = 0.75 + 0.5 * rand();
  }
  return out;
}

/**
 * The strands grown on the tail's chain: `radius` and `profile` give the tube's
 * radius along it, as the tube is drawn. Returns count × TAIL_FUR_POINTS points.
 */
export function growTailFur(layout: TailFurLayout, chain: P3[], radius: number, profile: (u: number) => number, out?: Float32Array): Float32Array {
  const n = TAIL_FUR_POINTS;
  const points = out ?? new Float32Array(layout.count * n * 3);
  const curve = new CatmullRomCurve3(chain.map((p) => new Vector3(...p)), false, 'centripetal');
  // A frame carried along the tail (parallel transport), so the angle round it does not twist as it bends.
  const at: Vector3[] = [];
  const tangent: Vector3[] = [];
  const normal: Vector3[] = [];
  const binormal: Vector3[] = [];
  for (let i = 0; i <= STATIONS; i++) {
    const u = i / STATIONS;
    at.push(curve.getPointAt(u));
    const t = curve.getTangentAt(u).normalize();
    tangent.push(t);
    if (i === 0) {
      const ref = Math.abs(t.x) < 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
      normal.push(ref.sub(t.clone().multiplyScalar(ref.dot(t))).normalize());
    } else {
      const prev = normal[i - 1]!;
      normal.push(prev.clone().sub(t.clone().multiplyScalar(prev.dot(t))).normalize());
    }
    binormal.push(t.clone().cross(normal[i]!));
  }
  const p = new Vector3();
  const t = new Vector3();
  const r = new Vector3();
  const d = new Vector3();
  const nb = new Vector3();
  for (let s = 0; s < layout.count; s++) {
    const u = layout.u[s]!;
    const f = u * STATIONS;
    const i = Math.min(STATIONS - 1, Math.floor(f));
    const w = f - i;
    p.copy(at[i]!).lerp(at[i + 1]!, w);
    t.copy(tangent[i]!).lerp(tangent[i + 1]!, w).normalize();
    const a = layout.angle[s]!;
    r.copy(normal[i]!).lerp(normal[i + 1]!, w).multiplyScalar(Math.cos(a));
    nb.copy(binormal[i]!).lerp(binormal[i + 1]!, w).multiplyScalar(Math.sin(a));
    r.add(nb).normalize();
    // Rooted just under the tube's surface, so no root shows floating over it.
    const rad = radius * profile(u) * 0.85;
    p.addScaledVector(r, rad);
    const lift = layout.lift[s]!;
    const len = layout.length[s]!;
    // Out of the skin at its lift, then laid back along the tail as it goes (towards the tip).
    d.copy(t).multiplyScalar(1 - lift).addScaledVector(r, lift).normalize();
    for (let k = 0; k < n; k++) {
      const x = k / (n - 1);
      const o = (s * n + k) * 3;
      const lay = 0.35 * x * x;
      points[o] = p.x + len * (x * d.x + lay * (t.x - d.x));
      points[o + 1] = p.y + len * (x * d.y + lay * (t.y - d.y));
      points[o + 2] = p.z + len * (x * d.z + lay * (t.z - d.z));
    }
  }
  return points;
}
