import { Box3, MeshStandardMaterial, type Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { BASE_SOFTNESS, BODY_TYPE_MAP, bodySoftness, bodyTypeValues } from '../../data/bodies/bodyTypes';
import { buildShapedLab, type Lab } from '../../test/rigLab';
import type { ShapeValues } from '../../types/bodyShape';
import { SkinMaterials } from '../materials/figureMaterials';
import { withBodyDetail } from '../materials/bodyColourShading';
import { DEFINE_ATTRIBUTE, morphInfluences, softInfluence } from './bodyShape';

/**
 * A softer default woman (Roadmap 2, Phase 13.7, row 0): Muscle definition
 * smooths the sculpt's relief over the torso, arms and legs and fades the
 * muscle lines drawn in the skin's normal map there; the feminine body starts
 * soft, the defined builds bring the sculpt back.
 */

describe('Muscle definition', () => {
  it('starts each body at its own softness and runs from fully soft to the stock sculpt', () => {
    expect(bodySoftness('ubc-female')).toBe(BASE_SOFTNESS.feminine);
    expect(bodySoftness('ubc-male')).toBe(0);
    expect(BASE_SOFTNESS.feminine).toBeGreaterThan(0.5);
    for (const base of [0, 0.75]) {
      expect(softInfluence(0, base)).toBe(base);
      expect(softInfluence(1, base)).toBe(0);
      expect(softInfluence(-1, base)).toBe(1);
      expect(softInfluence(0.5, base)).toBeLessThanOrEqual(base);
    }
    expect(morphInfluences({}, 0.75).soft).toBe(0.75);
    expect(morphInfluences({ definition: 1 }, 0.75).soft).toBe(0);
  });

  it('gives the defined builds back the sculpt on the feminine body; the soft ones stay soft', () => {
    for (const id of ['superhero', 'muscular', 'mighty']) expect(bodyTypeValues(BODY_TYPE_MAP.get(id)!, 'feminine').definition, id).toBe(1);
    expect(bodyTypeValues(BODY_TYPE_MAP.get('athletic')!, 'feminine').definition).toBeGreaterThan(0.5);
    for (const id of ['average', 'lean', 'heavy', 'youthful', 'elder']) expect(bodyTypeValues(BODY_TYPE_MAP.get(id)!, 'feminine').definition, id).toBeUndefined();
  });
});

describe('the soft morph on the real bodies', () => {
  const labs = new Map<string, { reshape: (v: ShapeValues) => Lab; head: number[]; hand: number[]; foot: number[]; torso: number[] }>();
  beforeAll(async () => {
    for (const id of ['ubc-female', 'ubc-male']) {
      const { reshape } = await buildShapedLab(id);
      const lab = reshape({});
      labs.set(id, { reshape, head: lab.vertexIndices('head', 0.9), hand: lab.vertexIndices('hand.L', 0.9), foot: lab.vertexIndices('foot.L', 0.9), torso: lab.vertexIndices('spine2', 0.6) });
    }
  }, 120_000);

  const moved = (a: Vector3[], b: Vector3[]) => Math.max(...a.map((p, i) => p.distanceTo(b[i]!)));

  it.each(['ubc-female', 'ubc-male'])('on %s smooths the torso and leaves the face, hands and feet', (id) => {
    const { reshape, head, hand, foot, torso } = labs.get(id)!;
    const sharp = reshape({ definition: 1 });
    const v = { head: sharp.vertices(head), hand: sharp.vertices(hand), foot: sharp.vertices(foot), torso: sharp.vertices(torso) };
    const soft = reshape({ definition: -1 });
    // The head, hands and feet move by a millimetre or so at most (the mask fades in, and the figure is
    // re-grounded); the torso many times that.
    const torsoMoved = moved(v.torso, soft.vertices(torso));
    for (const [part, before, idx] of [['head', v.head, head], ['hand', v.hand, hand], ['foot', v.foot, foot]] as const) {
      const m = moved(before, soft.vertices(idx));
      expect(m, part).toBeLessThan(0.0015);
      expect(m, part).toBeLessThan(torsoMoved / 4);
    }
    // The volume is kept: the chest's girth changes by under 3% (the man's pectorals smoothed at full softness).
    const box = (p: Vector3[]) => new Box3().setFromPoints(p);
    const a = box(v.torso);
    const b = box(soft.vertices(torso));
    expect(Math.abs(b.max.x - b.min.x - (a.max.x - a.min.x)) / (a.max.x - a.min.x)).toBeLessThan(0.03);
    expect(Math.abs(b.max.z - b.min.z - (a.max.z - a.min.z)) / (a.max.z - a.min.z)).toBeLessThan(0.03);
  });

  it('marks where definition can soften on the body mesh', async () => {
    const { rig } = await buildShapedLab('ubc-female');
    const body = rig.meshes.find((m) => m.geometry.userData.akritiShapeMorphs)!;
    const define = body.geometry.getAttribute(DEFINE_ATTRIBUTE);
    expect(define).toBeDefined();
    const { head, torso } = labs.get('ubc-female')!;
    expect(Math.max(...head.map((i) => define.getX(i)))).toBeLessThan(0.3);
    expect(Math.min(...torso.map((i) => define.getX(i)))).toBeGreaterThan(0.7);
  });
});

describe('the skin’s drawn muscle lines', () => {
  it('fade over the body by the figure’s strength, the face keeping its own', () => {
    const m = withBodyDetail(new MeshStandardMaterial(), { value: 0.4 });
    const shader = {
      uniforms: {} as Record<string, unknown>,
      vertexShader: '#include <begin_vertex>',
      fragmentShader: 'void main() {\n#include <normal_fragment_maps>\n}',
    };
    m.onBeforeCompile(shader as never, null as never);
    expect(shader.uniforms.akritiDefinition).toEqual({ value: 0.4 });
    expect(shader.vertexShader).toContain(`vAkritiDefine = ${DEFINE_ATTRIBUTE}`);
    expect(shader.fragmentShader).not.toContain('#include <normal_fragment_maps>');
    expect(shader.fragmentShader).toContain('mapN.xy *= normalScale * mix( 1.0, akritiDefinition');
    expect(m.customProgramCacheKey()).toContain('akriti-body-detail');
  });

  it('give a soft figure skin materials of its own; a sculpted one keeps the shared ones', () => {
    const original = new MeshStandardMaterial({ name: 'body-skin' });
    const skins = new SkinMaterials();
    skins.setSoftness(0);
    expect(skins.materialFor('textured', original, undefined)).toBeNull();
    skins.setSoftness(0.75);
    const own = skins.materialFor('textured', original, undefined);
    expect(own).not.toBeNull();
    expect(own).not.toBe(original);
    expect(skins.materialFor('clay', original, undefined)).not.toBeNull();
  });
});
