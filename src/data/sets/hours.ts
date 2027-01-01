import { Color } from 'three';
import type { SceneSet, SetHour } from '../../types/set';
import type { LightingPreset } from '../defaults/lighting';

/**
 * The hours of a set's day (Phase 15): one table drives the sky and the light,
 * so the sun seen in the sky is the sun lighting the figures. At night the key
 * light is the moon.
 *
 * - `elevation`: the sun's (or moon's) height above the horizon, degrees;
 * - `sun`: its colour and strength as a key light; `disc`: its colour in the sky;
 * - `zenith`, `horizon`: the sky's colour overhead and at the horizon (the haze takes the horizon's);
 * - `ambient`: the sky's and the ground's fill (a hemisphere light);
 * - `bounce`: light thrown back from the side away from the sun;
 * - `stars`, `clouds`: how many show (0–1); `cloudLit`, `cloudShade`: their sunlit and shaded colours;
 * - `panel`: the light on the painted backdrop (its colours are painted as at noon).
 */
export interface HourLook {
  label: string;
  elevation: number;
  sun: { colour: string; intensity: number };
  disc: string;
  zenith: string;
  horizon: string;
  ambient: { sky: string; ground: string; intensity: number };
  bounce: { colour: string; intensity: number };
  stars: number;
  clouds: number;
  cloudLit: string;
  cloudShade: string;
  panel: string;
}

export const HOURS: Record<SetHour, HourLook> = {
  dawn: {
    label: 'Dawn',
    elevation: 7,
    sun: { colour: '#ffb98e', intensity: 1.7 },
    disc: '#fff0d6',
    zenith: '#3f5f93',
    horizon: '#f3b58a',
    ambient: { sky: '#b9b2cc', ground: '#5c4a3a', intensity: 0.65 },
    bounce: { colour: '#c9b7d8', intensity: 0.35 },
    stars: 0.05,
    clouds: 0.45,
    cloudLit: '#ffc59a',
    cloudShade: '#8a7a98',
    panel: '#e2bfae',
  },
  morning: {
    label: 'Morning',
    elevation: 28,
    sun: { colour: '#fff0da', intensity: 2.8 },
    disc: '#fffaf0',
    zenith: '#3370c0',
    horizon: '#cadbea',
    ambient: { sky: '#bcd3ec', ground: '#8a7052', intensity: 0.8 },
    bounce: { colour: '#dfe8f4', intensity: 0.35 },
    stars: 0,
    clouds: 0.4,
    cloudLit: '#ffffff',
    cloudShade: '#a9b8cc',
    panel: '#f6f0e6',
  },
  noon: {
    label: 'Noon',
    elevation: 66,
    sun: { colour: '#fffaf0', intensity: 3.1 },
    disc: '#ffffff',
    zenith: '#2a66b8',
    horizon: '#c2d8ec',
    ambient: { sky: '#bcd5f0', ground: '#8a6c4a', intensity: 0.9 },
    bounce: { colour: '#e6ecf4', intensity: 0.3 },
    stars: 0,
    clouds: 0.35,
    cloudLit: '#ffffff',
    cloudShade: '#b4c2d4',
    panel: '#ffffff',
  },
  afternoon: {
    label: 'Afternoon',
    elevation: 34,
    sun: { colour: '#ffe8c4', intensity: 3.0 },
    disc: '#fff6e4',
    zenith: '#2f69b8',
    horizon: '#dcd8c8',
    ambient: { sky: '#c4d2e6', ground: '#8e6e4c', intensity: 0.85 },
    bounce: { colour: '#e8e2d6', intensity: 0.35 },
    stars: 0,
    clouds: 0.45,
    cloudLit: '#fff4e0',
    cloudShade: '#b0a8a4',
    panel: '#f8eddb',
  },
  dusk: {
    label: 'Dusk',
    elevation: 4,
    sun: { colour: '#ff8e55', intensity: 1.9 },
    disc: '#ffd2a0',
    zenith: '#2c3c6c',
    horizon: '#ee8a5c',
    ambient: { sky: '#c0a2b8', ground: '#6e5040', intensity: 1.05 },
    bounce: { colour: '#b09ac6', intensity: 0.6 },
    stars: 0.15,
    clouds: 0.5,
    cloudLit: '#ff9f6a',
    cloudShade: '#5e4a6a',
    panel: '#b88a78',
  },
  night: {
    label: 'Night',
    elevation: 42,
    sun: { colour: '#a9bde2', intensity: 1.15 },
    disc: '#eef2ff',
    zenith: '#050a18',
    horizon: '#1b2542',
    ambient: { sky: '#4a5a86', ground: '#1c1a1e', intensity: 0.75 },
    bounce: { colour: '#3e4c72', intensity: 0.35 },
    stars: 1,
    clouds: 0.25,
    cloudLit: '#56607e',
    cloudShade: '#141a2c',
    panel: '#48557a',
  },
};

const DEG = Math.PI / 180;

/** The unit direction towards the sun (or moon) for an hour, from `sunFrom` degrees round the scene (0: in front, +Z; 90: on the right, +X). */
export function sunDirection(hour: SetHour, sunFrom: number): [number, number, number] {
  const e = HOURS[hour].elevation * DEG;
  const a = sunFrom * DEG;
  return [Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)];
}

/** How far the sun's light stands from the figures (m): the shadow's source. */
export const SUN_DISTANCE = 12;

/**
 * A set's light as a lighting preset: the sun (or moon) as the key light,
 * from where it stands in the sky; the sky and the ground as the ambient
 * light; light thrown back from the side away from the sun as the fill.
 */
export function hourPreset(set: Pick<SceneSet, 'hour' | 'sunFrom'>): LightingPreset {
  const hour = HOURS[set.hour];
  const [x, y, z] = sunDirection(set.hour, set.sunFrom);
  const flat = Math.hypot(x, z) || 1;
  return {
    id: 'sun',
    label: hour.label,
    description: `The light of the set at ${hour.label.toLowerCase()}.`,
    hemisphere: { ...hour.ambient },
    key: {
      position: [x * SUN_DISTANCE, y * SUN_DISTANCE, z * SUN_DISTANCE],
      intensity: hour.sun.intensity,
      colour: hour.sun.colour,
      shadowRadius: set.hour === 'noon' ? 1.5 : set.hour === 'night' ? 3 : 2,
    },
    fill: { position: [(-x / flat) * 5, 1.2, (-z / flat) * 5], intensity: hour.bounce.intensity, colour: hour.bounce.colour },
  };
}

/** The colour of a battle's dust in the air. */
export const DUST_COLOUR = '#c8b08a';

/**
 * The horizon as a set's air makes it: the hour's own, thickened towards the
 * colour of dust by the dust hanging over the field and the haze. The sky's
 * foot, the fog and the far panels all take this one colour, so they meet without a seam.
 */
export function airHorizon(hour: SetHour, dust: number, haze: number): Color {
  const k = Math.min(0.5, dust * (0.15 + 0.35 * haze));
  // Dust catches the hour's light: at night it barely shows.
  const lit = new Color(DUST_COLOUR).multiply(new Color(HOURS[hour].panel));
  return new Color(HOURS[hour].horizon).lerp(lit, k);
}
