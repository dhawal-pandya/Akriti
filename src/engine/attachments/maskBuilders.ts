import { BufferAttribute, BufferGeometry, Group, Mesh, type Material } from 'three';
import { FACE_TOP, faceFit, facePoint, faceRadius, faceDirection, type FaceFit } from '../../data/assets/faceFits';
import { skullFit, skullPoint, type SkullFit } from '../../data/assets/skullFits';
import { apeHeadShape } from './apeHead';
import { ASSET_MATERIALS as M, hairMaterial, tube } from './assetKit';

/**
 * The monkey mask (Roadmap 2, Phase 13.5): an ape's face worn over a man's,
 * for the reading of the Ramayana that takes the vanaras as men.
 *
 * Its shape is the ape head's own face (`apeHead.ts`): the heavy brow, the
 * flat nose with open nostrils, the long upper lip and the jaw, built on the
 * same body's skull and face. Where the ape's face would sink into the man's,
 * the shell stands just off his skin. It reaches from the forehead over the
 * chin and under it, cheek to cheek, closing onto the skin at its gold rim,
 * with holes for the eyes and a cord round the back of the head.
 *
 * It is painted in the item's colour (Items → the mask): the bare face full,
 * the fur round it darker, in strokes radiating from the face; the nostrils,
 * mouth and eye rims dark. The paint is in vertex colours over the item's
 * colour, so its edges are smooth.
 */

type P3 = [number, number, number];

/** The mask's face colour when none is chosen: the red of Hanuman's face, like the sun at twilight. */
export const MASK_COLOUR = '#b5452f';

/** Rings from the middle out to the rim, and steps round. */
const RINGS = 72;
const ROUND = 240;
/** Half the mask's width (degrees of azimuth). */
const SIDE = 74;
/** How far the shell stands off the skin (m), at its middle and at its rim. */
const LIFT = 0.008;
const LIFT_RIM = 0.0035;
/** The gold rim: the outer part of the outline (as a share of the way out). */
const RIM = 0.955;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** The mask's outline and eye holes on a face (elevation `e` and azimuth `a`, degrees from the face's centre). */
export function maskLayout(f: FaceFit) {
  const P = f.profile;
  const eye = { e: f.eye.at[0], a: f.eye.at[1], he: f.eye.half[0], ha: f.eye.half[1] };
  // From above the brows to under the chin.
  const top = Math.min(FACE_TOP - 1, P.glabella + 18);
  const bottom = P.underChin + 3;
  const mid = (top + bottom) / 2;
  const half = (top - bottom) / 2;
  /**
   * A point of the mask: `u` of the way out from its middle (0 … 1, the rim
   * at 1) at angle `t` (radians; 0 to the figure's left, π/2 up). The outline
   * is a rounded shield, fuller at the jaw than at the brow.
   */
  const at = (u: number, t: number) => {
    const c = Math.cos(t);
    const s = Math.sin(t);
    const p = s < 0 ? 4 : 3;
    return { e: mid + u * half * Math.sign(s) * Math.abs(s) ** (2 / p), a: u * SIDE * Math.sign(c) * Math.abs(c) ** (2 / p) };
  };
  /** How far into an eye hole (below 1: inside it): round the eye, below the man's eyebrows. */
  const hole = (e: number, a: number) => Math.hypot((e - eye.e) / (eye.he * (e > eye.e ? 0.8 : 1.05)), (Math.abs(a) - eye.a) / (eye.ha * 1.1));
  /** The point on the eye hole's edge along the line from the hole's middle. */
  const onHole = (e: number, a: number) => {
    const h = hole(e, a) || 1e-6;
    const k = Math.sign(a) || 1;
    return { e: eye.e + (e - eye.e) / h, a: k * (eye.a + (Math.abs(a) - eye.a) / h) };
  };
  /** The outline's azimuth at an elevation above the middle (for the cord's ends). */
  const edgeA = (e: number) => SIDE * Math.max(0, 1 - Math.abs((e - mid) / half) ** 3) ** (1 / 3);
  return { top, bottom, mid, half, at, hole, onHole, edgeA, eye };
}

/** The skin's distance in a direction, the most of it round the direction (so the shell clears the nose and lips). */
function clearRadius(f: FaceFit, e: number, a: number): number {
  let r = 0;
  for (const de of [-4, 0, 4]) for (const da of [-5, 0, 5]) r = Math.max(r, faceRadius(f, Math.min(FACE_TOP, e + de), a + da));
  return r;
}

/** The skull's skin at a height (head frame y) and azimuth, by halving the polar angle. */
function skullAtHeight(fit: SkullFit, y: number, phi: number, lift: number): P3 {
  let lo = 15;
  let hi = 125;
  for (let i = 0; i < 28; i++) {
    const m = (lo + hi) / 2;
    if (skullPoint(fit, m, phi)[1] > y) lo = m;
    else hi = m;
  }
  return skullPoint(fit, (lo + hi) / 2, phi, lift);
}

/**
 * The mask's surface for a body (head frame): positions, paint (a share of
 * the item's colour, per vertex), and its triangles, the gold rim's apart.
 */
export function maskSurface(body: string | undefined) {
  const f = faceFit(body);
  const skull = skullFit(body);
  const L = maskLayout(f);
  const ape = apeHeadShape(skull, f);
  const { eye: eyeAt, mouthY, front, scale: s } = ape.marks;
  const [cx, cy, cz] = f.centre;
  /** The ape's outermost surface along a ray from the face's centre (sphere-traced inwards from outside it). */
  const apeRadius = (d: P3, from: number) => {
    let r = from;
    for (let i = 0; i < 48; i++) {
      const v = ape.sdf(cx + d[0] * r, cy + d[1] * r, cz + d[2] * r);
      if (v < 0.0004) break;
      r -= Math.max(v, 0.0006);
      if (r < 0.02) return 0;
    }
    // Settle on the surface (a step may have overshot it a little).
    let lo = r - 0.004;
    let hi = r + 0.004;
    for (let i = 0; i < 12; i++) {
      const m = (lo + hi) / 2;
      if (ape.sdf(cx + d[0] * m, cy + d[1] * m, cz + d[2] * m) < 0) lo = m;
      else hi = m;
    }
    return lo;
  };

  const cols = ROUND;
  const n = (RINGS + 1) * cols;
  const pos = new Float32Array(n * 3);
  const paint = new Float32Array(n * 3);
  const inHole = new Uint8Array(n);
  for (let i = 0; i <= RINGS; i++)
    for (let j = 0; j < cols; j++) {
      const k = i * cols + j;
      const u = i / RINGS;
      let { e, a } = L.at(u, (j / cols) * Math.PI * 2);
      // A point in an eye hole is moved onto its edge, so the holes are smooth.
      if (L.hole(e, a) < 1) {
        inHole[k] = 1;
        ({ e, a } = L.onHole(e, a));
      }
      const d = faceDirection(e, a) as P3;
      const base = clearRadius(f, e, a) + LIFT_RIM + (LIFT - LIFT_RIM) * (1 - smooth(0.7, 1, u));
      // The ape's face where it stands out from the man's, closing onto him towards the rim and round the eyes.
      const toApe = (1 - smooth(0.8, 0.97, u)) * smooth(1, 1.5, L.hole(e, a));
      const r = toApe > 0 ? base + Math.max(0, apeRadius(d, base + 0.07) + 0.0015 - base) * toApe : base;
      const x = cx + d[0] * r;
      const y = cy + d[1] * r;
      const z = cz + d[2] * r;
      pos.set([x, y, z], k * 3);

      // The paint, as a share of the item's colour: the bare face full, the fur darker in strokes radiating from the muzzle.
      const bare = clamp(ape.bare(x, y, z), 0, 1);
      const ang = Math.atan2(y - (mouthY + 0.02 * s), x);
      const stroke = smooth(-0.5, 0.7, Math.sin(ang * 74 + Math.sin(ang * 9) * 2.5 + Math.sin(ang * 23) * 0.8));
      let v = bare + (1 - bare) * (0.42 + 0.18 * stroke);
      // Creases (the nostrils, the mouth's line, round the brow) shaded by how much the shape closes in.
      let occ = 0;
      for (let q = 1; q <= 2; q++) {
        const h = 0.004 * q * s;
        occ += (h - ape.sdf(x + d[0] * h, y + d[1] * h, z + d[2] * h)) / 2 ** (q - 1);
      }
      if (toApe > 0.5) v *= clamp(1 - (occ * 10) / s, 0.4, 1);
      // Dark nostrils, a darker mouth, and dark rims round the eyes.
      if (z > front - 0.03 * s) {
        for (const side of [1, -1]) v *= 0.25 + 0.75 * smooth(0.7, 1.2, Math.hypot((x - side * 0.0075 * s) / (0.0065 * s), (y - (mouthY + 0.037 * s)) / (0.005 * s)));
        v *= 1 - 0.6 * (1 - smooth(0.004 * s, 0.009 * s, Math.abs(y - mouthY))) * (1 - smooth(0.024 * s, 0.031 * s, Math.abs(x)));
      }
      v *= 0.15 + 0.85 * smooth(1, 1.45, L.hole(e, a));
      // The brow ridge's underside, darker, as painted masks have it.
      v *= 0.55 + 0.45 * smooth(0.6, 1.2, Math.hypot((Math.abs(x) - eyeAt[0]) / (0.022 * s), (y - (eyeAt[1] + 0.017 * s)) / (0.006 * s)));
      paint.set([v, v, v], k * 3);
    }

  const rim: number[] = [];
  const face: number[] = [];
  for (let i = 0; i < RINGS; i++)
    for (let j = 0; j < cols; j++) {
      const jj = (j + 1) % cols;
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = i * cols + jj;
      const d = (i + 1) * cols + jj;
      const into = (i + 0.5) / RINGS >= RIM ? rim : face;
      // A triangle wholly in an eye hole is left out.
      if (!(inHole[a] && inHole[b] && inHole[c])) into.push(a, b, c);
      if (!(inHole[c] && inHole[b] && inHole[d])) into.push(c, b, d);
    }
  return { pos, paint, rim, face, layout: L, fit: f };
}

/**
 * The mask's built arrays (Phase 13.7): the shell's points, paint and
 * triangles (the face's and the gold rim's) and the cord's path. Computing
 * them is the long part (about 0.9 s), so the studio does it in a worker
 * (`itemBuild.ts`); `maskFromData` makes the meshes from them.
 */
export interface MaskData {
  pos: Float32Array;
  paint: Float32Array;
  face: Uint32Array;
  rim: Uint32Array;
  cord: Float32Array;
}

export function maskData(body: string | undefined): MaskData {
  const { pos, paint, rim, face, layout: L, fit: f } = maskSurface(body);
  // The cord: from the mask's sides at the eyes' height, round the back of the head.
  const sk = skullFit(body);
  const eyeE = L.eye.e;
  const ends = [-1, 1].map((side) => facePoint(f, eyeE, side * (L.edgeA(eyeE) - 3), LIFT_RIM));
  const y = (ends[0]![1] + ends[1]![1]) / 2;
  const cord: P3[] = [ends[1]!];
  for (let phi = 80; phi <= 280; phi += 10) cord.push(skullAtHeight(sk, y, phi, 0.004));
  cord.push(ends[0]!);
  return { pos, paint, face: Uint32Array.from(face), rim: Uint32Array.from(rim), cord: Float32Array.from(cord.flat()) };
}

export function monkeyMask(body: string | undefined): Group {
  return maskFromData(maskData(body));
}

/** The mask's meshes from its arrays (made on the main thread; quick). */
export function maskFromData({ pos, paint, face, rim, cord }: MaskData): Group {
  const g = new Group();
  const parts: [Uint32Array, Material, string][] = [
    // Named 'hair', so the item's colour takes its place (figureParts), the paint kept.
    [face, hairMaterial(MASK_COLOUR, true), 'mask-face'],
    [rim, M.gold, 'mask-rim'],
  ];
  for (const [index, material, name] of parts) {
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(pos, 3));
    if (name === 'mask-face') geo.setAttribute('color', new BufferAttribute(paint, 3));
    geo.setIndex(new BufferAttribute(index, 1));
    geo.computeVertexNormals();
    const mesh = new Mesh(geo, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = name;
    // Its paint is in its vertex colours: not merged with other parts (which keeps positions and normals only).
    mesh.userData.akritiKeepAttributes = true;
    g.add(mesh);
  }
  const path = Array.from({ length: cord.length / 3 }, (_, i): P3 => [cord[i * 3]!, cord[i * 3 + 1]!, cord[i * 3 + 2]!]);
  g.add(tube(path, 0.0025, M.rope, false, 64, 6));
  return g;
}

export const MASK_BUILDERS: Record<string, (bodyModelId: string | undefined) => Group> = {
  'mask-vanara': monkeyMask,
};
