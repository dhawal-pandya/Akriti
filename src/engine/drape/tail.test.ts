import { Mesh, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { ASSET_MAP, MOUNT_JOINT } from '../../data/assets/catalogue';
import { CatmullRomCurve3, Vector3 } from 'three';
import { SOFT_DEFS, TAIL_POINTS, tailProfile, tailRest, type SoftContext } from './softParts';
import { TAIL_FUR_COUNT, TAIL_FUR_POINTS, growTailFur, tailFurLayout } from './tailFur';

/**
 * The vanara tail (Roadmap 2, Phase 13.5): from the base of the spine, not
 * the buttocks; an arc behind the back; narrowing, then a teardrop tuft that
 * closes to a point rather than a ball. Plain fur or jewelled.
 */

const ctx = (hair?: SoftContext['hair'], quality: SoftContext['quality'] = 'medium'): SoftContext => ({ bodyKey: 'ubc-male', hair, underCrown: false, quality, side: 'R' });
const meshes = (o: Object3D) => {
  const out: Mesh[] = [];
  o.traverse((x) => x instanceof Mesh && out.push(x));
  return out;
};

describe('the vanara tail', () => {
  it('hangs from the base of the spine: on the pelvis, above and behind its centre, not at the buttocks', () => {
    for (const id of ['vanara-tail', 'tail-ornament']) {
      const a = ASSET_MAP.get(id)!;
      expect(a.mounts, id).toEqual(['hips']);
      expect(MOUNT_JOINT.hips).toBe('pelvis');
      const [, y, z] = a.defaults.hips!.position;
      expect(y, id).toBeGreaterThan(0.05);
      expect(z, id).toBeLessThan(-0.03);
      expect(a.slot, id).toBe('tail');
    }
  });

  it('narrows from the root, then swells into a teardrop tuft that closes to a point', () => {
    expect(tailProfile(0)).toBe(1);
    // Narrowing all the way to the tuft.
    for (let u = 0; u < 0.84; u += 0.04) expect(tailProfile(u + 0.04)).toBeLessThanOrEqual(tailProfile(u) + 1e-9);
    const neck = tailProfile(0.84);
    expect(neck).toBeCloseTo(0.55, 2);
    const tuft = Math.max(...Array.from({ length: 40 }, (_, i) => tailProfile(0.84 + (0.16 * i) / 40)));
    // A tuft wider than the neck, but no ball: never as wide as the root.
    expect(tuft).toBeGreaterThan(neck + 0.1);
    expect(tuft).toBeLessThan(0.9);
    expect(tailProfile(1)).toBe(0);
  });

  it('rises in an arc behind the back; length scales it, curl turns the tip over', () => {
    const rest = tailRest(1, 0);
    expect(rest).toHaveLength(TAIL_POINTS);
    expect(rest[0]).toEqual([0, 0, 0]);
    for (const p of rest.slice(1)) expect(p[2]).toBeLessThan(0);
    // It dips first, then rises well above its root.
    expect(Math.min(...rest.map((p) => p[1]))).toBeLessThan(0);
    expect(rest.at(-1)![1]).toBeGreaterThan(0.6);
    const long = tailRest(1.5, 0);
    expect(long.at(-1)![1]).toBeCloseTo(rest.at(-1)![1] * 1.5, 6);
    const curled = tailRest(1, 1);
    expect(curled.at(-1)![1]).toBeLessThan(rest.at(-1)![1]);
  });

  it('caught mid-lash (Phase 13.9): swung to a side, a whip’s wave down it, never stretched', () => {
    const along = (pts: number[][]) => pts.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0]! - pts[i]![0]!, p[1]! - pts[i]![1]!, p[2]! - pts[i]![2]!), 0);
    const still = tailRest(1, 0.6);
    // Neither: the tail as it was.
    expect(tailRest(1, 0.6, 0, 0)).toEqual(still);
    // Swung to the figure's left (+X) or right, mirrored; the root stays where it is.
    const left = tailRest(1, 0.6, 1, 0);
    const right = tailRest(1, 0.6, -1, 0);
    expect(left[0]).toEqual([0, 0, 0]);
    expect(left.at(-1)![0]).toBeGreaterThan(0.25);
    expect(right.at(-1)![0]).toBeCloseTo(-left.at(-1)![0], 6);
    // Bent joint by joint, so neither swing nor lash stretches it.
    for (const [len, curl, sw, la] of [[1, 0.6, 1, 0], [1, 0.6, 0, 1], [1.3, 0.2, -0.6, 0.8]] as const)
      expect(along(tailRest(len, curl, sw, la))).toBeCloseTo(along(tailRest(len, curl)), 3);
    // Lashing, it snakes from side to side across the line behind the back…
    const lash = tailRest(1, 0.6, 0, 1);
    const sides = lash.map((p) => Math.sign(Math.round(p[0] * 100)));
    expect(sides.slice(2).some((s) => s > 0) && sides.slice(2).some((s) => s < 0)).toBe(true);
    // …swaying wider towards the tip, as a whip does.
    const sway = (from: number, to: number) => Math.max(...lash.slice(from, to).map((p) => Math.abs(p[0])));
    expect(sway(Math.round(TAIL_POINTS * 0.66), TAIL_POINTS)).toBeGreaterThan(1.5 * sway(0, Math.round(TAIL_POINTS * 0.33)));
  });

  it('swings as a chain pinned at its root; the jewelled tail adds gold bands, a cap and a ruby', () => {
    const plain = SOFT_DEFS['vanara-tail']!;
    const jewelled = SOFT_DEFS['tail-ornament']!;
    const plan = plain.plan(ctx({ length: 1.2, curl: 0.3, colour: '#d6a95a' }));
    expect(plan.chains).toHaveLength(1);
    expect(plan.chains[0]!.pins.map((p) => p.index)).toEqual([0, 1]);
    expect(plan.chains[0]!.rest.length).toBe(TAIL_POINTS * 3);
    const a = plain.render(ctx(), plain.plan(ctx()));
    const b = jewelled.render(ctx(), jewelled.plan(ctx()));
    const gold = (o: Object3D) => meshes(o).filter((m) => (m.material as { name?: string }).name?.includes('gold')).length;
    expect(gold(a.object)).toBe(0);
    expect(gold(b.object)).toBeGreaterThan(3);
    expect(meshes(b.object).length).toBeGreaterThan(meshes(a.object).length);
    a.dispose();
    b.dispose();
  });

  it('is furred all along (Phase 13.7), the fur rooted on it and lying towards the tip, a brush over the tuft; following it as it lashes', () => {
    const TUFT = 0.84;
    const RADIUS = 0.024;
    const layout = tailFurLayout(TUFT);
    expect(layout.count).toBe(TAIL_FUR_COUNT);
    // Spread from the root to the tip.
    expect(Math.min(...layout.u)).toBeLessThan(0.01);
    expect(Math.max(...layout.u)).toBeGreaterThan(0.97);
    for (const chain of [tailRest(1, 0.6), tailRest(1.2, 0.3, 0.7, 1)]) {
      const fur = growTailFur(layout, chain, RADIUS, tailProfile);
      expect(fur.length).toBe(layout.count * TAIL_FUR_POINTS * 3);
      expect(fur.every(Number.isFinite)).toBe(true);
      const curve = new CatmullRomCurve3(chain.map((p) => new Vector3(...p)), false, 'centripetal');
      const tip = curve.getPointAt(1);
      let rootsOff = 0;
      let towardsTip = 0;
      let pastTip = 0;
      for (let s = 0; s < layout.count; s++) {
        const o = s * TAIL_FUR_POINTS * 3;
        const root = new Vector3(fur[o]!, fur[o + 1]!, fur[o + 2]!);
        const end = new Vector3(fur[o + (TAIL_FUR_POINTS - 1) * 3]!, fur[o + (TAIL_FUR_POINTS - 1) * 3 + 1]!, fur[o + (TAIL_FUR_POINTS - 1) * 3 + 2]!);
        const u = layout.u[s]!;
        const at = curve.getPointAt(u);
        // Rooted on the tube: at most its radius there from the tail's line.
        if (root.distanceTo(at) > RADIUS * tailProfile(u) + 1e-4) rootsOff++;
        if (end.clone().sub(root).dot(curve.getTangentAt(u)) > 0) towardsTip++;
        if (u > TUFT && end.distanceTo(tip) < 0.03) pastTip++;
      }
      expect(rootsOff).toBe(0);
      expect(towardsTip / layout.count).toBeGreaterThan(0.95);
      // The tuft's fur brushes out round the tip.
      expect(pastTip).toBeGreaterThan(10);
    }
    // Longer over the tuft than along the body.
    const mean = (pick: (u: number) => boolean) => {
      const ls = [...layout.length].filter((_, i) => pick(layout.u[i]!));
      return ls.reduce((a, b) => a + b, 0) / ls.length;
    };
    expect(mean((u) => u > TUFT)).toBeGreaterThan(1.8 * mean((u) => u < TUFT));
    // Laid out the same each time.
    expect(tailFurLayout(TUFT).u).toEqual(layout.u);
  });

  it('the living tail draws its fur (half at low quality, none drawn solid); the jewelled one, an ornament, has none', () => {
    const plain = SOFT_DEFS['vanara-tail']!;
    const fur = (quality: SoftContext['quality']) => {
      const r = plain.render(ctx(undefined, quality), plain.plan(ctx(undefined, quality)));
      const m = meshes(r.object).find((x) => x.name === 'tail-fur');
      const n = m ? (m.geometry.getIndex()!.count / 6 / (TAIL_FUR_POINTS - 1)) : 0;
      // Moving the tail grows the fur again on it, in place.
      if (m) {
        const before = Float32Array.from(m.geometry.getAttribute('position').array as Float32Array);
        r.update([new Float32Array(tailRest(1, 0.6, 1, 1).flat())], null);
        expect(m.geometry.getAttribute('position').array).not.toEqual(before);
      }
      r.dispose();
      return n;
    };
    expect(fur('medium')).toBe(TAIL_FUR_COUNT);
    expect(fur('high')).toBe(TAIL_FUR_COUNT);
    expect(fur('low')).toBe(TAIL_FUR_COUNT / 2);
    expect(fur('solid')).toBe(0);
    const jewelled = SOFT_DEFS['tail-ornament']!;
    const b = jewelled.render(ctx(), jewelled.plan(ctx()));
    expect(meshes(b.object).some((x) => x.name === 'tail-fur')).toBe(false);
    b.dispose();
  });
});
