// @vitest-environment node
/**
 * Garland fit on the real meshes (Phase 5): every stored garland path, as
 * rendered (a smooth closed curve), keeps what is drawn along it (beads,
 * cord, flowers) outside the skin of its body, and hangs to its intended depth.
 */
import { CatmullRomCurve3, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { drapeSurface } from '../../engine/fitting/fitInput';
import { buildSkinField, skinGap } from '../../engine/fitting/skinField';
import { loadLab } from '../../test/rigLab';
import { BODY_MODELS } from '../models/bodyModels';
import { GARLAND_KINDS, GARLAND_SPEC, garlandPath } from './garlandFits';

describe.each(BODY_MODELS.map((m) => m.id))('garlands on %s', (body) => {
  it.each(GARLAND_KINDS)('%s rests on the body without cutting into it', async (kind) => {
    const lab = await loadLab(body);
    const skin = buildSkinField(drapeSurface(lab));
    const { rendered, bottomY } = GARLAND_SPEC[kind];
    const path = garlandPath(body, kind);
    expect(path.length).toBeGreaterThan(24);
    const curve = new CatmullRomCurve3(path.map((p) => new Vector3(...p)), true, 'centripetal');
    let lowest = Infinity;
    for (let i = 0; i < 200; i++) {
      const q = curve.getPointAt(i / 200);
      expect.soft(skinGap(skin, q), `${kind} at (${q.x.toFixed(3)}, ${q.y.toFixed(3)}, ${q.z.toFixed(3)})`).toBeGreaterThan(rendered * 0.8);
      if (q.z > 0) lowest = Math.min(lowest, q.y);
    }
    expect(Math.abs(lowest - bottomY)).toBeLessThan(0.02);
  });
});
