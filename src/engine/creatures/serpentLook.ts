import { Color } from 'three';
import type { Coat, SpeciesLook } from './coat';
import type { CreatureData } from './creatureBuild';
import { REGIONS } from './creatureRig';

/**
 * Serpents' looks (Roadmap 2, Phase 16), painted on the regions their skin
 * carries (serpentBuild.ts): the belly, the hood's spectacles, the dark band
 * under the hood, the head's top, the tail's tip, the mouth, and bands across
 * the back. The cobra's after the Indian cobra's range of colour
 * (docs/references/serpents.md): wheaten in the south, brown, or black in the
 * north-west; the spectacles pale, ringed dark; a dark band across the throat.
 */

export const COBRA_COATS: Record<string, Coat> = {
  wheaten: { body: '#8d6a3d', belly: '#d2bd92', mark: '#f0e6cf', ring: '#1d1712', band: '#2a2019', top: '#7a5a33', tip: '#4a3828', mouth: '#7b3c40', bands: '#6f5230', mane: '#000000' },
  brown: { body: '#5a4230', belly: '#b89f78', mark: '#e6d9bd', ring: '#17120e', band: '#1a1410', top: '#4d382a', tip: '#2e231b', mouth: '#743a3e', bands: '#46331f', mane: '#000000' },
  black: { body: '#1c1a19', belly: '#4b4641', mark: '#6b655e', ring: '#0c0b0a', band: '#0b0a09', top: '#181716', tip: '#121110', mouth: '#5e2f33', bands: '#1c1a19', mane: '#000000' },
};

/** Paints a serpent's skin: the body, then its belly, bands, tail tip, head, throat band and mouth over it (the spectacles are drawn by the shader). */
function paint(data: CreatureData['body'], coat: Coat, out: Float32Array): void {
  const c = (hex: string | undefined) => new Color(hex ?? coat.body);
  const body = c(coat.body);
  const belly = c(coat.belly);
  const band = c(coat.band);
  const top = c(coat.top);
  const tip = c(coat.tip);
  const mouth = c(coat.mouth);
  const bands = c(coat.bands);
  const tmp = new Color();
  const count = data.position.length / 3;
  for (let v = 0; v < count; v++) {
    const r = v * REGIONS;
    const g = data.regions;
    tmp.copy(body);
    tmp.lerp(bands, g[r + 6]! * 0.5);
    tmp.lerp(tip, g[r + 4]! * 0.7);
    tmp.lerp(top, g[r + 3]!);
    tmp.lerp(belly, g[r]!);
    tmp.lerp(band, g[r + 2]!);
    tmp.lerp(mouth, g[r + 5]!);
    out.set([tmp.r, tmp.g, tmp.b], v * 3);
  }
}

/** Kaliya's: dark, as his name says (kāla, black); black-blue, or the indigo of the paintings; the belly slate. */
export const KALIYA_COATS: Record<string, Coat> = {
  black: { body: '#1a1d23', belly: '#4b525c', mark: '#4b525c', ring: '#0b0c0f', band: '#101216', top: '#15181d', tip: '#101216', mouth: '#5b2a30', bands: '#23272f', mane: '#000000' },
  indigo: { body: '#262d45', belly: '#5d6680', mark: '#5d6680', ring: '#0e1120', band: '#151a2b', top: '#20263b', tip: '#171b2c', mouth: '#5e2b33', bands: '#2e3652', mane: '#000000' },
};

export const KALIYA_LOOK: SpeciesLook = {
  coats: KALIYA_COATS,
  default: 'black',
  names: { black: 'Black', indigo: 'Indigo' },
  paint,
  hair: {},
  // A dark red tongue, wet.
  part: () => ({ color: '#3a1519', roughness: 0.3, clearcoat: 0.6 }),
  // His eyes red, as the paintings give them.
  eye: () => ({ iris: '#4a0b0b' }),
  // No spectacles: his hoods are plain.
  texture: { kind: 'scales', bump: 0.002, legTop: 0 },
};

export const COBRA_LOOK: SpeciesLook = {
  coats: COBRA_COATS,
  default: 'wheaten',
  names: { wheaten: 'Wheaten', brown: 'Brown', black: 'Black' },
  paint,
  hair: {},
  // A black tongue, wet.
  part: () => ({ color: '#1d1717', roughness: 0.3, clearcoat: 0.6 }),
  // A cobra's eye is dark, its round pupil hardly seen.
  eye: () => ({ iris: '#1b140e' }),
  texture: { kind: 'scales', bump: 0.0006, legTop: 0, mark: true },
  // The spectacles: pale, edged and centred dark.
  mark: (c) => ({ pale: c.mark!, ring: c.ring! }),
};
