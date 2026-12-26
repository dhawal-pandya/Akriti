// @vitest-environment node
/**
 * Hides and bark (Roadmap 2, Phase 13): the marks drawn on cloth where it lay
 * at rest, the same every time, each pattern with marks and ground both.
 */
import { describe, expect, it } from 'vitest';
import { hideAt, type HidePattern } from './textiles';

/** Points over a band round the hips: radius 0.16 m, from 0.8 to 1.1 m up, every centimetre. */
const BAND: [number, number, number][] = [];
for (let y = 0.8; y <= 1.1; y += 0.01)
  for (let k = 0; k < 100; k++) {
    const a = (k / 100) * Math.PI * 2;
    BAND.push([Math.sin(a) * 0.16, y, Math.cos(a) * 0.16]);
  }

const share = (pattern: HidePattern, over = 0.9) => BAND.filter((p) => hideAt({ pattern, colour: '#000' }, p) > over).length / BAND.length;

describe('hides and bark', () => {
  it.each<[HidePattern, number, number]>([
    // A tiger: stripes over a good part of the hide, not most of it.
    ['stripes', 0.08, 0.5],
    // A blackbuck's pale patches.
    ['patches', 0.05, 0.6],
    // A spotted deer: small spots, well apart.
    ['spots', 0.03, 0.3],
  ])('%s: marks over part of the hide, ground over the rest', (pattern, lo, hi) => {
    expect(share(pattern)).toBeGreaterThan(lo);
    expect(share(pattern)).toBeLessThan(hi);
    expect(BAND.filter((p) => hideAt({ pattern, colour: '#000' }, p) < 0.05).length / BAND.length).toBeGreaterThan(0.3);
  });

  it('bark: streaks of its fibres, running down the cloth more than round it', () => {
    const at = (p: [number, number, number]) => hideAt({ pattern: 'fibre', colour: '#000' }, p);
    const values = BAND.map(at);
    expect(Math.max(...values)).toBeLessThanOrEqual(0.85);
    expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(0.5);
    // Neighbours a centimetre apart: more alike up and down than round.
    let down = 0, round = 0;
    for (let i = 0; i + 100 < BAND.length; i++) {
      down += Math.abs(values[i]! - values[i + 100]!);
      if ((i + 1) % 100) round += Math.abs(values[i]! - values[i + 1]!);
    }
    expect(down).toBeLessThan(round);
  });

  it('are drawn larger by their scale, and the same every time', () => {
    const p: [number, number, number] = [0.05, 0.93, 0.15];
    for (const pattern of ['stripes', 'patches', 'spots', 'fibre'] as const) expect(hideAt({ pattern, colour: '#000' }, p)).toBe(hideAt({ pattern, colour: '#000' }, p));
    // Twice the scale: the pattern at twice the distance.
    expect(hideAt({ pattern: 'patches', colour: '#000', scale: 2 }, [0.1, 1.86, 0.3])).toBeCloseTo(hideAt({ pattern: 'patches', colour: '#000' }, [0.05, 0.93, 0.15]), 6);
  });
});
