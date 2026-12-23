import { describe, expect, it } from 'vitest';
import { CylinderGeometry, Mesh, MeshBasicMaterial, TorusGeometry } from 'three';
import { minGap, surfaceSamples } from './itemGap';

const material = new MeshBasicMaterial();

describe('item gaps (audits)', () => {
  it('finds a long shaft passing through a ring, though the shaft has vertices only at its ends', () => {
    const ring = new Mesh(new TorusGeometry(0.1, 0.01, 8, 32), material);
    const shaft = new Mesh(new CylinderGeometry(0.01, 0.01, 2, 8), material);
    shaft.rotation.x = Math.PI / 2; // through the ring's hole, along its axis
    shaft.position.set(0.1, 0, 0); // ... but through the rim itself
    expect(minGap(surfaceSamples(ring), surfaceSamples(shaft))).toBeLessThan(0.006);
  });

  it('measures the clearance between apart objects', () => {
    const ring = new Mesh(new TorusGeometry(0.1, 0.01, 8, 32), material);
    const shaft = new Mesh(new CylinderGeometry(0.01, 0.01, 2, 8), material);
    shaft.position.set(0.4, 0, 0); // upright, beside the ring
    const gap = minGap(surfaceSamples(ring), surfaceSamples(shaft));
    expect(gap).toBeGreaterThan(0.27);
    expect(gap).toBeLessThan(0.29); // 0.4 - 0.11 - 0.01
  });

  it('measures far-apart objects whose bounds hide where they are (a long diagonal shaft)', () => {
    const ring = new Mesh(new TorusGeometry(0.1, 0.01, 8, 32), material);
    const shaft = new Mesh(new CylinderGeometry(0.01, 0.01, 4, 8), material);
    shaft.rotation.z = Math.PI / 4;
    shaft.position.set(2, 0, 0); // its box nearly reaches the ring; the shaft itself is far
    const gap = minGap(surfaceSamples(ring), surfaceSamples(shaft));
    expect(gap).toBeGreaterThan(1.2);
    expect(gap).toBeLessThan(Infinity);
  });

  it('ignores hidden parts', () => {
    const ring = new Mesh(new TorusGeometry(0.1, 0.01, 8, 32), material);
    ring.visible = false;
    expect(surfaceSamples(ring).length).toBe(0);
  });
});
