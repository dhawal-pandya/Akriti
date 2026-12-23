import { Color, DoubleSide, MeshPhysicalMaterial } from 'three';

/**
 * Textiles drawn in code (Roadmap 2, Phase 10): the cloth's colour and
 * sheen, and a woven zari border along its edges, painted in the shader from
 * each vertex's distance to the hem and to the top edge. No image files.
 */

export interface TextileLook {
  /** The cloth. */
  base: string;
  /** The border's gold (zari) and the thin line inside it. */
  border: string;
  line: string;
  /** Border width at the hem, and at the top edge (m; 0: none). */
  hemBorder: number;
  topBorder: number;
  /** Silk shines (sheen) where cotton stays matte: 0 … 1. */
  silk: number;
}

/** Where a vertex sits on its garment: distance up from the hem, and down from the top edge (m). */
export const GARMENT_ATTRIBUTE = 'garmentPlace';

export function textileMaterial(look: TextileLook, name = 'akriti-textile'): MeshPhysicalMaterial {
  const base = new Color(look.base);
  const m = new MeshPhysicalMaterial({
    name,
    color: base,
    roughness: 0.82 - look.silk * 0.3,
    metalness: 0,
    sheen: 0.4 + look.silk * 0.6,
    sheenRoughness: 0.55 - look.silk * 0.2,
    sheenColor: base.clone().lerp(new Color('#ffffff'), 0.35),
    side: DoubleSide,
  });
  const uniforms = {
    uZari: { value: new Color(look.border) },
    uLine: { value: new Color(look.line) },
    uBorder: { value: [look.hemBorder, look.topBorder] as [number, number] },
  };
  m.userData.textile = uniforms;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec2 ${GARMENT_ATTRIBUTE};\nvarying vec2 vGarment;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvGarment = ${GARMENT_ATTRIBUTE};`);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec3 uZari;
uniform vec3 uLine;
uniform vec2 uBorder;
varying vec2 vGarment;
float akritiZari = 0.0;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  // The border: a gold band from the edge, a coloured line inside it, a fine weave across.
  float hem = vGarment.x;
  float top = vGarment.y;
  float w = fwidth(hem) + fwidth(top) + 1e-4;
  float inHem = uBorder.x > 0.0 ? 1.0 - smoothstep(uBorder.x - w, uBorder.x + w, hem) : 0.0;
  float inTop = uBorder.y > 0.0 ? 1.0 - smoothstep(uBorder.y - w, uBorder.y + w, top) : 0.0;
  float band = max(inHem, inTop);
  float d = inHem >= inTop ? hem / max(uBorder.x, 1e-4) : top / max(uBorder.y, 1e-4);
  float line = band * smoothstep(0.62, 0.66, d) * (1.0 - smoothstep(0.78, 0.82, d));
  float edge = band * (1.0 - smoothstep(0.08, 0.12, d));
  akritiZari = clamp(band - line, 0.0, 1.0);
  float weave = 0.92 + 0.08 * sin((inHem >= inTop ? hem : top) * 2200.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, uZari * weave, akritiZari);
  diffuseColor.rgb = mix(diffuseColor.rgb, uLine, line);
  diffuseColor.rgb = mix(diffuseColor.rgb, uZari * 0.8, edge);
}`,
      )
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.85, akritiZari);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.38, akritiZari);');
  };
  m.customProgramCacheKey = () => 'akriti-textile';
  return m;
}

/** Changes a textile's colours in place (the garment's shape is kept). */
export function recolour(m: MeshPhysicalMaterial, look: TextileLook): void {
  const base = new Color(look.base);
  m.color.copy(base);
  m.sheenColor.copy(base.clone().lerp(new Color('#ffffff'), 0.35));
  const u = m.userData.textile as { uZari: { value: Color }; uLine: { value: Color } } | undefined;
  u?.uZari.value.set(look.border);
  u?.uLine.value.set(look.line);
}
