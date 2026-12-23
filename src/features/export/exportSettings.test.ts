import { describe, expect, it } from 'vitest';
import { containedFov, containedOrtho } from '../../engine/rendering/capture';
import { imageDimensions, MAX_PIXELS } from './exportSettings';

const screen = { width: 1200, height: 800 };

describe('image export sizes', () => {
  it('multiples of the screen keep its proportions', () => {
    expect(imageDimensions({ size: 'x1', shape: 'screen' }, screen)).toEqual({ width: 1200, height: 800, reduced: false });
    expect(imageDimensions({ size: 'x2', shape: 'screen' }, screen)).toEqual({ width: 2400, height: 1600, reduced: false });
    expect(imageDimensions({ size: 'x2', shape: 'screen' }, { width: 400, height: 800 })).toEqual({ width: 800, height: 1600, reduced: false });
  });

  it('HD and 4K set the longest edge; the shape sets the proportions', () => {
    expect(imageDimensions({ size: '1080', shape: 'landscape' }, screen)).toEqual({ width: 1920, height: 1080, reduced: false });
    expect(imageDimensions({ size: '4k', shape: 'landscape' }, screen)).toEqual({ width: 3840, height: 2160, reduced: false });
    expect(imageDimensions({ size: '1080', shape: 'square' }, screen)).toEqual({ width: 1920, height: 1920, reduced: false });
    expect(imageDimensions({ size: '1080', shape: 'portrait' }, screen)).toEqual({ width: 1536, height: 1920, reduced: false });
  });

  it('never more than the device can draw', () => {
    const big = imageDimensions({ size: 'x4', shape: 'screen' }, { width: 2560, height: 1440 }, 8192);
    expect(big.reduced).toBe(true);
    expect(Math.max(big.width, big.height)).toBeLessThanOrEqual(8192);
    expect(big.width * big.height).toBeLessThanOrEqual(MAX_PIXELS);
    const phone = imageDimensions({ size: '4k', shape: 'square' }, screen, 4096);
    expect(phone).toEqual({ width: 3840, height: 3840, reduced: false });
    expect(imageDimensions({ size: '4k', shape: 'square' }, screen, 2048)).toEqual({ width: 2048, height: 2048, reduced: true });
  });
});

describe('a different shape keeps everything that is on screen', () => {
  const half = (fov: number) => Math.tan((fov * Math.PI) / 360);
  it('perspective: narrower widens the view so the screen width still fits; wider keeps the height', () => {
    const screenAspect = 1.5;
    expect(containedFov(40, screenAspect, 2)).toBe(40);
    const fov = containedFov(40, screenAspect, 1);
    // The new picture's half-width covers the screen's half-width.
    expect(half(fov) * 1).toBeCloseTo(half(40) * screenAspect, 10);
  });
  it('orthographic: the same', () => {
    expect(containedOrtho(3, 2, 2)).toEqual({ halfW: 4, halfH: 2 });
    expect(containedOrtho(3, 2, 1)).toEqual({ halfW: 3, halfH: 3 });
  });
});
