import { Color } from 'three';
import type { Coat, SpeciesLook } from './coat';
import type { CreatureData } from './creatureBuild';
import { REGIONS } from './creatureRig';

/**
 * The bull's coats (Phase 14): Nandi's white (the default; an Ongole bull's,
 * grey over the hump, neck and shoulders), the silver-grey of a Kankrej with
 * its dark forehand, the red of a Gir and a black. The hooves, muzzle and
 * eye rims dark, the horns the colour of horn.
 */

export const BULL_COATS: Record<string, Coat> = {
  white: { body: '#e6e1d6', forehand: '#b7b2a8', hoof: '#2b2724', muzzle: '#33302d', eye: '#2c2825', tip: '#2b2724', mane: '#2b2724', horn: '#8e8270' },
  grey: { body: '#b3afa6', forehand: '#5f5c57', hoof: '#25221f', muzzle: '#2a2724', eye: '#232120', tip: '#1f1d1b', mane: '#1f1d1b', horn: '#6f6556' },
  red: { body: '#8c4a2c', forehand: '#6b3520', hoof: '#2e2420', muzzle: '#6e5a50', eye: '#4a3328', tip: '#2e1e18', mane: '#2e1e18', horn: '#b3a184' },
  black: { body: '#2a2624', forehand: '#1d1a19', hoof: '#171514', muzzle: '#2f2c2a', eye: '#1a1817', tip: '#141211', mane: '#141211', horn: '#54493e' },
};

function paint(data: CreatureData['body'], coat: Coat, out: Float32Array): void {
  const c = (hex: string | undefined) => new Color(hex ?? coat.body);
  const body = c(coat.body);
  const forehand = c(coat.forehand);
  const hoof = c(coat.hoof);
  const muzzle = c(coat.muzzle);
  const eye = c(coat.eye);
  const tip = c(coat.tip);
  const tmp = new Color();
  const count = data.position.length / 3;
  for (let v = 0; v < count; v++) {
    const r = v * REGIONS;
    tmp.copy(body);
    tmp.lerp(forehand, data.regions[r]!);
    tmp.lerp(muzzle, data.regions[r + 2]!);
    tmp.lerp(eye, data.regions[r + 3]!);
    tmp.lerp(tip, data.regions[r + 4]!);
    tmp.lerp(hoof, data.regions[r + 1]!);
    out.set([tmp.r, tmp.g, tmp.b], v * 3);
  }
}

export const BULL_LOOK: SpeciesLook = {
  coats: BULL_COATS,
  default: 'white',
  names: { white: 'White (Nandi)', grey: 'Grey', red: 'Red', black: 'Black' },
  paint,
  hair: { switch: { width: 0.0018, stiff: [0.02, 0.1], taper: 0.5 } },
  part: (kind, c) =>
    kind === 'ear'
      ? { color: `#${new Color(c.body).lerp(new Color(c.forehand ?? c.body), 0.4).getHexString()}`, roughness: 0.75, coated: true }
      : { color: c.horn ?? '#8e8270', roughness: 0.45, clearcoat: 0.3 },
  eye: () => ({ iris: '#1c130e' }),
  texture: { kind: 'hair', bump: 0.00007, legTop: 0.85 },
};
