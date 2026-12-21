import { describe, expect, it } from 'vitest';
import { frameSubject } from './framing';

const base = { height: 1.8, width: 1.9, fovDeg: 35, direction: [0, 0, 1] as [number, number, number], margin: 1 };

function visibleExtents(aspect: number, distance: number) {
  const halfV = Math.tan((35 * Math.PI) / 360) * distance;
  return { halfH: halfV * aspect, halfV };
}

describe('frameSubject', () => {
  it('targets the vertical centre of the subject', () => {
    expect(frameSubject({ ...base, aspect: 1.6 }).target).toEqual([0, 0.9, 0]);
    expect(frameSubject({ ...base, baseY: 0.5, aspect: 1.6 }).target).toEqual([0, 1.4, 0]);
  });

  it('fits both height and width at landscape and portrait aspect ratios', () => {
    for (const aspect of [16 / 9, 1, 9 / 19.5]) {
      const { position } = frameSubject({ ...base, aspect });
      const distance = position[2];
      const { halfH, halfV } = visibleExtents(aspect, distance);
      expect(halfV).toBeGreaterThanOrEqual(base.height / 2 - 1e-3);
      expect(halfH).toBeGreaterThanOrEqual(base.width / 2 - 1e-3);
    }
  });

  it('moves further back on a portrait phone than on a desktop', () => {
    const desktop = frameSubject({ ...base, aspect: 16 / 9 }).position[2];
    const phone = frameSubject({ ...base, aspect: 9 / 19.5 }).position[2];
    expect(phone).toBeGreaterThan(desktop * 1.5);
  });

  it('places the camera along the requested direction', () => {
    const { position, target } = frameSubject({ ...base, aspect: 1, direction: [1, 0, 1] });
    expect(position[0] - target[0]).toBeCloseTo(position[2] - target[2], 2);
    expect(position[1]).toBeCloseTo(target[1], 5);
  });

  it('survives degenerate aspect ratios', () => {
    for (const aspect of [0, NaN, -1, Infinity]) {
      const { position } = frameSubject({ ...base, aspect });
      expect(position.every(Number.isFinite)).toBe(true);
    }
  });
});
