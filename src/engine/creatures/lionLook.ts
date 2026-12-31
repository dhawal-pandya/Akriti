import { Color } from 'three';
import type { Coat, SpeciesLook } from './coat';
import type { CreatureData } from './creatureBuild';
import { REGIONS } from './creatureRig';

/**
 * The lion's coats (Phase 14): tawny (the default), golden, black-maned and
 * white, each with its paler underside, white muzzle, dark nose, lips and
 * pads, and a mane darker behind than the ruff round the face. Its eyes are
 * amber with a round pupil.
 */

export const LION_COATS: Record<string, Coat> = {
  tawny: { body: '#b48653', belly: '#d9c29a', muzzle: '#ece2cf', dark: '#2a1b15', pad: '#3a2a22', tip: '#2b1d15', mane: '#6e4727', ruff: '#a77a44', mouth: '#5a2420' },
  golden: { body: '#c99a5e', belly: '#e6d3ae', muzzle: '#f2e9d7', dark: '#33231b', pad: '#45322a', tip: '#3a2a1e', mane: '#9a6a34', ruff: '#d6a862', mouth: '#5e2622' },
  'black-maned': { body: '#a67e4e', belly: '#d2bb95', muzzle: '#e8ddc9', dark: '#22160f', pad: '#33251d', tip: '#1d140f', mane: '#1d1510', ruff: '#7a5532', mouth: '#52201c' },
  white: { body: '#e2d8c6', belly: '#efe8dc', muzzle: '#f6f1ea', dark: '#7a5d50', pad: '#8b6f62', tip: '#b3a08a', mane: '#e4d6bd', ruff: '#f0e6d4', mouth: '#7a3a36' },
};

function paint(data: CreatureData['body'], coat: Coat, out: Float32Array): void {
  const c = (hex: string | undefined) => new Color(hex ?? coat.body);
  const body = c(coat.body);
  const belly = c(coat.belly);
  const muzzle = c(coat.muzzle);
  const dark = c(coat.dark);
  const pad = c(coat.pad);
  const tip = c(coat.tip);
  const mouth = c(coat.mouth);
  const crown = c(coat.ruff ?? coat.mane);
  const tmp = new Color();
  const count = data.position.length / 3;
  for (let v = 0; v < count; v++) {
    const y = data.position[v * 3 + 1]!;
    const r = v * REGIONS;
    tmp.copy(body);
    // A little darker along the back.
    tmp.multiplyScalar(1 - 0.08 * Math.max(0, Math.min(1, (y - 0.9) / 0.15)));
    tmp.lerp(belly, data.regions[r]!);
    tmp.lerp(muzzle, data.regions[r + 2]!);
    tmp.lerp(dark, data.regions[r + 3]!);
    tmp.lerp(tip, data.regions[r + 4]!);
    tmp.lerp(pad, data.regions[r + 1]!);
    tmp.lerp(mouth, data.regions[r + 5]!);
    // Under the crown's hair, the hair's colour.
    tmp.lerp(crown, data.regions[r + 6]!);
    out.set([tmp.r, tmp.g, tmp.b], v * 3);
  }
}

export const LION_LOOK: SpeciesLook = {
  coats: LION_COATS,
  default: 'tawny',
  names: { tawny: 'Tawny', golden: 'Golden', 'black-maned': 'Black-maned', white: 'White' },
  paint,
  hair: {
    mane: { width: 0.0023, stiff: [0.06, 0.3], taper: 0.5, wind: 0.3 },
    ruff: { width: 0.0018, stiff: [0.08, 0.3], taper: 0.55, colour: (c) => c.ruff ?? c.mane, wind: 0.25 },
    tuft: { width: 0.0017, stiff: [0.02, 0.1], taper: 0.5, colour: (c) => c.tip ?? c.mane },
    // Stiff: carried by the face whatever the pose.
    whiskers: { width: 0.0006, stiff: [0.5, 1], taper: 0.9, colour: () => '#f4f0e8' },
  },
  part: (kind, c) =>
    kind === 'ear'
      ? { color: `#${new Color(c.body).lerp(new Color(c.tip ?? c.body), 0.25).getHexString()}`, roughness: 0.7, coated: true }
      : { color: '#eee5d0', roughness: 0.3, clearcoat: 0.6 },
  eye: () => ({ iris: '#c8973a', pupil: '#0b0806' }),
  texture: { kind: 'hair', bump: 0.0001, legTop: 0.62 },
};
