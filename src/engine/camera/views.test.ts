import { describe, expect, it } from 'vitest';
import { CAMERA_VIEWS, viewDirection } from './views';

const len = (v: number[]) => Math.hypot(...v);

describe('camera views', () => {
  it('provides the views required by the spec', () => {
    expect(CAMERA_VIEWS.map((v) => v.id)).toEqual(['front', 'back', 'left', 'right', 'top', 'bottom', 'front-left', 'front-right']);
  });

  it('returns unit directions', () => {
    for (const v of CAMERA_VIEWS) expect(len(viewDirection(v.id))).toBeCloseTo(1, 6);
  });

  it('"left" looks at the figure\'s left side (+X) and "front" at its face (+Z)', () => {
    expect(viewDirection('left')[0]).toBeCloseTo(1, 6);
    expect(viewDirection('front')[2]).toBeCloseTo(1, 6);
  });

  it('nudges vertical views off the pole so orbit controls keep an up direction', () => {
    const top = viewDirection('top');
    expect(top[1]).toBeGreaterThan(0.999);
    expect(Math.abs(top[2])).toBeGreaterThan(0);
  });

  it('follows the figure\'s rotation so "front" always faces the figure', () => {
    const d = viewDirection('front', [0, 90, 0]);
    expect(d[0]).toBeCloseTo(1, 6);
    expect(d[2]).toBeCloseTo(0, 6);
  });
});
