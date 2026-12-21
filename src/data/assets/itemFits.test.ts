// @vitest-environment node
/**
 * Mesh checks for the Phase 5 fits, on every bundled body in the pose lab:
 * held items sit inside the closed hand, the hold placements do what they say,
 * and hair built on the measured skull never cuts into the head.
 */
import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { loadLab } from '../../test/rigLab';
import { BODY_MODELS } from '../models/bodyModels';
import { MUDRA_MAP, mudraVariant } from '../mudras/mudras';
import { FINGERS, holdingHand, shapeOnSide } from '../presets/handShapes';
import { HAND_POINTS } from './catalogue';
import { hairDepth, hairline, skullFit, skullRadius } from './skullFits';

/** The shaft radius the Grip is solved for. */
const SHAFT = 0.014;

for (const { id: body } of BODY_MODELS) {
  describe(`item fits on ${body}`, () => {
    it('the Grip closes round a 14 mm shaft at the grip point: touching, not entering', async () => {
      const lab = await loadLab(body);
      lab.set(holdingHand('L', body), [0, 0, 0]);
      const rest = new Quaternion();
      lab.binding.restInRoot.get('hand.L')!.decompose(new Vector3(), rest, new Vector3());
      const toHand = lab.binding.bones.get('hand.L')!.getWorldQuaternion(new Quaternion()).multiply(rest.invert()).invert();
      const o = lab.pos('hand.L');
      const [gx, gy] = HAND_POINTS[body]!.grip;
      // The shaft runs along the hand frame's Z (across the fist).
      const gap = (joint: string) => Math.min(...lab.vertsOf(joint, 0.5).map((v) => {
        const l = v.clone().sub(o).applyQuaternion(toHand);
        return Math.hypot(l.x - gx, l.y - gy) - SHAFT;
      }));
      expect(gap('hand.L'), 'palm').toBeGreaterThan(-0.0015);
      expect(gap('hand.L'), 'palm').toBeLessThan(0.004);
      for (const f of FINGERS)
        for (const k of [1, 2, 3]) {
          const g = gap(`${f}${k}.L`);
          expect(g, `${f}${k}`).toBeGreaterThan(-0.0015);
          if (k > 1) expect(g, `${f}${k} touches`).toBeLessThan(0.004);
        }
      expect(gap('thumb3.L'), 'thumb tip').toBeGreaterThan(-0.0015);
    });

    it('the Grip arm placement holds a shaft upright; the Cupped one turns the palm up', async () => {
      const lab = await loadLab(body);
      const rest = new Quaternion();
      lab.binding.restInRoot.get('hand.L')!.decompose(new Vector3(), rest, new Vector3());
      const place = (id: string) => {
        const v = mudraVariant(MUDRA_MAP.get(id)!, body);
        const arm = Object.fromEntries(Object.entries(v.arm!).map(([b, r]) => [`${b}.L`, r]));
        lab.set({ ...shapeOnSide(v.shape, 'L'), ...arm }, [0, 0, 0]);
      };
      place('grip');
      const q = lab.binding.bones.get('hand.L')!.getWorldQuaternion(new Quaternion()).multiply(rest.clone().invert());
      expect(new Vector3(0, 0, 1).applyQuaternion(q).y, 'shaft upright').toBeGreaterThan(0.98);
      expect(lab.pos('hand.L').sub(lab.pos('forearm.L')).normalize().z, 'forearm forward').toBeGreaterThan(0.9);
      place('cupped');
      expect(lab.palm('L').normal.y, 'palm up').toBeGreaterThan(0.97);
    });

    it('hair on the measured skull stays outside the skin', async () => {
      const lab = await loadLab(body);
      lab.set({}, [0, 0, 0]);
      const fit = skullFit(body);
      const c = new Vector3(...fit.centre);
      const o = lab.pos('head');
      let worst = Infinity;
      for (const v of lab.vertsOf('head', 0.5)) {
        const d = v.clone().sub(o).sub(c);
        const r = d.length();
        const theta = (Math.acos(d.y / r) * 180) / Math.PI;
        const phi = (Math.atan2(d.x, d.z) * 180) / Math.PI;
        if (theta > hairline(phi) - 2) continue;
        // Ears are not part of the skull fit (the hairline stays above them).
        if (Math.abs(d.x + c.x) > 0.066 && Math.abs(d.y) < 0.05) continue;
        worst = Math.min(worst, skullRadius(fit, theta, phi) + hairDepth(theta, phi) - r);
      }
      // The hair's surface is never inside the skin (it is at least ~1 mm out).
      expect(worst).toBeGreaterThan(0.0005);
    });
  });
}
