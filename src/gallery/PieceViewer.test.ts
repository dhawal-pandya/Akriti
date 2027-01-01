import { describe, expect, it } from 'vitest';
import { lowestPolar } from './PieceViewer';
import type { PieceView } from '../data/gallery/pieces';

const view = (position: [number, number, number], target: [number, number, number]) =>
  ({ camera: { position, target }, fov: 40, aspect: 1.6, lighting: 'studio', lightIntensity: 1, background: 'studio', floor: 'shadow' }) as unknown as PieceView;

describe('how low the gallery viewer may orbit', () => {
  it('stops at the horizon for a piece seen from level or above', () => {
    const v = view([0, 1.8, 6], [0, 1.5, 0]);
    expect(lowestPolar(v, 1.5, 6)).toBeCloseTo(Math.PI * 0.495);
  });

  it('opens as low as the piece’s own camera when it looks up at its subject, so the piece is seen as staged', () => {
    // The sortie at Lanka's gates: from 1.5 m up to the gate tower.
    const v = view([0.4, 1.5, 12.8], [1.0, 4.3, -0.8]);
    const d = Math.hypot(0.6, 2.8, 13.6);
    const own = Math.acos((1.5 - 4.3) / d);
    expect(own).toBeGreaterThan(Math.PI / 2);
    expect(lowestPolar(v, 4.3, d)).toBeCloseTo(own);
  });

  it('never lets the camera below the ground, however far out it is zoomed', () => {
    const v = view([0.4, 1.5, 12.8], [1.0, 4.3, -0.8]);
    for (const d of [20, 30, 41]) {
      const polar = lowestPolar(v, 4.3, d);
      expect(4.3 + d * Math.cos(polar)).toBeGreaterThanOrEqual(0.2 - 1e-9);
      expect(polar).toBeGreaterThanOrEqual(Math.PI * 0.495);
    }
  });
});
