import { BoxGeometry, CylinderGeometry, ExtrudeGeometry, Group, Shape, SphereGeometry, TorusGeometry, Vector3, type Group as GroupT } from 'three';
import { ASSET_MATERIALS as M, DEG, group, mat, part, tube } from './assetKit';
import { beads, paisley, scrollAt } from './jewelleryBuilders';

/**
 * The puja pandal's stage (Phase 14.5), after Kolkata's Durga images (Ekdalia
 * Evergreen Club's, 2017): the *chalchitra*, the great arch behind the
 * goddess, and the platform the images stand on. Scenery: origin on the
 * ground at the middle, +Y up, facing +Z.
 *
 * The chalchitra is a tall round-headed arch: a broad band of lacquer under
 * a ray of gold paisley scrolls, packed edge to edge and pointing outward
 * like a peacock's tail, bossed along its outer edge and corded along its
 * inner; three great lobes crown it, each a ring of scrolls round a
 * medallion of blue enamel with a small gold figure seated in it.
 */

type P3 = [number, number, number];

const LACQUER = mat('#4a1512', 0.55);
const ENAMEL = mat('#4b4c9c', 0.35);
const VELVET = mat('#5a0f14', 0.9);

/** The arch's measure (m): the centre of its round head, its inner and outer radii, the foot of its legs. */
export const CHALCHITRA = { centreY: 1.95, inner: 1.18, outer: 1.52, foot: 0.22 } as const;

/** A point on the arch's mid-line `r` from the centre, `s` along the outline: s in [−1, 1] up one leg, round the head and down the other. */
function archPoint(s: number, r: number, depth = 0): { at: P3; out: P3 } {
  const { centreY, foot } = CHALCHITRA;
  // The legs take the first and last quarters of s, the head the middle half.
  const leg = centreY - foot;
  const head = Math.PI * r;
  const total = 2 * leg + head;
  const d = ((s + 1) / 2) * total;
  if (d < leg) return { at: [-r, foot + d, depth], out: [-1, 0, 0] };
  if (d > leg + head) return { at: [r, centreY - (d - leg - head), depth], out: [1, 0, 0] };
  const a = Math.PI - ((d - leg) / head) * Math.PI;
  return { at: [Math.cos(a) * r, centreY + Math.sin(a) * r, depth], out: [Math.cos(a), Math.sin(a), 0] };
}

/** A lobe of the crest: a ring of scrolls round a blue medallion holding a small seated gold figure. */
function lobe(radius: number): Group {
  const g = group();
  const disc = radius * 0.55;
  g.add(part(new CylinderGeometry(disc, disc, 0.03, 40), ENAMEL, [0, 0, 0], [90 * DEG, 0, 0]));
  g.add(part(new TorusGeometry(disc, 0.018, 8, 48), M.gold, [0, 0, 0.016]));
  // The figure: seated on a lotus, a crown on its head.
  const f = disc / 0.18;
  g.add(part(new SphereGeometry(0.05 * f, 16, 10), M.gold, [0, -0.07 * f, 0.03], [0, 0, 0], [1.3, 0.45, 0.5]));
  g.add(part(new SphereGeometry(0.045 * f, 16, 10), M.gold, [0, -0.015 * f, 0.03], [0, 0, 0], [0.8, 1.05, 0.5]));
  g.add(part(new SphereGeometry(0.024 * f, 14, 10), M.gold, [0, 0.055 * f, 0.03], [0, 0, 0], [1, 1.1, 0.8]));
  g.add(part(new CylinderGeometry(0.012 * f, 0.02 * f, 0.04 * f, 12), M.gold, [0, 0.09 * f, 0.03]));
  const ring = 9;
  for (let k = 0; k < ring; k++) {
    const a = (k / ring) * Math.PI * 2 + Math.PI / 2;
    const at: P3 = [Math.cos(a) * disc * 1.22, Math.sin(a) * disc * 1.22, 0.01];
    g.add(scrollAt(paisley(radius * 0.62, (k % 2 ? 1 : -1) * 1.4, k % 3 ? M.ruby : M.emerald, 0.6), at, [Math.cos(a), Math.sin(a), 0], [0, 0, 1]));
  }
  return g;
}

export const PANDAL_BUILDERS: Record<string, () => GroupT> = {
  chalchitra: () => {
    const { centreY, inner, outer, foot } = CHALCHITRA;
    // The band: the arch's outline, outer edge up one side and round, inner edge back.
    const s = new Shape();
    s.moveTo(-outer, foot);
    s.lineTo(-outer, centreY);
    s.absarc(0, centreY, outer, Math.PI, 0, true);
    s.lineTo(outer, foot);
    s.lineTo(inner, foot);
    s.lineTo(inner, centreY);
    s.absarc(0, centreY, inner, 0, Math.PI, false);
    s.lineTo(-inner, foot);
    s.closePath();
    const band = new ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.012, bevelSegments: 2, curveSegments: 64 });
    band.translate(0, 0, -0.04);
    const g = group(part(band, LACQUER));
    const mid = (inner + outer) / 2;
    // The rays: scrolls edge to edge along the band, pointing out, bulbs inward, their tips curled round (not spikes).
    const rays = 52;
    for (let k = 0; k < rays; k++) {
      const t = -1 + (2 * (k + 0.5)) / rays;
      const { at, out } = archPoint(t, inner + 0.07, 0.012);
      const len = (outer - inner) * 0.8;
      const curl = (k % 2 ? 1 : -1) * 1.25;
      g.add(scrollAt(paisley(len, curl, k % 4 === 1 ? M.emerald : M.ruby, 0.5), at, out, [0, 0, 1]));
    }
    // The inner cord and the outer bosses.
    const cord: P3[] = [];
    for (let k = 0; k <= 120; k++) cord.push(archPoint(-1 + (2 * k) / 120, inner + 0.012, 0.012).at);
    g.add(tube(cord, 0.022, M.gold, false, 240, 8));
    // The scalloped edge: a row of lacquer roundels rimmed in gold, half beyond the band, a gold boss at the heart of each.
    const bosses: Vector3[] = [];
    const n = 64;
    const scallops = 40;
    const roundel = new CylinderGeometry(0.078, 0.078, 0.025, 28);
    const rim = new TorusGeometry(0.074, 0.01, 6, 28);
    for (let k = 0; k <= scallops; k++) {
      const { at } = archPoint(-1 + (2 * k) / scallops, outer + 0.015, -0.012);
      g.add(part(roundel, LACQUER, at, [90 * DEG, 0, 0]));
      g.add(part(rim, M.gold, [at[0], at[1], at[2] + 0.014]));
      bosses.push(new Vector3(at[0], at[1], at[2] + 0.02));
    }
    g.add(beads(bosses, 0.03, M.gold, [12, 8]));
    // A second, smaller row of pearls just inside the bosses.
    const pearls: Vector3[] = [];
    for (let k = 0; k <= 2 * n; k++) pearls.push(new Vector3(...archPoint(-1 + k / n, outer - 0.035, 0.025).at));
    g.add(beads(pearls, 0.011, M.pearl, [8, 6]));
    // The crest: three lobes on the head, the middle one highest.
    for (const [a, r, lift] of [
      [90, 0.36, 0.28],
      [52, 0.27, 0.16],
      [128, 0.27, 0.16],
    ] as const) {
      const l = lobe(r);
      const rad = a * DEG;
      l.position.set(Math.cos(rad) * (outer + lift), centreY + Math.sin(rad) * (outer + lift), 0.0);
      g.add(l);
    }
    // The feet: stepped gold plinths under each leg.
    for (const x of [-mid, mid]) {
      g.add(part(new BoxGeometry(outer - inner + 0.12, 0.08, 0.16), M.gold, [x, foot - 0.04, -0.01]));
      g.add(part(new BoxGeometry(outer - inner + 0.22, 0.14, 0.22), LACQUER, [x, (foot - 0.08) / 2, -0.01]));
    }
    return g;
  },

  /**
   * The platform: dark red velvet, its top edge bound in gold, a row of gold
   * rosettes along the front and swags of marigold hung from them.
   */
  'pandal-stage': () => {
    const W = 4.6;
    const D = 2.2;
    const H = 0.3;
    const g = group(part(new BoxGeometry(W, H, D), VELVET, [0, H / 2, 0]));
    // A gold rim round the top's edge, the velvet open within it.
    for (const z of [-1, 1]) g.add(part(new BoxGeometry(W + 0.02, 0.035, 0.04), M.gold, [0, H - 0.0145, z * (D / 2 - 0.01)]));
    for (const x of [-1, 1]) g.add(part(new BoxGeometry(0.04, 0.035, D + 0.02), M.gold, [x * (W / 2 - 0.01), H - 0.0145, 0]));
    g.add(part(new BoxGeometry(W + 0.02, 0.025, 0.01), M.gold, [0, 0.03, D / 2 + 0.006]));
    const front = D / 2 + 0.012;
    const rosettes = 12;
    for (let k = 0; k < rosettes; k++) {
      const x = -W / 2 + (W * (k + 0.5)) / rosettes;
      const r = group(part(new CylinderGeometry(0.045, 0.045, 0.012, 24), M.gold, [0, 0, 0], [90 * DEG, 0, 0]), part(new SphereGeometry(0.018, 12, 8), M.ruby, [0, 0, 0.01], [0, 0, 0], [1, 1, 0.6]));
      const petals: Vector3[] = [];
      for (let j = 0; j < 10; j++) petals.push(new Vector3(Math.cos((j / 10) * Math.PI * 2) * 0.034, Math.sin((j / 10) * Math.PI * 2) * 0.034, 0.008));
      r.add(beads(petals, 0.009, M.gold, [8, 6]));
      r.position.set(x, H - 0.085, front);
      g.add(r);
      if (k < rosettes - 1) {
        // A marigold swag to the next rosette.
        const x1 = -W / 2 + (W * (k + 1.5)) / rosettes;
        const swag: Vector3[] = [];
        for (let j = 0; j <= 14; j++) {
          const t = j / 14;
          swag.push(new Vector3(x + (x1 - x) * t, H - 0.09 - 0.085 * Math.sin(Math.PI * t), front + 0.025));
        }
        g.add(beads(swag, 0.021, M.marigold, [8, 6]));
      }
    }
    return g;
  },
};

/** The stage's height (m): figures on it stand this much higher. */
export const PANDAL_STAGE_HEIGHT = 0.3;
