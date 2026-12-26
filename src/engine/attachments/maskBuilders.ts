import { BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial, type Material } from 'three';
import { FACE_TOP, faceFit, facePoint, faceRadius, faceDirection, type FaceFit } from '../../data/assets/faceFits';
import { skullFit, skullPoint, type SkullFit } from '../../data/assets/skullFits';
import { ASSET_MATERIALS as M, hairMaterial, tube } from './assetKit';

/**
 * The monkey mask (Roadmap 2, Phase 13.5): a vanara's face worn over a
 * man's, for the reading of the Ramayana that takes the vanaras as men.
 * Built on each body's measured face, so it fits any face: a painted shell
 * standing about a centimetre off the skin from the forehead to the chin,
 * cheek to cheek, with a muzzle, a jutting brow and full cheeks raised on
 * it. It has holes for the eyes, a gold rim and a cord round the back of
 * the head. Its face colour is the item's colour (Items → the mask), the
 * muzzle pale, the brows, eye rims and nose painted dark, the lips red.
 */

type P3 = [number, number, number];

/** The mask's face colour when none is chosen: the red of Hanuman's face, like the sun at twilight. */
export const MASK_COLOUR = '#b5452f';

const paint = (colour: string, name: string) => new MeshStandardMaterial({ name, color: colour, roughness: 0.55, metalness: 0, side: DoubleSide });
const PAINT = {
  muzzle: paint('#ead8b8', 'mask-muzzle'),
  dark: paint('#1a1311', 'mask-dark'),
  lips: paint('#7a1d1d', 'mask-lips'),
};

const STEP_E = 0.8;
const STEP_A = 1;
const SIDE = 72;
/** How far the shell stands off the skin (m), at its middle and at its rim. */
const LIFT = 0.009;
const LIFT_RIM = 0.005;

const bump = (de: number, da: number) => Math.exp(-(de * de + da * da));
/** A rounder plateau than `bump`: full over most of its width, then falling away. */
const block = (de: number, da: number) => Math.exp(-((de * de + da * da) ** 2));

/** The mask's shape and paint on a face. */
export function maskLayout(f: FaceFit) {
  const P = f.profile;
  const eye = { e: f.eye.at[0], a: f.eye.at[1], he: f.eye.half[0], ha: f.eye.half[1] };
  const bottom = P.chin - 2;
  const top = Math.min(FACE_TOP - 1, P.glabella + 20);
  const mid = (top + bottom) / 2;
  const half = (top - bottom) / 2;
  const muzzleE = (P.noseBase + P.mouth) / 2 - 2;
  /** Inside the mask's outline: a rounded shield (a superellipse). */
  const inside = (e: number, a: number) => Math.abs(a / SIDE) ** 3 + Math.abs((e - mid) / half) ** 3 <= 1;
  /** How far towards the outline (0 at the middle, 1 on it). */
  const outward = (e: number, a: number) => Math.abs(a / SIDE) ** 3 + Math.abs((e - mid) / half) ** 3;
  /** In an eye hole (either eye). */
  const eyeHole = (e: number, a: number, grow = 1) => ((e - eye.e) / (eye.he * 1.3 * grow)) ** 2 + ((Math.abs(a) - eye.a) / (eye.ha * 1.15 * grow)) ** 2 < 1;
  /** The raised features (m off the shell). */
  const relief = (e: number, a: number) => {
    const muzzle = 0.03 * block((e - muzzleE) / 13, a / 24);
    const brow = 0.012 * bump((e - (eye.e + eye.he + 4)) / 4, (Math.abs(a) - eye.a) / 13);
    const cheek = 0.009 * bump((e - (eye.e - 15)) / 9, (Math.abs(a) - (eye.a + 13)) / 12);
    return muzzle + brow + cheek;
  };
  /** The paint at a place: the muzzle, the dark brows, eye rims and nose, the lips, or the face colour. */
  const paintAt = (e: number, a: number): 'face' | 'muzzle' | 'dark' | 'lips' | 'rim' => {
    if (outward(e, a) > 0.86) return 'rim';
    if (eyeHole(e, a, 1.35)) return 'dark';
    // The brows: arcs over the eyes, thick in the middle and tapering at both ends.
    const across = (Math.abs(a) - eye.a + 1) / 12;
    if (Math.abs(across) < 1) {
      const arc = eye.e + eye.he + 4.5 + 2.5 * (1 - across * across);
      if (Math.abs(e - arc) < 1.8 * (1 - across * across) + 0.4) return 'dark';
    }
    // The nostrils: two ovals on the muzzle's top; the mouth: a line curving up at its ends.
    if (((e - (P.noseBase + 3)) / 2.2) ** 2 + ((Math.abs(a) - 4) / 2.6) ** 2 < 1) return 'dark';
    if (Math.abs(a) < 15 && Math.abs(e - (P.mouth + 2.5 * (a / 15) ** 2)) < 1 + 0.6 * (1 - Math.abs(a) / 15)) return 'lips';
    if (((e - muzzleE) / 12) ** 2 + (a / 21) ** 2 < 1) return 'muzzle';
    return 'face';
  };
  return { top, bottom, mid, half, inside, outward, eyeHole, relief, paintAt, eye };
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

export function monkeyMask(body: string | undefined): Group {
  const f = faceFit(body);
  const L = maskLayout(f);
  const rows = Math.round((L.top - L.bottom) / STEP_E);
  const cols = Math.round((2 * SIDE) / STEP_A);
  const at = (i: number, j: number) => ({ e: L.top - i * STEP_E, a: -SIDE + j * STEP_A });
  const pos = new Float32Array((rows + 1) * (cols + 1) * 3);
  for (let i = 0; i <= rows; i++)
    for (let j = 0; j <= cols; j++) {
      const { e, a } = at(i, j);
      const lift = LIFT_RIM + (LIFT - LIFT_RIM) * (1 - Math.min(1, L.outward(e, a))) + L.relief(e, a);
      const d = faceDirection(e, a);
      const r = clearRadius(f, e, a) + lift;
      pos.set([f.centre[0] + d[0] * r, f.centre[1] + d[1] * r, f.centre[2] + d[2] * r], (i * (cols + 1) + j) * 3);
    }
  // Triangles by paint, each kept if its middle lies on the mask and outside the eyes.
  const groups: Record<string, number[]> = { face: [], muzzle: [], dark: [], lips: [], rim: [] };
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < cols; j++) {
      const { e, a } = at(i + 0.5, j + 0.5);
      if (!L.inside(e, a) || L.eyeHole(e, a)) continue;
      const k = (ii: number, jj: number) => ii * (cols + 1) + jj;
      // Wound so the front faces out of the face.
      groups[L.paintAt(e, a)]!.push(k(i, j), k(i + 1, j), k(i, j + 1), k(i, j + 1), k(i + 1, j), k(i + 1, j + 1));
    }
  const shell = new BufferGeometry();
  shell.setAttribute('position', new BufferAttribute(pos, 3));
  const materials: Record<string, Material> = { face: hairMaterial(MASK_COLOUR), muzzle: PAINT.muzzle, dark: PAINT.dark, lips: PAINT.lips, rim: M.gold };
  const g = new Group();
  for (const [paintName, index] of Object.entries(groups)) {
    if (!index.length) continue;
    const geo = shell.clone();
    geo.setIndex(index);
    geo.computeVertexNormals();
    const mesh = new Mesh(geo, materials[paintName]!);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = `mask-${paintName}`;
    g.add(mesh);
  }
  // The cord: from the mask's sides at the eyes' height, round the back of the head.
  const sk = skullFit(body);
  const eyeE = L.eye.e;
  const ends = [-1, 1].map((s) => facePoint(f, eyeE, s * (SIDE - 3), LIFT_RIM));
  const y = (ends[0]![1] + ends[1]![1]) / 2;
  const cord: P3[] = [ends[1]!];
  for (let phi = 80; phi <= 280; phi += 10) cord.push(skullAtHeight(sk, y, phi, 0.004));
  cord.push(ends[0]!);
  g.add(tube(cord, 0.0025, M.rope, false, 64, 6));
  return g;
}

export const MASK_BUILDERS: Record<string, (bodyModelId: string | undefined) => Group> = {
  'mask-vanara': monkeyMask,
};
