// @vitest-environment node
/**
 * Stored fits (Phase 5, generated with the Phase 5.3 engine fitter): fits every
 * bundled body in the pose lab with `fitBody` — the same code the browser runs
 * in a Web Worker for bodies without stored fits — and checks the stored data
 * still matches: garland paths and hair falls within 3 mm, skulls within 1 mm.
 * To regenerate after changing a body or a fitter:
 *
 *   AKRITI_WRITE_FITS=1 npx vitest run src/data/assets/fits.generate.test.ts
 */
import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fitBody } from '../../engine/fitting/fitBody';
import { extractFitInput } from '../../engine/fitting/fitInput';
import { buildShapedLab } from '../../test/rigLab';
import { holdingHand } from '../presets/handShapes';
import { BODY_MODELS } from '../models/bodyModels';
import { GARLAND_FITS } from './garlandFits.data';
import { HAIR_FALLS } from './hairFalls.data';
import { SKULL_FITS } from './skullFits.data';
import type { SkullFit } from './skullFits';
import { EAR_FITS, RING_FITS } from './ringFits.data';
import { FACE_FITS } from './faceFits.data';
import type { FaceFit } from './faceFits';
import { TORSO_FITS } from './torsoFits.data';
import type { TorsoFit } from './torsoFits';
import type { EarFit, RingFit } from './ringFits';

const WRITE = process.env.AKRITI_WRITE_FITS === '1';
const worst = (a: readonly number[], b: readonly number[]) => Math.max(...a.map((v, i) => Math.abs(v - b[i]!)));

describe('stored fits', () => {
  it('match a fresh fit on every body', async () => {
    const garlands: Record<string, Record<string, number[]>> = {};
    const skulls: Record<string, SkullFit> = {};
    const falls: Record<string, number[][]> = {};
    const rings: Record<string, Record<string, RingFit>> = {};
    const ears: Record<string, EarFit> = {};
    const faces: Record<string, FaceFit> = {};
    const torsos: Record<string, TorsoFit> = {};
    for (const { id: body } of BODY_MODELS) {
      // The body as the app shows it by default: the shape engine on, no slider moved (the feminine body
      // starts soft, Phase 13.7).
      const lab = (await buildShapedLab(body)).reshape({});
      // Drape hair on the stored skull when checking (so a 0.1 mm skull difference cannot cascade).
      const fits = fitBody(extractFitInput(lab, holdingHand('L', body)), WRITE ? {} : { skull: SKULL_FITS[body] });
      garlands[body] = fits.garlands;
      skulls[body] = fits.skull;
      falls[body] = fits.hairFall;
      rings[body] = fits.rings;
      ears[body] = fits.ears;
      faces[body] = fits.face;
      torsos[body] = fits.torso;
      if (WRITE) continue;
      const torso = TORSO_FITS[body];
      expect(torso, `${body} torso stored`).toBeDefined();
      expect.soft(Math.max(worst(fits.torso.radii, torso!.radii), Math.abs(fits.torso.axisZ - torso!.axisZ), Math.abs(fits.torso.bottom - torso!.bottom)), `${body} torso`).toBeLessThan(0.001);
      const face = FACE_FITS[body];
      expect(face, `${body} face stored`).toBeDefined();
      expect.soft(Math.max(worst(fits.face.radii, face!.radii), worst(fits.face.centre, face!.centre)), `${body} face`).toBeLessThan(0.001);
      expect.soft(fits.face.profile, `${body} face profile`).toEqual(face!.profile);
      expect.soft(fits.face.eye, `${body} eye opening`).toEqual(face!.eye);
      for (const [station, ring] of Object.entries(fits.rings)) {
        const stored = RING_FITS[body]?.[station];
        expect(stored, `${body} ring ${station} stored`).toBeDefined();
        expect.soft(Math.max(worst(ring.radii, stored!.radii), worst(ring.centre, stored!.centre)), `${body} ring ${station}`).toBeLessThan(0.001);
      }
      expect(EAR_FITS[body], `${body} ears stored`).toBeDefined();
      expect.soft(Math.max(worst(fits.ears.L, EAR_FITS[body]!.L), worst(fits.ears.R, EAR_FITS[body]!.R)), `${body} ears`).toBeLessThan(0.001);
      for (const [kind, path] of Object.entries(fits.garlands)) {
        const stored = GARLAND_FITS[body]?.[kind];
        expect(stored, `${body} ${kind} stored`).toBeDefined();
        expect.soft(worst(path, stored!), `${body} ${kind}: regenerate with AKRITI_WRITE_FITS=1`).toBeLessThan(0.003);
      }
      const skull = SKULL_FITS[body];
      expect(skull, `${body} skull stored`).toBeDefined();
      expect.soft(Math.max(worst(fits.skull.radii, skull!.radii), worst(fits.skull.centre, skull!.centre)), `${body} skull`).toBeLessThan(0.001);
      const n = fits.skull.neck;
      const sn = skull!.neck;
      expect.soft(Math.max(worst([...n.centre, n.front, n.back, ...n.rings, ...n.hide], [...sn.centre, sn.front, sn.back, ...sn.rings, ...sn.hide])), `${body} neck`).toBeLessThan(0.001);
      const fall = HAIR_FALLS[body];
      expect(fall, `${body} hair fall stored`).toBeDefined();
      expect.soft(Math.max(...fits.hairFall.map((s, i) => worst(s, fall![i]!))), `${body} hair fall`).toBeLessThan(0.003);
    }
    if (!WRITE) return;
    const header = (what: string) => `// Generated by fits.generate.test.ts (AKRITI_WRITE_FITS=1). Do not edit by hand.\n// ${what}\n\n`;
    writeFileSync(
      new URL('./garlandFits.data.ts', import.meta.url),
      `${header("Garland paths draped on each body's rest mesh: flat [x, y, z, …] in metres, spine3 frame.")}export const GARLAND_FITS: Record<string, Record<string, number[]>> = {\n${Object.entries(garlands)
        .map(([b, kinds]) => `  '${b}': {\n${Object.entries(kinds).map(([k, v]) => `    ${k}: [${v.join(', ')}],`).join('\n')}\n  },`)
        .join('\n')}\n};\n`,
    );
    writeFileSync(
      new URL('./skullFits.data.ts', import.meta.url),
      `${header('Skin distance from a centre in the head, per direction (see skullFits.ts). Metres, head frame.')}import type { SkullFit } from './skullFits';\n\nexport const SKULL_FITS: Record<string, SkullFit> = {\n${Object.entries(skulls)
        .map(([b, f]) => `  '${b}': {\n    centre: [${f.centre.join(', ')}],\n    neck: { centre: [${f.neck.centre.join(', ')}], front: ${f.neck.front}, back: ${f.neck.back}, rings: [${f.neck.rings.join(', ')}], hide: [${f.neck.hide.join(', ')}] },\n    radii: [${f.radii.join(', ')}],\n  },`)
        .join('\n')}\n};\n`,
    );
    writeFileSync(
      new URL('./ringFits.data.ts', import.meta.url),
      `${header("Rings round the limbs, waist and neck, and the ear lobes (see ringFits.ts). Metres, each joint's frame.")}import type { EarFit, RingFit } from './ringFits';\n\nexport const RING_FITS: Record<string, Record<string, RingFit>> = {\n${Object.entries(rings)
        .map(([b, rs]) => `  '${b}': {\n${Object.entries(rs).map(([k, r]) => `    ${k}: { centre: [${r.centre.join(', ')}], axis: [${r.axis.join(', ')}], ref: [${r.ref.join(', ')}], radii: [${r.radii.join(', ')}] },`).join('\n')}\n  },`)
        .join('\n')}\n};\n\nexport const EAR_FITS: Record<string, EarFit> = {\n${Object.entries(ears)
        .map(([b, e]) => `  '${b}': { L: [${e.L.join(', ')}], R: [${e.R.join(', ')}] },`)
        .join('\n')}\n};\n`,
    );
    writeFileSync(
      new URL('./faceFits.data.ts', import.meta.url),
      `${header('The lower face: skin distance from a centre at the mouth, per direction, and the profile (see faceFits.ts). Metres, head frame.')}import type { FaceFit } from './faceFits';\n\nexport const FACE_FITS: Record<string, FaceFit> = {\n${Object.entries(faces)
        .map(([b, f]) => `  '${b}': {\n    centre: [${f.centre.join(', ')}],\n    profile: ${JSON.stringify(f.profile).replace(/"(\w+)":/g, '$1: ').replace(/,/g, ', ')},\n    corner: [${f.corner.join(', ')}],\n    eye: { at: [${f.eye.at.join(', ')}], half: [${f.eye.half.join(', ')}], centre: [${f.eye.centre.join(', ')}], radius: ${f.eye.radius} },\n    radii: [${f.radii.join(', ')}],\n  },`)
        .join('\n')}\n};\n`,
    );
    writeFileSync(
      new URL('./torsoFits.data.ts', import.meta.url),
      `${header('The torso: skin distance from a vertical axis through the chest, by height and azimuth (see torsoFits.ts). Metres, spine3 frame.')}import type { TorsoFit } from './torsoFits';\n\nexport const TORSO_FITS: Record<string, TorsoFit> = {\n${Object.entries(torsos)
        .map(([b, f]) => `  '${b}': {\n    axisZ: ${f.axisZ},\n    bottom: ${f.bottom},\n    rowStep: ${f.rowStep},\n    rows: ${f.rows},\n    radii: [${f.radii.join(', ')}],\n  },`)
        .join('\n')}\n};\n`,
    );
    writeFileSync(
      new URL('./hairFalls.data.ts', import.meta.url),
      `${header('Long-hair strands draped on each body (see hairFalls.ts): flat [x, y, z, …] per strand, metres, head frame.')}export const HAIR_FALLS: Record<string, number[][]> = {\n${Object.entries(falls)
        .map(([b, ss]) => `  '${b}': [\n${ss.map((s) => `    [${s.join(', ')}],`).join('\n')}\n  ],`)
        .join('\n')}\n};\n`,
    );
  }, 300_000);
});
