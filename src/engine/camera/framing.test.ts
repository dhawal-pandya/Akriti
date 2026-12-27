import { describe, expect, it } from 'vitest';
import { Box3, Vector3 } from 'three';
import { boundsAlong, frameSubject, sheetFov } from './framing';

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

describe('post-roadmap review: framing what is shown (#4), above the buttons, and under a sheet (#1)', () => {
  it('frames the box of what is drawn: a trishul held high raises the top, a relaxed figure is narrower than a T-pose', () => {
    const relaxed = new Box3(new Vector3(-0.3, 0, -0.15), new Vector3(0.3, 1.8, 0.15));
    const raised = new Box3(new Vector3(-0.3, 0, -0.15), new Vector3(0.5, 2.6, 0.15));
    const front: [number, number, number] = [0, 0, 1];
    expect(boundsAlong(relaxed, front)).toMatchObject({ baseY: 0, height: 1.8, width: 0.6 });
    expect(boundsAlong(raised, front).height).toBeCloseTo(2.6, 6);
    // Seen from the side, the width is the box's depth.
    expect(boundsAlong(relaxed, [1, 0, 0]).width).toBeCloseTo(0.3, 6);
    // On a portrait phone a relaxed figure is framed much closer than the old T-pose guess (1.05 × height wide).
    const near = frameSubject({ height: 1.8, width: 0.6, aspect: 0.5, fovDeg: 35, direction: front });
    const tpose = frameSubject({ height: 1.8, width: 1.89, aspect: 0.5, fovDeg: 35, direction: front });
    expect(near.position[2]).toBeLessThan(tpose.position[2] * 0.6);
  });

  it('fits the subject above the buttons at the bottom: from further back, looking lower', () => {
    const base = { height: 1.8, width: 0.6, aspect: 1.6, fovDeg: 35, direction: [0, 0, 1] as [number, number, number] };
    const plain = frameSubject(base);
    const above = frameSubject({ ...base, reserveBottom: 0.1 });
    expect(above.position[2]).toBeCloseTo(plain.position[2] / 0.9, 2);
    expect(above.target[1]).toBeLessThan(plain.target[1]);
    // The subject's feet land just above the band: 10% of the height up from the bottom edge, plus the margin.
    const t = Math.tan((35 * Math.PI) / 360);
    const d = above.position[2] - above.target[2];
    const feet = (0 - above.target[1]) / (t * d); // -1 bottom edge … 1 top edge
    expect(feet).toBeGreaterThan(-1 + 2 * 0.1);
    // Straight down, there is no screen-up along Y to shift: unchanged target.
    const top = frameSubject({ ...base, direction: [0, 1, 0], reserveBottom: 0.1 });
    expect(top.target).toEqual([0, 0.9, 0]);
  });

  it('a sheet taking height narrows the view in step, so the scale on screen stays', () => {
    expect(sheetFov(35, 800, 800)).toBe(35);
    expect(sheetFov(35, 900, 800)).toBe(35);
    const half = sheetFov(35, 400, 800);
    expect(Math.tan((half * Math.PI) / 360)).toBeCloseTo(Math.tan((35 * Math.PI) / 360) / 2, 9);
  });
});
