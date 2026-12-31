import { Color } from 'three';
import type { Coat, SpeciesLook } from './coat';
import type { CreatureData } from './creatureBuild';
import { REGIONS } from './creatureRig';

/**
 * The elephant's hides (Phase 14): grey (the default), a darker grey with
 * the reddish dust of a forest elephant, and Airavata's white. An old
 * tusker's face and trunk freckled pale pink; the nails and soles pale; the
 * tusks ivory; the eyes dark amber.
 */

export const ELEPHANT_COATS: Record<string, Coat> = {
  grey: { body: '#6f6965', freckle: '#c9a596', nail: '#b9ab96', sole: '#3e3935', tip: '#3a3532', mane: '#1d1a18' },
  dusty: { body: '#5d4f48', freckle: '#b88f80', nail: '#ae9f89', sole: '#352e2a', tip: '#2f2926', mane: '#1a1614' },
  white: { body: '#e4e0d9', freckle: '#efd2c6', nail: '#e8dccb', sole: '#a8a29a', tip: '#c8c1b6', mane: '#d9d2c6' },
};

function paint(data: CreatureData['body'], coat: Coat, out: Float32Array): void {
  const c = (hex: string | undefined) => new Color(hex ?? coat.body);
  const body = c(coat.body);
  const freckle = c(coat.freckle);
  const nail = c(coat.nail);
  const sole = c(coat.sole);
  const tip = c(coat.tip);
  const tmp = new Color();
  const count = data.position.length / 3;
  for (let v = 0; v < count; v++) {
    const y = data.position[v * 3 + 1]!;
    const r = v * REGIONS;
    tmp.copy(body);
    // A little darker low on the legs, where the dust and mud are.
    tmp.multiplyScalar(1 - 0.08 * Math.max(0, Math.min(1, (0.6 - y) / 0.5)));
    tmp.lerp(freckle, data.regions[r]!);
    tmp.lerp(tip, data.regions[r + 4]!);
    tmp.lerp(sole, data.regions[r + 2]!);
    tmp.lerp(nail, data.regions[r + 1]!);
    out.set([tmp.r, tmp.g, tmp.b], v * 3);
  }
}

export const ELEPHANT_LOOK: SpeciesLook = {
  coats: ELEPHANT_COATS,
  default: 'grey',
  names: { grey: 'Grey', dusty: 'Dusty', white: 'White (Airavata)' },
  paint,
  hair: { tuft: { width: 0.0024, stiff: [0.04, 0.16], taper: 0.6 } },
  part: (kind, c) =>
    kind === 'ear'
      ? { color: `#${new Color(c.body).lerp(new Color(c.freckle ?? c.body), 0.12).getHexString()}`, roughness: 0.85, coated: true }
      : { color: '#efe6d2', roughness: 0.32, clearcoat: 0.5 },
  eye: () => ({ iris: '#5a3a1e', pupil: '#0d0907' }),
  texture: { kind: 'hide', bump: 0.0009, legTop: 1.3 },
};
