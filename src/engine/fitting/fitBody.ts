import { Vector3 } from 'three';
import { GARLAND_KINDS, GARLAND_SPEC, type GarlandKind } from '../../data/assets/garlandFits';
import { HAIR_FALL_EXTRA } from '../../data/assets/hairFalls';
import type { SkullFit } from '../../data/assets/skullFits';
import type { FitInput } from './fitInput';
import { drapeTo } from './garlandDrape';
import { drapeHair } from './hairDrape';
import { measureHandPoints, type HandPoints } from './handPoints';
import { buildSkinField } from './skinField';
import { measureSkull } from './skullMeasure';
import { measureEars, measureRing } from './ringMeasure';
import { measureFaceFit } from './faceMeasure';
import { measureTorso } from './torsoMeasure';
import type { FaceFit } from '../../data/assets/faceFits';
import type { TorsoFit } from '../../data/assets/torsoFits';
import { RING_STATION_IDS, type EarFit, type RingFit, type RingStation } from '../../data/assets/ringFits';

/** Every fit an item needs on one body: plain data, the same shape as the stored fits. */
export interface BodyFits {
  skull: SkullFit;
  /** Garland paths, flat [x, y, z, …] in metres, spine3 frame. */
  garlands: Record<GarlandKind, number[]>;
  /** Long-hair strands, flat [x, y, z, …] per strand, metres, head frame. */
  hairFall: number[][];
  hand: HandPoints;
  /** Rings round the limbs, waist and neck (Phase 11 jewellery). */
  rings: Record<RingStation, RingFit>;
  /** The ear lobes (earrings). */
  ears: EarFit;
  /** The lower face (beards and moustaches). */
  face: FaceFit;
  /** The torso (marks and scars on the skin). */
  torso: TorsoFit;
  /** Milliseconds each part took. */
  timings: Record<'skin' | 'skull' | 'garlands' | 'hair' | 'hand' | 'rings', number>;
}

const mm = (v: number) => Math.round(v * 1000) / 1000 + 0;
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/**
 * Fits garlands, the skull, long hair and the hand points to one body. Pure
 * and deterministic: the pose lab runs it to generate the stored fits, and the
 * browser runs it in a Web Worker for bodies without them. `skull` drapes the
 * hair on a given skull fit instead of the fresh one.
 */
export function fitBody(input: FitInput, options: { skull?: SkullFit; only?: readonly (keyof BodyFits['timings'])[] } = {}): BodyFits {
  const want = (k: keyof BodyFits['timings']) => !options.only || options.only.includes(k);
  const timings = { skin: 0, skull: 0, garlands: 0, hair: 0, hand: 0, rings: 0 };
  let t = now();
  const lap = (k: keyof typeof timings) => {
    const n = now();
    timings[k] = Math.round(n - t);
    t = n;
  };
  const [sx, sy, sz] = input.joints.spine3;
  const neck = new Vector3(...input.joints.neck).sub(new Vector3(sx, sy, sz));
  const head = new Vector3(...input.joints.head).sub(new Vector3(sx, sy, sz));
  const skin = want('garlands') || want('hair') ? buildSkinField(input.surface) : null;
  lap('skin');
  const skull = measureSkull(input.headVerts, input.headCore, input.neckTris);
  lap('skull');
  const garlands = {} as Record<GarlandKind, number[]>;
  if (skin && want('garlands'))
    for (const kind of GARLAND_KINDS) {
      const { bottomY, radius } = GARLAND_SPEC[kind];
      garlands[kind] = drapeTo(skin, neck, bottomY, radius).points.flatMap((p) => [mm(p.x), mm(p.y), mm(p.z)]);
    }
  lap('garlands');
  const hairFall = skin && want('hair') ? drapeHair(skin, head, options.skull ?? skull, HAIR_FALL_EXTRA, input.headScale).map((s) => s.flatMap((p) => [mm(p.x), mm(p.y), mm(p.z)])) : [];
  lap('hair');
  const hand = measureHandPoints(input.hand);
  lap('hand');
  const rings = Object.fromEntries(RING_STATION_IDS.map((st) => {
    const r = input.rings[st];
    return [st, measureRing(r.points, r.centre, r.axis, r.ref)];
  })) as Record<RingStation, RingFit>;
  const ears = measureEars(input.headVerts);
  const face = measureFaceFit(input.faceTris, skull, input.eye);
  const torso = measureTorso(input.torso.tris, input.torso.from, input.torso.to);
  lap('rings');
  return { skull, garlands, hairFall, hand, rings, ears, face, torso, timings };
}
