// @vitest-environment node
/** Weaves (Roadmap 2, Phase 13.8): the data, a garment's look in a weave, and the material taking it. */
import { describe, expect, it } from 'vitest';
import { Color } from 'three';
import { WEAVES, WEAVE_MAP, wovenLook } from './weaves';
import { GARMENT_MAP, type PleatsSpec } from './garments';
import { MOTIF_KINDS, restyle, textileMaterial } from '../../engine/garments/textiles';
import { pleatSheet } from '../../engine/garments/figureGarments';

const HEX = /^#[0-9a-f]{6}$/i;
const NIVI = GARMENT_MAP.get('saree-nivi')!;
const NO_COLOURS = null;

describe('the weaves', () => {
  it('are the great saree weaves, each with a name, a note and its own ids', () => {
    expect(WEAVES.map((w) => w.id)).toEqual(['kanjeevaram', 'banarasi', 'paithani', 'patola', 'bandhani', 'kasavu', 'bengal-tant']);
    expect(WEAVE_MAP.size).toBe(WEAVES.length);
    for (const w of WEAVES) {
      expect(w.name.length).toBeGreaterThan(2);
      expect(w.note.length).toBeGreaterThan(40);
    }
  });

  it('are whole looks: colours #rrggbb, borders and figures in range', () => {
    for (const { id, look, borderScale } of WEAVES) {
      expect(borderScale, id).toBeGreaterThan(0.4);
      expect(borderScale, id).toBeLessThan(2);
      for (const c of [look.base, look.border, look.line, look.borderGround, look.motif?.colour]) if (c) expect(c, id).toMatch(HEX);
      expect(look.silk, id).toBeGreaterThanOrEqual(0);
      expect(look.silk, id).toBeLessThanOrEqual(1);
      if (look.motif) {
        expect(MOTIF_KINDS, id).toContain(look.motif.kind);
        expect(look.motif.size, id).toBeLessThan(look.motif.spacing);
      }
      if (look.pallu) {
        expect(look.pallu.depth, id).toBeGreaterThan(0.2);
        expect(look.pallu.depth, id).toBeLessThan(0.8);
        if (look.pallu.ground && look.pallu.ground !== 'base') expect(look.pallu.ground, id).toMatch(HEX);
      }
    }
  });

  it('cotton is matte and silk has its sheen; zari only in the silks', () => {
    const silk = (id: string) => WEAVE_MAP.get(id)!.look.silk;
    for (const id of ['kanjeevaram', 'banarasi', 'paithani']) expect(silk(id)).toBeGreaterThan(0.8);
    for (const id of ['kasavu', 'bengal-tant']) expect(silk(id)).toBeLessThan(0.2);
    for (const id of ['patola', 'bandhani', 'bengal-tant']) expect(WEAVE_MAP.get(id)!.look.zari).toBe(false);
  });
});

describe('a garment in a weave', () => {
  it('without a weave, or with one not in the catalogue, keeps its own look', () => {
    expect(wovenLook(NIVI.look, null, NO_COLOURS)).toEqual(NIVI.look);
    expect(wovenLook(NIVI.look, 'a-weave-from-a-later-version', NO_COLOURS)).toEqual(NIVI.look);
  });

  it('takes the weave’s pattern in place of its own: no butis left, the weave’s figure, border and end', () => {
    const look = wovenLook(NIVI.look, 'kanjeevaram', NO_COLOURS);
    const k = WEAVE_MAP.get('kanjeevaram')!.look;
    expect(look.buti).toBeUndefined();
    expect(look.motif).toEqual(k.motif);
    expect(look.borderStyle).toBe('temple');
    expect(look.borderGround).toBe(k.borderGround);
    expect(look.base).toBe(k.base);
    // The garment's borders, broader as a Kanjeevaram's are.
    expect(look.hemBorder).toBeCloseTo(NIVI.look.hemBorder * 1.5, 6);
    expect(look.topBorder).toBeCloseTo(NIVI.look.topBorder * 1.5, 6);
    expect(look.pallu).toEqual({ depth: k.pallu!.depth });
    // Kasavu has no figure over its body.
    expect(wovenLook(NIVI.look, 'kasavu', NO_COLOURS).motif).toBeUndefined();
  });

  it('a wearer’s colours go over the weave’s; an end woven on the cloth’s own colour follows it', () => {
    const look = wovenLook(NIVI.look, 'banarasi', { base: '#123456', border: '#abcdef', motif: '#fedcba' });
    expect(look.base).toBe('#123456');
    expect(look.border).toBe('#abcdef');
    expect(look.motif!.colour).toBe('#fedcba');
    expect(look.motif!.kind).toBe('jaal');
    expect(look.pallu!.ground).toBe('#123456');
    expect(wovenLook(NIVI.look, 'banarasi', NO_COLOURS).pallu!.ground).toBe(WEAVE_MAP.get('banarasi')!.look.base);
  });

  it('a material changes weave in place: the body’s figure, the border’s, the end and the silk', () => {
    const m = textileMaterial(NIVI.look);
    const u = m.userData.textile as Record<string, { value: unknown }>;
    const shader = { motif: u.uMotif!, border: u.uBorderStyle!, end: u.uPallu!, ground: u.uBorderGround! };
    expect(shader.motif.value).toEqual([MOTIF_KINDS.indexOf('flower') + 1, NIVI.look.buti!.spacing, NIVI.look.buti!.size]);
    expect(shader.end.value).toBe(0);
    const roughSilk = m.roughness;

    restyle(m, wovenLook(NIVI.look, 'kanjeevaram', NO_COLOURS));
    // The same uniforms, now the weave's (the compiled shader holds these very objects).
    expect(u.uMotif).toBe(shader.motif);
    expect(shader.border.value).toEqual([1, 1, 1]);
    expect(shader.end.value).toBe(0.45);
    expect((shader.ground.value as Color).getHexString()).toBe('1f5c3a');

    restyle(m, wovenLook(NIVI.look, 'bengal-tant', NO_COLOURS));
    expect(shader.motif.value).toEqual([MOTIF_KINDS.indexOf('flower') + 1, 0.1, 0.01]);
    expect(shader.border.value).toEqual([2, 0, 0]);
    expect(m.roughness).toBeGreaterThan(roughSilk);
    expect(m.color.getHexString()).toBe('f4efe4');
  });
});

describe('the cloth’s woven end', () => {
  it('the saree’s pallu carries it, in its fall', () => {
    const pallu = GARMENT_MAP.get('saree-pallu')!;
    expect(pallu.hanging.filter((h) => h.end)).toHaveLength(1);
    expect(NIVI.hanging.some((h) => h.end)).toBe(false);
  });

  it('pleated across its width, both its long edges carry the border; a dhoti’s fan only its outer fold', () => {
    const fall = GARMENT_MAP.get('saree-pallu')!.hanging[0] as PleatsSpec;
    const edge = (spec: PleatsSpec) => {
      const { spec: s, place } = pleatSheet(spec, [0, 0, 0], 0.8);
      return Array.from({ length: s.cols }, (_, c) => place[c * 2 + 1]!);
    };
    const end = edge(fall);
    expect(end[0]).toBe(0);
    expect(end[end.length - 1]).toBe(0);
    expect(Math.max(...end)).toBeCloseTo(end[(end.length - 1) / 2]!, 6);
    const fan = edge({ ...fall, end: undefined });
    expect(fan[0]).toBe(0);
    expect(fan[fan.length - 1]).toBe(Math.max(...fan));
  });
});
