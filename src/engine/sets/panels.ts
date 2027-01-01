import { BackSide, CanvasTexture, Color, CylinderGeometry, LinearMipmapLinearFilter, ShaderMaterial, SRGBColorSpace, Vector3, type Texture } from 'three';
import type { PanelDef, SetDef } from '../../data/sets/sets';
import type { SceneSet } from '../../types/set';
import { groundHeight } from './ground';
import { fbm2, ringNoise, rng } from './noise';

/**
 * The painted backdrop (Phase 15): panels standing round the scene like a
 * theatre's flats — a ring of trees, a mountain with a city on it, far hills —
 * each a curved cylinder strip with a picture painted on a canvas in code:
 * its outline from seeded noise, then brushed over in strokes lit from the
 * sun's side. The light of the hour and the distance haze are laid on in the
 * panel's shader, so changing the hour or the haze does not repaint.
 */

const DEG = Math.PI / 180;

export interface PanelLayout {
  radius: number;
  /** In three's cylinder convention: 0 is +Z, a quarter turn is +X. */
  thetaStart: number;
  thetaLength: number;
  ring: boolean;
  /** The strip's bottom and top (m). */
  yBottom: number;
  yTop: number;
  /** The canvas's size (px). */
  width: number;
  height: number;
}

const round64 = (n: number) => Math.max(64, Math.round(n / 64) * 64);

/** Where a panel stands and how big its canvas is. `light`: half the pixels. */
export function panelLayout(def: PanelDef, set: SetDef, light: boolean): PanelLayout {
  const ring = !def.arc;
  const thetaLength = ring ? Math.PI * 2 : def.arc!.width * DEG;
  const thetaStart = ring ? 0 : (def.arc!.at - def.arc!.width / 2) * DEG;
  const yBottom = -1.5;
  const yTop = set.relief * 1.6 + def.height * 1.15 + (def.city ? def.height * 0.35 : 0);
  const length = thetaLength * def.radius;
  const pxPerM = Math.min(4096 / length, def.kind === 'city' || def.kind === 'army' ? 42 : 20);
  const k = light ? 0.5 : 1;
  return {
    radius: def.radius,
    thetaStart,
    thetaLength,
    ring,
    yBottom,
    yTop,
    width: round64(Math.min(4096, length * pxPerM) * k),
    height: round64(Math.min(1024, (yTop - yBottom) * pxPerM) * k),
  };
}

/** The angle round the scene at a canvas column (the canvas runs left to right as seen from inside). */
export function columnTheta(layout: PanelLayout, x: number): number {
  return layout.thetaStart + layout.thetaLength * (1 - x / layout.width);
}

/** The ground's height under each column of a panel (m), the backdrop turned by `turn` (degrees; the ground stays). */
export function panelBase(layout: PanelLayout, set: SetDef, seed: number, turn = 0): Float32Array {
  const out = new Float32Array(layout.width);
  for (let x = 0; x < layout.width; x++) {
    const t = columnTheta(layout, x + 0.5) + turn * DEG;
    out[x] = groundHeight(Math.sin(t) * layout.radius, Math.cos(t) * layout.radius, { ...set, turn }, seed);
  }
  return out;
}

const smoothstep = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * The outline of a hill, ridge or mountain panel: its height above the ground
 * at each column (m). An arc comes down to the ground at both ends; peaks rise
 * where the panel asks for them; a city's summit is levelled for its walls.
 */
export function panelRidge(def: PanelDef, layout: PanelLayout, seed: number): Float32Array {
  const out = new Float32Array(layout.width);
  const length = layout.thetaLength * layout.radius;
  const freq = length / (def.kind === 'ridge' ? 28 : 45);
  const rough = def.rough ?? 0.3;
  const city = def.city;
  for (let x = 0; x < layout.width; x++) {
    const u = x / layout.width;
    const n = layout.ring ? ringNoise(u, freq, seed) : fbm2(u * freq, 0.5, seed);
    const r = layout.ring ? ringNoise(u, freq * 7, seed + 5, 3) : fbm2(u * freq * 7, 2.5, seed + 5, 3);
    // Peaked panels keep their low ground low, so the peaks stand clear of it.
    const low = def.peaks ? 0.12 + 0.3 * n : 0.32 + 0.6 * n;
    let h = def.height * (low + rough * 0.3 * (r - 0.5));
    for (const p of def.peaks ?? []) {
      const d = Math.abs(u - p.at) / (p.width / 2);
      if (d >= 1) continue;
      // A mountain's shoulders: broad below, steepening to a rough crest.
      const bell = Math.pow((Math.cos(Math.PI * d) + 1) / 2, 1.1);
      const crag = layout.ring ? 0 : fbm2(u * freq * 22, 4.5, seed + 8, 2) - 0.5;
      h = Math.max(h, def.height * p.height * bell * (0.9 + 0.2 * r + 0.14 * crag * Math.min(1, bell * 3)));
    }
    if (city) {
      const mid = (city.from + city.to) / 2;
      // A city on a summit is levelled there; one on the plain (a court's palaces) stands on the ground.
      const summit = city.plain ? 0 : Math.max(...(def.peaks ?? [{ at: mid, width: 0.2, height: 1 }]).map((p) => p.height)) * def.height * 0.86;
      const w = smoothstep(city.from - 0.04, city.from + 0.02, u) * (1 - smoothstep(city.to - 0.02, city.to + 0.04, u));
      h = h + (summit * (0.99 + 0.02 * r) - h) * w;
    }
    if (!layout.ring) h *= smoothstep(0, 0.14, u) * smoothstep(1, 0.86, u);
    out[x] = Math.max(0, h);
  }
  return out;
}

/** A typed array's value, 0 past its ends. */
const at = (a: Float32Array, i: number) => a[i] ?? 0;

type RGB = [number, number, number];
const rgb = (hex: string): RGB => {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
/** Snow on a mountain, in sun and in shade (bluer). */
const SNOW = rgb('#f3f6fa');
const SNOW_SHADE = rgb('#9fb0c8');

const mixRGB = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const scale = (a: RGB, k: number): RGB => [a[0] * k, a[1] * k, a[2] * k];
const css = (c: RGB, alpha = 1) => `rgba(${c.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255)).join(',')},${alpha.toFixed(3)})`;

/** How a panel catches the sun: which way is lit on the canvas, and whether it is backlit. */
function sunSide(layout: PanelLayout, sunFrom: number) {
  const phi = sunFrom * DEG;
  return {
    /** + : the sun is to the right as seen at this column. */
    right: (x: number) => Math.sin(columnTheta(layout, x) - phi),
    /** + : the panel stands towards the sun (we see its shaded side). */
    toward: (x: number) => Math.cos(columnTheta(layout, x) - phi),
  };
}

export interface PaintedPanel {
  canvas: HTMLCanvasElement;
  /** Smoke rising from the panel (a city's): a second, see-through layer. */
  smoke?: HTMLCanvasElement;
  layout: PanelLayout;
}

/** Paints one panel, as it stands turned by the set's turn: on the ground there, lit by the sun from where it is. */
export function paintPanel(def: PanelDef, set: SetDef, scene: SceneSet, light: boolean, index: number): PaintedPanel {
  const layout = panelLayout(def, set, light);
  const canvas = document.createElement('canvas');
  canvas.width = layout.width;
  canvas.height = layout.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { canvas, layout };
  const seed = scene.seed * 31 + index * 101;
  const turn = scene.turn ?? 0;
  const base = panelBase(layout, set, scene.seed, turn);
  const p = new Painter(ctx, layout, base, rng(seed), sunSide(layout, scene.sunFrom - turn));
  if (def.kind === 'trees') p.trees(def, seed);
  else if (def.kind === 'army') p.army(def);
  else {
    const ridge = panelRidge(def, layout, seed);
    if (def.kind === 'boulders') p.boulders(def, ridge);
    else p.mountain(def, ridge, seed);
    if (def.city) {
      p.city(def, ridge);
      if (def.city.smoke > 0) {
        const smoke = document.createElement('canvas');
        smoke.width = layout.width;
        smoke.height = layout.height;
        const sctx = smoke.getContext('2d');
        if (sctx) new Painter(sctx, layout, base, rng(seed + 7), sunSide(layout, scene.sunFrom - turn)).smoke(def, ridge);
        return { canvas, smoke, layout };
      }
    }
  }
  return { canvas, layout };
}

class Painter {
  private readonly pxX: number;
  private readonly pxY: number;
  constructor(
    private readonly ctx: CanvasRenderingContext2D,
    private readonly l: PanelLayout,
    private readonly base: Float32Array,
    private readonly rand: () => number,
    private readonly sun: ReturnType<typeof sunSide>,
  ) {
    this.pxX = l.width / (l.thetaLength * l.radius);
    this.pxY = l.height / (l.yTop - l.yBottom);
  }

  /** Canvas y for a height (m). */
  private y(m: number) {
    return ((this.l.yTop - m) / (this.l.yTop - this.l.yBottom)) * this.l.height;
  }

  private baseAt(x: number) {
    return at(this.base, this.col(x));
  }

  private col(x: number) {
    return Math.min(this.l.width - 1, Math.max(0, Math.floor(x)));
  }

  /**
   * A hill, ridge or mountain. Its body is shaded as relief — spurs and gullies
   * from noise, each flank lit or shaded by where the sun stands, rock towards
   * the crest and green growth on the lower slopes — painted at a quarter of the
   * size and laid in soft, then brushed over in strokes along the contours.
   */
  mountain(def: PanelDef, ridge: Float32Array, seed: number) {
    const { ctx, l } = this;
    const rock = rgb(def.colour);
    const green = def.green ? rgb(def.green) : rock;
    const pale = mixRGB(rock, rgb('#d6d0c2'), 0.4);
    const topM = (x: number) => this.baseAt(x) + at(ridge, this.col(x));
    const outline = new Path2D();
    outline.moveTo(0, l.height);
    for (let x = 0; x <= l.width; x += 2) outline.lineTo(x, this.y(topM(x)));
    outline.lineTo(l.width, l.height);
    outline.closePath();

    // The relief, at a quarter size.
    const q = 4;
    const sw = Math.ceil(l.width / q);
    const sh = Math.ceil(l.height / q);
    const small = document.createElement('canvas');
    small.width = sw;
    small.height = sh;
    const sctx = small.getContext('2d');
    const tones = new Float32Array(sw * sh * 3);
    if (sctx) {
      const img = sctx.createImageData(sw, sh);
      const win = Math.max(2, Math.round(6 * this.pxX));
      for (let cx = 0; cx < sw; cx++) {
        const x = cx * q;
        const crest = topM(x);
        const foot = this.baseAt(x);
        const flank = (at(ridge, this.col(x + win)) - at(ridge, this.col(x - win))) / ((2 * win) / this.pxX);
        const right = this.sun.right(x);
        const back = Math.max(0, this.sun.toward(x));
        const xM = x / this.pxX;
        for (let cy = 0; cy < sh; cy++) {
          const yM = this.l.yTop - ((cy * q) / l.height) * (this.l.yTop - this.l.yBottom);
          if (yM > crest + 0.6) continue;
          const d = Math.min(1, Math.max(0, (crest - yM) / Math.max(1, crest - foot)));
          const n = fbm2(xM * 0.16, yM * 0.3, seed, 4);
          const nx = fbm2((xM + 0.6) * 0.16, yM * 0.3, seed, 4);
          const ridged = 1 - Math.abs(2 * n - 1);
          const lit =
            0.56 +
            0.3 * Math.max(-1, Math.min(1, -flank * 1.3)) * right * (1 - 0.5 * d) +
            (nx - n) * 5 * right +
            0.14 * (ridged - 0.5) -
            0.16 * back -
            0.08 * d;
          const growth = Math.min(1, Math.max(0, (d - 0.12) / 0.45 + (fbm2(xM * 0.07, yM * 0.12, seed + 3, 3) - 0.5) * 0.9));
          let c = mixRGB(rock, green, growth);
          c = scale(c, 0.55 + 0.75 * lit);
          c = mixRGB(c, pale, Math.max(0, d - 0.65) * 0.9);
          if (def.snow) {
            // Snow down from the crest to a ragged line, held in the gullies, the ribs between them bare.
            const line = def.snow * (0.7 + 0.6 * fbm2(xM * 0.11 + 7, yM * 0.2, seed + 9, 3));
            const cover = Math.min(1, Math.max(0, (line - d) / 0.06)) * (ridged > 0.62 ? 0.35 : 1);
            const snowLit = mixRGB(SNOW_SHADE, SNOW, Math.min(1, Math.max(0, lit)));
            c = mixRGB(c, scale(snowLit, 0.78 + 0.3 * lit), cover);
          }
          const i = (cy * sw + cx) * 4;
          img.data[i] = Math.round(Math.min(1, c[0]) * 255);
          img.data[i + 1] = Math.round(Math.min(1, c[1]) * 255);
          img.data[i + 2] = Math.round(Math.min(1, c[2]) * 255);
          img.data[i + 3] = 255;
          tones.set(c, (cy * sw + cx) * 3);
        }
      }
      sctx.putImageData(img, 0, 0);
    }
    const toneAt = (x: number, y: number): RGB => {
      const i = (Math.min(sh - 1, Math.max(0, Math.floor(y / q))) * sw + Math.min(sw - 1, Math.max(0, Math.floor(x / q)))) * 3;
      return [tones[i] ?? 0, tones[i + 1] ?? 0, tones[i + 2] ?? 0];
    };

    ctx.save();
    ctx.clip(outline);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(small, 0, 0, l.width, l.height);
    // Strokes along the contours, in the colour beneath them, a little lighter or darker.
    ctx.lineCap = 'round';
    const strokes = Math.round((l.width * l.height) / 180);
    const unit = l.height / 512;
    for (let i = 0; i < strokes; i++) {
      const x = this.rand() * l.width;
      const y0 = this.y(topM(x));
      const y = y0 + Math.pow(this.rand(), 0.9) * (l.height - y0);
      const xM = x / this.pxX;
      const yM = this.l.yTop - (y / l.height) * (this.l.yTop - this.l.yBottom);
      const gx = fbm2((xM + 0.4) * 0.16, yM * 0.3, seed, 3) - fbm2((xM - 0.4) * 0.16, yM * 0.3, seed, 3);
      const gy = fbm2(xM * 0.16, (yM + 0.4) * 0.3, seed, 3) - fbm2(xM * 0.16, (yM - 0.4) * 0.3, seed, 3);
      const flank = (at(ridge, this.col(x + 8)) - at(ridge, this.col(x - 8))) / (16 / this.pxX);
      // Along the contour: across the noise's slope, leaning with the flank.
      const dir = Math.atan2(gx * 2 + flank * 0.5, -gy * 2 + 1) + (this.rand() - 0.5) * 0.5;
      const len = (5 + this.rand() * 16) * unit;
      const tone = scale(toneAt(x, y), 0.86 + this.rand() * 0.3);
      ctx.strokeStyle = css(tone, 0.35 + this.rand() * 0.3);
      ctx.lineWidth = (1 + this.rand() * 2.6) * unit;
      ctx.beginPath();
      ctx.moveTo(x - (Math.cos(dir) * len) / 2, y - (Math.sin(dir) * len) / 2);
      ctx.lineTo(x + (Math.cos(dir) * len) / 2, y + (Math.sin(dir) * len) / 2);
      ctx.stroke();
    }
    // Woods on the green slopes: clusters of small dark dabs, a lighter one on the sun's side.
    if (def.green) {
      const woods = Math.round(l.width / 5);
      for (let i = 0; i < woods; i++) {
        const x = this.rand() * l.width;
        const y0 = this.y(topM(x));
        const y = y0 + (0.2 + 0.8 * this.rand()) * (l.height - y0);
        const c = toneAt(x, y);
        if (c[1] < c[0] * 0.98) continue;
        const side = Math.sign(this.sun.right(x) || 1);
        const dabs = 3 + Math.floor(this.rand() * 5);
        for (let k = 0; k < dabs; k++) {
          const dx = (this.rand() - 0.5) * 7 * unit;
          const dy = (this.rand() - 0.5) * 3 * unit;
          const r = (0.6 + this.rand() * 1.1) * unit;
          const lightDab = this.rand() < 0.3;
          ctx.fillStyle = css(scale(c, lightDab ? 1.12 : 0.74), 0.55);
          ctx.beginPath();
          ctx.ellipse(x + dx + (lightDab ? side * r * 0.5 : 0), y + dy - (lightDab ? r * 0.4 : 0), r * 1.4, r * 0.8, (this.rand() - 0.5) * 0.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
    // A bright rim along the crest where the sun is behind it.
    ctx.lineWidth = 1.5 * unit;
    for (let x = 0; x < l.width; x += 3) {
      const back = this.sun.toward(x);
      if (back <= 0.2) continue;
      ctx.strokeStyle = css(mixRGB(rock, [1, 0.95, 0.85], 0.55), 0.55 * (back - 0.2));
      ctx.beginPath();
      ctx.moveTo(x, this.y(topM(x)) + 0.5);
      ctx.lineTo(x + 3, this.y(topM(x + 3)) + 0.5);
      ctx.stroke();
    }
  }

  /**
   * Hills of granite boulders heaped up (Hampi's): the heap's body dark, the crevices; over it the
   * boulders painted from the crest down, each overlapping those above it, rounded, lit on the sun's
   * side and dark beneath, their tops breaking the skyline; scrub in the gaps.
   */
  boulders(def: PanelDef, ridge: Float32Array) {
    const { ctx, l } = this;
    const rock = rgb(def.colour);
    const green = def.green ? rgb(def.green) : rock;
    const pale = mixRGB(rock, rgb('#f0d9bd'), 0.38);
    const dark = mixRGB(scale(rock, 0.36), scale(green, 0.45), 0.3);
    const unit = l.height / 512;
    const topM = (x: number) => this.baseAt(x) + at(ridge, this.col(x));
    const outline = new Path2D();
    outline.moveTo(0, l.height);
    for (let x = 0; x <= l.width; x += 2) outline.lineTo(x, this.y(topM(x) - 0.6));
    outline.lineTo(l.width, l.height);
    outline.closePath();
    ctx.fillStyle = css(dark);
    ctx.fill(outline);

    // The boulders, a few metres across, most where the heap is high.
    interface Boulder { x: number; y: number; rx: number; ry: number; tilt: number; tone: number }
    const list: Boulder[] = [];
    const areaM = at(ridge, 0) + [...ridge].reduce((a, b) => a + b, 0) / this.pxX;
    const count = Math.round(areaM / 1.5);
    for (let i = 0; i < count; i++) {
      const x = this.rand() * l.width;
      const crestM = topM(x);
      const footM = this.baseAt(x);
      if (crestM - footM < 0.8) continue;
      // Every size, a few great ones; long, squat or standing up on end.
      const rM = 1 + Math.pow(this.rand(), 2.2) * 6.5;
      const aspect = 0.55 + this.rand() * 0.75;
      // Its middle below the crest by half its height, so its top breaks the skyline.
      const yM = footM + (crestM - footM) * Math.pow(this.rand(), 0.7) - rM * aspect * 0.45;
      list.push({ x, y: this.y(yM), rx: rM * this.pxX * (0.8 + 0.4 * this.rand()), ry: rM * aspect * this.pxY, tilt: (this.rand() - 0.5) * 1.3, tone: this.rand() });
    }
    list.sort((a, b) => a.y - b.y);
    for (const b of list) {
      const side = Math.sign(this.sun.right(b.x) || 1);
      const back = Math.max(0, this.sun.toward(b.x));
      // The crevice under it, where it rests on the ones below.
      ctx.fillStyle = css(dark, 0.55);
      ctx.beginPath();
      ctx.ellipse(b.x, b.y + b.ry * 0.82, b.rx * 0.95, b.ry * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
      const body = scale(mixRGB(rock, pale, 0.15 * b.tone), 0.9 + 0.2 * b.tone - 0.25 * back);
      // A block weathered round at its edges (a superellipse, a little uneven), split along its joints.
      const path = new Path2D();
      const n = 2.6 + b.tone * 1.6;
      const sides = 22;
      const cos = Math.cos(b.tilt);
      const sin = Math.sin(b.tilt);
      for (let k = 0; k <= sides; k++) {
        const t = (k / sides) * Math.PI * 2;
        const c = Math.cos(t);
        const s = Math.sin(t);
        const wobble = 1 + (this.rand() - 0.5) * 0.12;
        const px = Math.sign(c) * Math.abs(c) ** (2 / n) * b.rx * wobble;
        const py = Math.sign(s) * Math.abs(s) ** (2 / n) * b.ry * wobble;
        const X = b.x + px * cos - py * sin;
        const Y = b.y + px * sin + py * cos;
        if (k === 0) path.moveTo(X, Y);
        else path.lineTo(X, Y);
      }
      path.closePath();
      // Lit across it from the sun's side and above, its far side in shadow: faces, not a ball.
      const g = ctx.createLinearGradient(b.x + side * b.rx * 0.9, b.y - b.ry, b.x - side * b.rx * 0.7, b.y + b.ry * 0.9);
      g.addColorStop(0, css(mixRGB(body, pale, 0.5 - 0.35 * back)));
      g.addColorStop(0.32, css(body));
      g.addColorStop(0.55, css(scale(body, 0.78)));
      g.addColorStop(0.62, css(scale(body, 0.5)));
      g.addColorStop(1, css(scale(body, 0.32)));
      ctx.fillStyle = g;
      ctx.fill(path);
      // A joint across it, now and then.
      if (b.tone < 0.3) {
        ctx.strokeStyle = css(scale(body, 0.3), 0.7);
        ctx.lineWidth = Math.max(1, b.rx * 0.04);
        ctx.beginPath();
        ctx.moveTo(b.x - b.rx * 0.6, b.y + (this.rand() - 0.5) * b.ry);
        ctx.lineTo(b.x + b.rx * 0.6, b.y + (this.rand() - 0.5) * b.ry);
        ctx.stroke();
      }
      // Dark streaks down its face, where the rain runs.
      if (b.tone > 0.55) {
        ctx.strokeStyle = css(scale(body, 0.55), 0.35);
        ctx.lineWidth = Math.max(1, b.rx * 0.05);
        for (let k = 0; k < 2; k++) {
          const sx = b.x + (this.rand() - 0.5) * b.rx;
          ctx.beginPath();
          ctx.moveTo(sx, b.y - b.ry * 0.3);
          ctx.lineTo(sx + (this.rand() - 0.5) * b.rx * 0.1, b.y + b.ry * 0.7);
          ctx.stroke();
        }
      }
    }
    // Scrub in the gaps, thicker low on the heaps.
    const scrub = Math.round(l.width / 3);
    for (let i = 0; i < scrub; i++) {
      const x = this.rand() * l.width;
      const y0 = this.y(topM(x));
      const yb = this.y(this.baseAt(x));
      if (yb - y0 < 4) continue;
      const y = y0 + (0.35 + 0.65 * this.rand()) * (yb - y0);
      const dabs = 3 + Math.floor(this.rand() * 4);
      for (let k = 0; k < dabs; k++) {
        const r = (0.7 + this.rand() * 1.3) * unit;
        ctx.fillStyle = css(scale(green, 0.55 + this.rand() * 0.5), 0.8);
        ctx.beginPath();
        ctx.ellipse(x + (this.rand() - 0.5) * 6 * unit, y + (this.rand() - 0.5) * 2.5 * unit, r * 1.5, r, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  /** A tree line: crowns in two rows over dark undergrowth, each a mass of leaf clumps lit on the sun's side. */
  trees(def: PanelDef, seed: number) {
    const { ctx, l } = this;
    const own = rgb(def.colour);
    const u = (x: number) => x / l.width;
    const length = l.thetaLength * l.radius;
    const heightAt = (x: number) => (l.ring ? ringNoise(u(x), length / 30, seed, 3) : fbm2(u(x) * (length / 30), 1, seed, 3));
    // An arc's woods thin out towards its ends, sparser and lower, into a last few trees: no wall of trees cut off.
    const fade = (x: number) => (l.ring ? 1 : smoothstep(0, 0.2, u(x)) * smoothstep(1, 0.8, u(x)));
    for (const row of [0, 1]) {
      const rowTone = row === 0 ? mixRGB(own, rgb('#9aa58f'), 0.2) : own;
      let x = -10;
      while (x < l.width + 10) {
        const n = heightAt(x);
        const wM = 2.4 + this.rand() * 3.2;
        const w = wM * this.pxX;
        if (n < 0.32 && row === 1) {
          x += w * 0.8;
          continue;
        }
        const f = fade(x);
        // Whole crowns only: none cut by the canvas's edge.
        if (!l.ring && (x - w * 0.6 < 0 || x + w * 0.6 > l.width || this.rand() > Math.pow(f, 0.6))) {
          x += w * 0.6;
          continue;
        }
        const hM = def.height * (0.45 + 0.75 * n) * (row === 0 ? 1.1 : 0.9) * (0.85 + this.rand() * 0.3) * (0.45 + 0.55 * f);
        this.crown(x, this.baseAt(x), wM, hM, rowTone);
        x += w * (0.5 + this.rand() * 0.35);
      }
    }
    // Undergrowth along the foot.
    const shrub = scale(own, 0.6);
    ctx.fillStyle = css(shrub);
    ctx.beginPath();
    ctx.moveTo(0, l.height);
    for (let x = 0; x <= l.width; x += 3) {
      const hM = (0.7 + 1.0 * fbm2(u(x) * length * 0.6, 3, seed + 9, 3)) * fade(x) - 0.3 * (1 - fade(x));
      ctx.lineTo(x, this.y(this.baseAt(x) + hM));
    }
    ctx.lineTo(l.width, l.height);
    ctx.closePath();
    ctx.fill();
    const unit = this.pxX * 0.12;
    for (let i = 0; i < l.width * 1.2; i++) {
      const x = this.rand() * l.width;
      if (!l.ring && this.rand() > fade(x)) continue;
      const y = this.y(this.baseAt(x) + this.rand() * 1.5 * fade(x));
      ctx.fillStyle = css(scale(own, 0.45 + this.rand() * 0.55), 0.6);
      ctx.beginPath();
      ctx.ellipse(x, y, unit * (1 + this.rand() * 2), unit * (0.7 + this.rand()), this.rand() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private crown(x: number, groundM: number, wM: number, hM: number, tone: RGB) {
    const { ctx } = this;
    const w = wM * this.pxX;
    ctx.strokeStyle = css(rgb('#3a2f24'), 0.95);
    ctx.lineWidth = Math.max(1, w * 0.05);
    ctx.beginPath();
    ctx.moveTo(x, this.y(groundM));
    ctx.lineTo(x + (this.rand() - 0.5) * w * 0.12, this.y(groundM + hM * 0.5));
    ctx.stroke();
    // The crown's shape: two or three overlapping masses.
    const masses = 2 + Math.floor(this.rand() * 2);
    const right = this.sun.right(x) >= 0 ? 1 : -1;
    const back = Math.max(0, this.sun.toward(x));
    const leaf = Math.max(1.2, 0.28 * this.pxX);
    for (let m = 0; m < masses; m++) {
      const mx = x + (this.rand() - 0.5) * w * 0.5;
      const my = this.y(groundM + hM * (0.6 + this.rand() * 0.2));
      const rx = w * (0.32 + this.rand() * 0.18);
      const ry = hM * this.pxY * (0.26 + this.rand() * 0.12);
      const clumps = Math.round((rx * ry) / (leaf * leaf * 1.6)) + 6;
      for (let i = 0; i < clumps; i++) {
        const a = this.rand() * Math.PI * 2;
        const d = Math.sqrt(this.rand());
        const cx = mx + Math.cos(a) * rx * d;
        const cy = my + Math.sin(a) * ry * d;
        // Lit towards the sun and the sky, darker below and inside.
        const facing = Math.cos(a) * right * 0.55 - Math.sin(a) * 0.45;
        const k = 0.62 + 0.5 * facing * d + (1 - d) * -0.08 - 0.16 * back + (this.rand() - 0.5) * 0.16;
        ctx.fillStyle = css(scale(tone, k), 0.92);
        ctx.beginPath();
        ctx.ellipse(cx, cy, leaf * (0.8 + this.rand() * 0.7), leaf * (0.55 + this.rand() * 0.45), this.rand() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  /**
   * A city on a summit (Lanka on Trikuta, Valmiki's Sundara Kanda 2): golden
   * ramparts with a gate tower, and behind them, crowding the summit and rising
   * to the palace at its heart, mansions white as clouds, gold-topped, among
   * tall towers. Seen from the plain below, a crown of white and gold.
   */
  city(def: PanelDef, ridge: Float32Array) {
    const city = def.city!;
    const { ctx, l } = this;
    const gold = rgb(city.gold);
    // Mansions white as clouds (Lanka's, Ayodhya's), or of the set's own stone (Mithila's red).
    const white = rgb(city.stone ?? '#efe8d8');
    const x0 = city.from * l.width;
    const x1 = city.to * l.width;
    const ground = (x: number) => this.baseAt(x) + at(ridge, this.col(x));
    // A city near at hand (a court's palaces) is drawn larger than one far off on its mountain.
    const sc = city.scale ?? 1;
    const m = this.pxX * sc;
    const mid = (x0 + x1) / 2;
    // Back rows first, each a little higher up the summit; taller towards the palace at the middle.
    for (let row = 0; row < 4; row++) {
      let x = x0 + (0.2 + this.rand() * 0.4) * m;
      while (x < x1 - 0.4 * m) {
        const centre = 1 - Math.abs((x - mid) / ((x1 - x0) / 2));
        const tower = this.rand() < 0.1 + 0.12 * centre;
        const w = (tower ? 0.28 + this.rand() * 0.2 : 0.35 + this.rand() * 0.6) * m;
        const h = ((tower ? 1.5 + this.rand() * 1.4 : 0.45 + this.rand() * 0.75) * (0.7 + 0.6 * centre) + (3 - row) * 0.28) * sc;
        const lift = (3 - row) * 0.22 * sc;
        this.building(x, w, ground(x + w / 2) + lift, h, tower, white, gold, city.storey);
        x += w * (0.6 + this.rand() * 0.5);
      }
    }
    // The palace at the heart: storeys stepping in under a great tower.
    this.palace(mid, ground(mid) + 0.5 * sc, white, gold, sc);
    if (city.walls === false) return;
    // The rampart along the summit, merloned, its bastions standing out.
    const wallH = 0.42;
    const wall = new Path2D();
    wall.moveTo(x0, this.y(ground(x0) - 0.5));
    for (let x = x0; x <= x1; x += 2) wall.lineTo(x, this.y(ground(x) + wallH));
    for (let x = x1; x >= x0; x -= 2) wall.lineTo(x, this.y(ground(x) - 0.5));
    wall.closePath();
    const wg = ctx.createLinearGradient(0, this.y(ground(mid) + wallH), 0, this.y(ground(mid) - 0.3));
    wg.addColorStop(0, css(scale(gold, 1.12)));
    wg.addColorStop(1, css(scale(gold, 0.74)));
    ctx.fillStyle = wg;
    ctx.fill(wall);
    ctx.fillStyle = css(scale(gold, 1.08));
    const merlon = 0.12 * m;
    for (let x = x0 + merlon; x < x1 - merlon; x += merlon * 2.1) ctx.fillRect(x, this.y(ground(x) + wallH + 0.1), merlon, 0.1 * this.pxY);
    for (let i = 1; i < 10; i++) {
      const bx = x0 + ((x1 - x0) * i) / 10;
      if (Math.abs(bx - mid) < 1.2 * m) continue;
      const w = 0.32 * m;
      const gy = ground(bx);
      const right = this.sun.right(bx) >= 0;
      ctx.fillStyle = css(scale(gold, 1.0));
      ctx.fillRect(bx - w / 2, this.y(gy + wallH + 0.28), w, (wallH + 0.58) * this.pxY);
      ctx.fillStyle = css(scale(gold, 0.72));
      ctx.fillRect(right ? bx - w / 2 : bx + w * 0.15, this.y(gy + wallH + 0.28), w * 0.35, (wallH + 0.58) * this.pxY);
      ctx.fillStyle = css(scale(gold, 1.25));
      ctx.fillRect(bx - w / 2 - 0.04 * m, this.y(gy + wallH + 0.32), w + 0.08 * m, Math.max(1, 0.06 * this.pxY));
    }
    this.gateTower(mid, ground(mid) - 0.1, gold);
  }

  private building(x: number, w: number, groundM: number, hM: number, tower: boolean, white: RGB, gold: RGB, storeyM?: number) {
    const { ctx } = this;
    const right = this.sun.right(x) >= 0;
    const top = this.y(groundM + hM);
    const bottom = this.y(groundM - 0.2);
    ctx.fillStyle = css(white);
    ctx.fillRect(x, top, w, bottom - top);
    ctx.fillStyle = css(scale(white, 0.74));
    if (right) ctx.fillRect(x, top, w * 0.36, bottom - top);
    else ctx.fillRect(x + w * 0.64, top, w * 0.36, bottom - top);
    // Cornices of gold between the storeys, and a row of dark arched openings on each.
    // A far city's storeys are drawn small; a near one's at their own height, the openings in proportion.
    const k = storeyM ? storeyM / 0.34 : 1;
    const storey = (tower ? 0.42 : 0.34) * k * this.pxY;
    const op = Math.max(1, 0.07 * k * this.pxX);
    for (let y = bottom - storey; y > top + storey * 0.4; y -= storey) {
      ctx.fillStyle = css(scale(gold, 0.95));
      ctx.fillRect(x - 0.02 * this.pxX, y, w + 0.04 * this.pxX, Math.max(1, 0.035 * this.pxY));
      ctx.fillStyle = css(rgb('#5a4838'), 0.8);
      for (let ox = x + op * 1.4; ox < x + w - op * 1.2; ox += op * 2.8) {
        ctx.beginPath();
        ctx.moveTo(ox, y - storey * 0.18);
        ctx.lineTo(ox, y - storey * 0.55);
        ctx.arc(ox + op / 2, y - storey * 0.55, op / 2, Math.PI, 0);
        ctx.lineTo(ox + op, y - storey * 0.18);
        ctx.fill();
      }
    }
    const cx = x + w / 2;
    if (tower) this.shikhara(cx, top, w * 1.08, hM * 0.5 * this.pxY, gold, right);
    else {
      ctx.fillStyle = css(scale(gold, 0.98));
      ctx.fillRect(x - 0.03 * this.pxX, top - 0.05 * this.pxY, w + 0.06 * this.pxX, 0.06 * this.pxY);
      const roll = this.rand();
      if (roll < 0.55) {
        // A dome with a finial.
        const r = Math.min(w * 0.32, 0.2 * this.pxX);
        ctx.fillStyle = css(scale(gold, 1.08));
        ctx.beginPath();
        ctx.ellipse(cx, top - 0.05 * this.pxY, r, r * 1.15, 0, Math.PI, 0);
        ctx.fill();
        ctx.fillStyle = css(scale(gold, 0.75));
        ctx.beginPath();
        ctx.ellipse(cx, top - 0.05 * this.pxY, r, r * 1.15, 0, right ? Math.PI : Math.PI * 1.5, right ? Math.PI * 1.5 : 0);
        ctx.lineTo(cx, top - 0.05 * this.pxY);
        ctx.fill();
        ctx.fillStyle = css(scale(gold, 1.3));
        ctx.fillRect(cx - 0.5, top - 0.05 * this.pxY - r * 1.15 - 0.1 * this.pxY, 1.2, 0.1 * this.pxY);
      } else if (roll < 0.8) {
        // A pavilion roof.
        ctx.fillStyle = css(scale(gold, 1.0));
        ctx.beginPath();
        ctx.moveTo(x - 0.06 * this.pxX, top);
        ctx.lineTo(cx, top - w * 0.38);
        ctx.lineTo(x + w + 0.06 * this.pxX, top);
        ctx.fill();
      }
    }
  }

  /** A curved tower top (a shikhara) with its finial and a pennant. */
  private shikhara(cx: number, base: number, w: number, th: number, gold: RGB, right: boolean) {
    const { ctx } = this;
    ctx.fillStyle = css(scale(gold, 1.05));
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, base);
    ctx.quadraticCurveTo(cx - w * 0.46, base - th * 0.65, cx, base - th);
    ctx.quadraticCurveTo(cx + w * 0.46, base - th * 0.65, cx + w / 2, base);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = css(scale(gold, 0.72));
    ctx.beginPath();
    const s = right ? -1 : 1;
    ctx.moveTo(cx + (s * w) / 2, base);
    ctx.quadraticCurveTo(cx + s * w * 0.46, base - th * 0.65, cx, base - th);
    ctx.lineTo(cx + s * w * 0.1, base);
    ctx.closePath();
    ctx.fill();
    // Its ribs.
    ctx.strokeStyle = css(scale(gold, 0.8), 0.6);
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const y = base - (th * i) / 4.5;
      const half = (w / 2) * Math.sqrt(1 - i / 4.5);
      ctx.beginPath();
      ctx.moveTo(cx - half, y);
      ctx.lineTo(cx + half, y);
      ctx.stroke();
    }
    ctx.fillStyle = css(scale(gold, 1.35));
    ctx.beginPath();
    ctx.arc(cx, base - th - 0.05 * this.pxY, Math.max(1, 0.06 * this.pxX), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = css(rgb('#5a4630'));
    ctx.beginPath();
    ctx.moveTo(cx, base - th - 0.05 * this.pxY);
    ctx.lineTo(cx, base - th - 0.4 * this.pxY);
    ctx.stroke();
    ctx.fillStyle = css(rgb('#b3302a'));
    ctx.beginPath();
    ctx.moveTo(cx, base - th - 0.4 * this.pxY);
    ctx.lineTo(cx + 0.24 * this.pxX, base - th - 0.33 * this.pxY);
    ctx.lineTo(cx, base - th - 0.26 * this.pxY);
    ctx.fill();
  }

  /**
   * An army drawn up on the plain (Kurukshetra, the Gita 1): ranks one behind
   * another, those behind standing higher on the flat and paler in the dust;
   * foot soldiers with spears and shields, chariots with their horses and tall
   * banners, elephants with howdahs and parasols, all in profile facing the
   * panel's middle, as a painted scroll shows an army; dust at their feet.
   * Fallen: the field after a day's battle, no ranks standing, strewn with
   * broken chariots, lone wheels, fallen horses and elephants, banners down,
   * arrows, vultures over it.
   */
  army(def: PanelDef) {
    const a = def.army!;
    const { l } = this;
    const body = rgb(def.colour);
    const dust = mixRGB(body, rgb('#cdb890'), 0.6);
    const banners = a.banners.map(rgb);
    const ranks = Math.max(1, a.ranks);
    for (let r = 0; r < ranks; r++) {
      const t = ranks === 1 ? 1 : r / (ranks - 1);
      // Nearer ranks larger, lower on the flat and darker.
      const k = 0.6 + 0.4 * t;
      const lift = (1 - t) * 2.4;
      const tone = mixRGB(body, dust, (1 - t) * 0.6);
      let x = -2 * this.pxX + this.rand() * 2 * this.pxX;
      while (x < l.width + 2 * this.pxX) {
        const g = this.baseAt(x) + lift + (this.rand() - 0.5) * 0.25;
        const d = x < l.width / 2 ? 1 : -1;
        const roll = this.rand();
        // The fallen lie here and there, open ground between.
        if (a.fallen) x += (this.fallen(x, g, k, tone, banners, roll) + (this.rand() < 0.45 ? 1 + this.rand() * 5 : 0)) * this.pxX;
        else if (roll < a.elephants) x += this.elephant(x, g, k, d, tone, banners) * this.pxX;
        else if (roll < a.elephants + a.chariots) x += this.chariot(x, g, k, d, tone, banners) * this.pxX;
        else x += this.soldiers(x, g, k, d, tone) * this.pxX;
      }
    }
    if (a.fallen) this.vultures(body);
    this.dustBand(dust, a.dust);
  }

  /** A row of foot soldiers (m wide it takes): bodies, heads, spears upright, some with shields, some with bows. */
  private soldiers(x: number, g: number, k: number, d: number, tone: RGB): number {
    const { ctx } = this;
    const n = 3 + Math.floor(this.rand() * 6);
    const gap = 0.42 * k;
    for (let i = 0; i < n; i++) {
      const sx = x + i * gap * this.pxX;
      const h = (1.6 + this.rand() * 0.2) * k;
      const shade = scale(tone, 0.85 + this.rand() * 0.3);
      ctx.fillStyle = css(shade);
      // Legs, the torso, the head in a turban.
      ctx.fillRect(sx - 0.1 * k * this.pxX, this.y(g + h * 0.5), 0.2 * k * this.pxX, h * 0.5 * this.pxY);
      ctx.fillRect(sx - 0.15 * k * this.pxX, this.y(g + h * 0.86), 0.3 * k * this.pxX, h * 0.38 * this.pxY);
      ctx.beginPath();
      ctx.arc(sx, this.y(g + h * 0.93), 0.11 * k * this.pxX, 0, Math.PI * 2);
      ctx.fill();
      const weapon = this.rand();
      ctx.strokeStyle = css(scale(shade, 0.8));
      ctx.lineWidth = Math.max(1, 0.04 * k * this.pxX);
      if (weapon < 0.7) {
        // A spear, leaning a little forward, its head catching the light.
        const top = g + h * (1.45 + this.rand() * 0.3);
        const lean = d * (0.05 + this.rand() * 0.15) * k * this.pxX;
        ctx.beginPath();
        ctx.moveTo(sx + d * 0.16 * k * this.pxX, this.y(g + h * 0.2));
        ctx.lineTo(sx + d * 0.16 * k * this.pxX + lean, this.y(top));
        ctx.stroke();
        ctx.fillStyle = css(scale(rgb('#c9c2b0'), 0.75 + 0.25 * k));
        ctx.beginPath();
        ctx.moveTo(sx + d * 0.16 * k * this.pxX + lean - 0.05 * k * this.pxX, this.y(top));
        ctx.lineTo(sx + d * 0.16 * k * this.pxX + lean * 1.04, this.y(top + 0.22 * k));
        ctx.lineTo(sx + d * 0.16 * k * this.pxX + lean + 0.05 * k * this.pxX, this.y(top));
        ctx.fill();
      } else {
        // A bow held up before him.
        ctx.beginPath();
        ctx.ellipse(sx + d * 0.22 * k * this.pxX, this.y(g + h * 0.75), 0.14 * k * this.pxX, 0.6 * k * this.pxY, 0, d > 0 ? -Math.PI / 2 : Math.PI / 2, d > 0 ? Math.PI / 2 : (3 * Math.PI) / 2);
        ctx.stroke();
      }
      if (this.rand() < 0.45) {
        ctx.fillStyle = css(scale(shade, 1.15));
        ctx.beginPath();
        ctx.ellipse(sx + d * 0.14 * k * this.pxX, this.y(g + h * 0.62), 0.2 * k * this.pxX, 0.24 * k * this.pxY, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    return n * gap + 0.4 * k;
  }

  /** A horse in profile facing `d`, its withers at `wx`: body, neck and head, legs, tail. */
  private horse(wx: number, g: number, k: number, d: number, tone: RGB) {
    const { ctx } = this;
    const p = (dx: number, dy: number): [number, number] => [wx + d * dx * k * this.pxX, this.y(g + dy * k)];
    ctx.fillStyle = css(tone);
    ctx.beginPath();
    ctx.ellipse(...p(-0.45, 1.15), 0.72 * k * this.pxX, 0.3 * k * this.pxY, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(...p(0.05, 1.3));
    ctx.lineTo(...p(0.42, 1.85));
    ctx.lineTo(...p(0.72, 1.62));
    ctx.lineTo(...p(0.62, 1.52));
    ctx.lineTo(...p(0.3, 1.05));
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = css(tone);
    ctx.lineWidth = Math.max(1, 0.09 * k * this.pxX);
    for (const [fx, reach] of [[0.05, 0.25], [-0.1, 0.1], [-0.85, -0.05], [-1.0, -0.2]] as const) {
      ctx.beginPath();
      ctx.moveTo(...p(fx, 1.0));
      ctx.lineTo(...p(fx + reach, 0.02));
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(...p(-1.12, 1.25));
    ctx.quadraticCurveTo(...p(-1.35, 0.9), ...p(-1.28, 0.55));
    ctx.stroke();
  }

  /** A banner on its staff from (x, from) up to `top`, the cloth streaming away from `d`. */
  private banner(x: number, from: number, top: number, k: number, d: number, tone: RGB, cloth: RGB) {
    const { ctx } = this;
    ctx.strokeStyle = css(scale(tone, 0.9));
    ctx.lineWidth = Math.max(1, 0.05 * k * this.pxX);
    ctx.beginPath();
    ctx.moveTo(x, this.y(from));
    ctx.lineTo(x, this.y(top));
    ctx.stroke();
    const len = (1.2 + this.rand() * 0.8) * k * this.pxX;
    const w = 0.55 * k * this.pxY;
    const yt = this.y(top - 0.1 * k);
    ctx.fillStyle = css(cloth);
    ctx.beginPath();
    ctx.moveTo(x, yt);
    ctx.quadraticCurveTo(x - d * len * 0.5, yt - w * 0.3, x - d * len, yt + w * 0.2);
    ctx.lineTo(x - d * len * 0.8, yt + w * 0.55);
    ctx.lineTo(x - d * len, yt + w * 0.9);
    ctx.quadraticCurveTo(x - d * len * 0.5, yt + w * 0.9, x, yt + w);
    ctx.closePath();
    ctx.fill();
    // Its emblem, a pale disc.
    ctx.fillStyle = css(scale(cloth, 1.5));
    ctx.beginPath();
    ctx.arc(x - d * len * 0.35, yt + w * 0.5, w * 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  /** A chariot (m wide it takes): two horses ahead, the box on its great wheel, the warrior and his driver, the banner high over it. */
  private chariot(x: number, g: number, k: number, d: number, tone: RGB, banners: RGB[]): number {
    const { ctx } = this;
    const cx = x + d * 0.4 * k * this.pxX;
    this.horse(cx + d * 2.9 * k * this.pxX, g, k, d, scale(tone, 1.1));
    this.horse(cx + d * 2.5 * k * this.pxX, g, k, d, tone);
    const r = 0.78 * k;
    ctx.fillStyle = css(scale(tone, 0.92));
    ctx.fillRect(cx - 0.75 * k * this.pxX, this.y(g + 1.75 * k), 1.5 * k * this.pxX, 0.75 * k * this.pxY);
    ctx.strokeStyle = css(scale(tone, 0.8));
    ctx.lineWidth = Math.max(1, 0.06 * k * this.pxX);
    ctx.beginPath();
    ctx.moveTo(cx + d * 0.7 * k * this.pxX, this.y(g + 1.05 * k));
    ctx.lineTo(cx + d * 2.6 * k * this.pxX, this.y(g + 1.25 * k));
    ctx.stroke();
    // The wheel and its spokes.
    const wy = this.y(g + r);
    ctx.lineWidth = Math.max(1, 0.08 * k * this.pxX);
    ctx.beginPath();
    ctx.ellipse(cx, wy, r * this.pxX, r * this.pxY, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = Math.max(1, 0.03 * k * this.pxX);
    for (let s = 0; s < 8; s++) {
      const an = (s / 8) * Math.PI;
      ctx.beginPath();
      ctx.moveTo(cx - Math.cos(an) * r * this.pxX, wy - Math.sin(an) * r * this.pxY);
      ctx.lineTo(cx + Math.cos(an) * r * this.pxX, wy + Math.sin(an) * r * this.pxY);
      ctx.stroke();
    }
    // The warrior standing, his bow; the driver seated before him.
    ctx.fillStyle = css(scale(tone, 0.85));
    ctx.fillRect(cx - 0.18 * k * this.pxX, this.y(g + 2.55 * k), 0.34 * k * this.pxX, 0.8 * k * this.pxY);
    ctx.beginPath();
    ctx.arc(cx, this.y(g + 2.68 * k), 0.13 * k * this.pxX, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(cx + d * 0.45 * k * this.pxX - 0.14 * k * this.pxX, this.y(g + 2.2 * k), 0.28 * k * this.pxX, 0.45 * k * this.pxY);
    ctx.beginPath();
    ctx.arc(cx + d * 0.45 * k * this.pxX, this.y(g + 2.32 * k), 0.11 * k * this.pxX, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = css(scale(tone, 0.75));
    ctx.beginPath();
    ctx.ellipse(cx + d * 0.25 * k * this.pxX, this.y(g + 2.3 * k), 0.2 * k * this.pxX, 0.75 * k * this.pxY, 0, d > 0 ? -Math.PI / 2 : Math.PI / 2, d > 0 ? Math.PI / 2 : (3 * Math.PI) / 2);
    ctx.stroke();
    const cloth = banners[Math.floor(this.rand() * banners.length)]!;
    this.banner(cx - d * 0.7 * k * this.pxX, g + 1.75 * k, g + (5.2 + this.rand() * 1.8) * k, k, d, tone, mixRGB(cloth, tone, 0.25 * (1 - k)));
    return 4.6 * k;
  }

  /** An elephant (m wide it takes): trunk down, tusks, a caparison and a howdah with its parasol and banner. */
  private elephant(x: number, g: number, k: number, d: number, tone: RGB, banners: RGB[]): number {
    const { ctx } = this;
    const cx = x + d * 1.6 * k * this.pxX;
    const p = (dx: number, dy: number): [number, number] => [cx + d * dx * k * this.pxX, this.y(g + dy * k)];
    const grey = scale(tone, 1.05);
    ctx.fillStyle = css(grey);
    for (const lx of [-1.05, -0.65, 0.55, 0.95]) ctx.fillRect(p(lx, 1.3)[0] - 0.2 * k * this.pxX, p(lx, 1.3)[1], 0.42 * k * this.pxX, 1.3 * k * this.pxY);
    ctx.beginPath();
    ctx.ellipse(...p(0, 1.95), 1.5 * k * this.pxX, 0.95 * k * this.pxY, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(...p(1.45, 2.3), 0.72 * k * this.pxX, 0.75 * k * this.pxY, 0, 0, Math.PI * 2);
    ctx.fill();
    // The trunk down to the ground, curling forward.
    ctx.strokeStyle = css(grey);
    ctx.lineWidth = Math.max(1, 0.3 * k * this.pxX);
    ctx.beginPath();
    ctx.moveTo(...p(1.95, 2.1));
    ctx.quadraticCurveTo(...p(2.25, 1.0), ...p(2.1, 0.25));
    ctx.stroke();
    ctx.strokeStyle = css(rgb('#e6dcc4'));
    ctx.lineWidth = Math.max(1, 0.09 * k * this.pxX);
    ctx.beginPath();
    ctx.moveTo(...p(1.85, 1.75));
    ctx.quadraticCurveTo(...p(2.4, 1.55), ...p(2.55, 1.95));
    ctx.stroke();
    ctx.fillStyle = css(scale(tone, 0.82));
    ctx.beginPath();
    ctx.ellipse(...p(1.2, 2.2), 0.42 * k * this.pxX, 0.55 * k * this.pxY, 0, 0, Math.PI * 2);
    ctx.fill();
    // The caparison over its back, following the body's round, a gold border at its hem; the howdah on it.
    const cloth = banners[Math.floor(this.rand() * banners.length)]!;
    const hue = mixRGB(cloth, tone, 0.2 * (1 - k));
    const gold = scale(rgb('#d9a443'), 0.6 + 0.4 * k);
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(...p(0, 1.95), 1.5 * k * this.pxX, 0.95 * k * this.pxY, 0, 0, Math.PI * 2);
    ctx.clip();
    const hem = (dx: number) => 1.75 + 0.12 * Math.sin(dx * 9);
    ctx.fillStyle = css(hue);
    ctx.beginPath();
    ctx.moveTo(...p(-1.0, 3.2));
    for (let dx = -1.0; dx <= 0.95; dx += 0.05) ctx.lineTo(...p(dx, hem(dx)));
    ctx.lineTo(...p(0.95, 3.2));
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = css(gold);
    ctx.lineWidth = Math.max(1, 0.08 * k * this.pxY);
    ctx.beginPath();
    for (let dx = -1.0; dx <= 0.95; dx += 0.05) ctx[dx === -1.0 ? 'moveTo' : 'lineTo'](...p(dx, hem(dx) + 0.05));
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = css(gold);
    ctx.fillRect(p(-0.55, 3.45)[0] - (d > 0 ? 0 : 1.1 * k * this.pxX), this.y(g + 3.45 * k), 1.1 * k * this.pxX, 0.62 * k * this.pxY);
    // Riders in it, the mahout on its neck, a white parasol over them.
    ctx.fillStyle = css(scale(tone, 0.8));
    for (const hx of [-0.25, 0.15]) {
      ctx.beginPath();
      ctx.arc(...p(hx, 3.62), 0.13 * k * this.pxX, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(...p(1.2, 3.25), 0.12 * k * this.pxX, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = css(scale(tone, 0.85));
    ctx.lineWidth = Math.max(1, 0.04 * k * this.pxX);
    ctx.beginPath();
    ctx.moveTo(...p(0, 3.45));
    ctx.lineTo(...p(0, 4.6));
    ctx.stroke();
    ctx.fillStyle = css(scale(rgb('#f1ece0'), 0.7 + 0.3 * k));
    ctx.beginPath();
    ctx.ellipse(...p(0, 4.55), 0.75 * k * this.pxX, 0.38 * k * this.pxY, 0, Math.PI, 0);
    ctx.fill();
    this.banner(p(-0.75, 0)[0], g + 3.4 * k, g + (6.4 + this.rand() * 1.2) * k, k, d, tone, hue);
    return 4.8 * k;
  }

  /** The field after a day's battle (m wide a piece takes): a broken chariot, a lone wheel, a fallen horse or elephant, a banner down, arrows standing. */
  private fallen(x: number, g: number, k: number, tone: RGB, banners: RGB[], roll: number): number {
    const { ctx } = this;
    const d = this.rand() < 0.5 ? 1 : -1;
    const at = (dx: number, dy: number): [number, number] => [x + d * dx * k * this.pxX, this.y(g + dy * k)];
    ctx.fillStyle = css(tone);
    ctx.strokeStyle = css(tone);
    if (roll < 0.22) {
      // A chariot overturned: its box tipped on its side, one wheel still on, spokes broken.
      ctx.save();
      ctx.translate(...at(0, 0.5));
      ctx.rotate(d * (0.5 + this.rand() * 0.5));
      ctx.fillRect(-0.75 * k * this.pxX, -0.4 * k * this.pxY, 1.5 * k * this.pxX, 0.75 * k * this.pxY);
      ctx.restore();
      ctx.lineWidth = Math.max(1, 0.08 * k * this.pxX);
      ctx.beginPath();
      ctx.ellipse(...at(0.9, 0.55), 0.35 * k * this.pxX, 0.75 * k * this.pxY, d * 0.3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = Math.max(1, 0.03 * k * this.pxX);
      for (let s = 0; s < 3; s++) {
        ctx.beginPath();
        ctx.moveTo(...at(0.9, 0.55));
        ctx.lineTo(...at(0.9 + (this.rand() - 0.5) * 0.5, 0.55 + (this.rand() - 0.2) * 0.8));
        ctx.stroke();
      }
      ctx.lineWidth = Math.max(1, 0.06 * k * this.pxX);
      ctx.beginPath();
      ctx.moveTo(...at(-0.6, 0.3));
      ctx.lineTo(...at(-2.2, 0.05));
      ctx.stroke();
      return 3.2 * k;
    }
    if (roll < 0.38) {
      // A lone wheel, fallen flat or leaning, half its spokes gone.
      ctx.lineWidth = Math.max(1, 0.08 * k * this.pxX);
      const lean = this.rand();
      ctx.beginPath();
      ctx.ellipse(...at(0, 0.15 + 0.55 * lean), 0.78 * k * this.pxX, (0.12 + 0.6 * lean) * k * this.pxY, 0, 0, Math.PI * 2);
      ctx.stroke();
      return 2 * k;
    }
    if (roll < 0.58) {
      // A horse lying, its legs out.
      ctx.beginPath();
      ctx.ellipse(...at(0, 0.32), 0.85 * k * this.pxX, 0.32 * k * this.pxY, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(...at(0.95, 0.25), 0.36 * k * this.pxX, 0.16 * k * this.pxY, d * 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = Math.max(1, 0.08 * k * this.pxX);
      for (const lx of [-0.5, -0.3, 0.3, 0.5]) {
        ctx.beginPath();
        ctx.moveTo(...at(lx, 0.45));
        ctx.lineTo(...at(lx + 0.35, 0.85));
        ctx.stroke();
      }
      return 2.6 * k;
    }
    if (roll < 0.66) {
      // An elephant fallen, a great mound, its trunk on the ground.
      ctx.beginPath();
      ctx.ellipse(...at(0, 0.8), 1.7 * k * this.pxX, 0.85 * k * this.pxY, 0, Math.PI, 0);
      ctx.fill();
      ctx.lineWidth = Math.max(1, 0.25 * k * this.pxX);
      ctx.beginPath();
      ctx.moveTo(...at(1.6, 0.6));
      ctx.quadraticCurveTo(...at(2.3, 0.2), ...at(2.8, 0.15));
      ctx.stroke();
      return 4.2 * k;
    }
    if (roll < 0.84) {
      // A banner down: its staff slanting into the ground, its cloth torn.
      const cloth = mixRGB(banners[Math.floor(this.rand() * banners.length)]!, tone, 0.35);
      const lean = d * (0.4 + this.rand() * 0.6);
      const top: [number, number] = [x + Math.sin(lean) * 4 * k * this.pxX, this.y(g + Math.cos(lean) * 4 * k)];
      ctx.lineWidth = Math.max(1, 0.05 * k * this.pxX);
      ctx.beginPath();
      ctx.moveTo(x, this.y(g));
      ctx.lineTo(...top);
      ctx.stroke();
      ctx.fillStyle = css(cloth);
      ctx.beginPath();
      ctx.moveTo(...top);
      ctx.lineTo(top[0] - d * 0.9 * k * this.pxX, top[1] + 0.45 * k * this.pxY);
      ctx.lineTo(top[0] - d * 0.4 * k * this.pxX, top[1] + 0.5 * k * this.pxY);
      ctx.lineTo(top[0] - d * 0.6 * k * this.pxX, top[1] + 0.95 * k * this.pxY);
      ctx.lineTo(top[0] - d * 0.05 * k * this.pxX, top[1] + 0.7 * k * this.pxY);
      ctx.closePath();
      ctx.fill();
      return 2.4 * k;
    }
    // Arrows standing where they fell, a body among them.
    ctx.beginPath();
    ctx.ellipse(...at(0, 0.12), 0.8 * k * this.pxX, 0.14 * k * this.pxY, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = Math.max(1, 0.02 * k * this.pxX);
    for (let s = 0; s < 14; s++) {
      const ax = (this.rand() - 0.5) * 2.4;
      const an = (this.rand() - 0.5) * 0.9;
      ctx.beginPath();
      ctx.moveTo(...at(ax, 0));
      ctx.lineTo(...at(ax + Math.sin(an) * 0.7, Math.cos(an) * 0.7));
      ctx.stroke();
    }
    return 2.2 * k;
  }

  /** Vultures wheeling over a battlefield. */
  private vultures(tone: RGB) {
    const { ctx, l } = this;
    ctx.strokeStyle = css(scale(tone, 0.6));
    ctx.lineWidth = Math.max(1, 0.06 * this.pxX);
    const n = Math.round(l.width / (this.pxX * 14));
    for (let i = 0; i < n; i++) {
      const x = this.rand() * l.width;
      const y = this.y(this.baseAt(x) + 6 + this.rand() * 6);
      const s = (0.5 + this.rand() * 0.5) * this.pxX;
      ctx.beginPath();
      ctx.moveTo(x - s, y - s * 0.25);
      ctx.quadraticCurveTo(x - s * 0.4, y - s * 0.45, x, y);
      ctx.quadraticCurveTo(x + s * 0.4, y - s * 0.45, x + s, y - s * 0.25);
      ctx.stroke();
    }
  }

  /** Dust raised along the ground: a band thick at the foot, thinning upward, in puffs. */
  private dustBand(dust: RGB, amount: number) {
    if (amount <= 0) return;
    const { ctx, l } = this;
    for (let x = 0; x < l.width; x += 6) {
      const foot = this.y(this.baseAt(x));
      const top = this.y(this.baseAt(x) + 1.2 + 2.2 * amount * (0.6 + 0.8 * fbm2(x / this.pxX / 9, 0.3, 91, 3)));
      const grad = ctx.createLinearGradient(0, foot, 0, top);
      grad.addColorStop(0, css(dust, 0.75 * amount));
      grad.addColorStop(1, css(dust, 0));
      ctx.fillStyle = grad;
      ctx.fillRect(x, top, 6, foot - top);
    }
  }

  /** Ravana's palace at the heart of the city: storeys stepping in, crowned by the tallest tower. */
  private palace(cx: number, groundM: number, white: RGB, gold: RGB, sc = 1) {
    const { ctx } = this;
    const right = this.sun.right(cx) >= 0;
    let w = 2.6 * this.pxX * sc;
    let y = groundM;
    for (let storey = 0; storey < 4; storey++) {
      const h = (0.55 - storey * 0.05) * sc;
      const top = this.y(y + h);
      ctx.fillStyle = css(white);
      ctx.fillRect(cx - w / 2, top, w, h * this.pxY);
      ctx.fillStyle = css(scale(white, 0.74));
      ctx.fillRect(right ? cx - w / 2 : cx + w * 0.14, top, w * 0.36, h * this.pxY);
      ctx.fillStyle = css(scale(gold, 1.05));
      ctx.fillRect(cx - w / 2 - 0.05 * this.pxX, top - 0.05 * this.pxY, w + 0.1 * this.pxX, 0.07 * this.pxY);
      ctx.fillStyle = css(rgb('#5a4838'), 0.8);
      const op = Math.max(1, 0.08 * this.pxX);
      for (let ox = cx - w / 2 + op * 1.5; ox < cx + w / 2 - op * 1.5; ox += op * 2.6) ctx.fillRect(ox, top + h * this.pxY * 0.35, op, h * this.pxY * 0.4);
      y += h;
      w *= 0.78;
    }
    this.shikhara(cx, this.y(y), w * 1.1, 1.6 * this.pxY * sc, gold, right);
  }

  /** A gate tower: storeys stepping in, a dark gateway at its foot. */
  private gateTower(cx: number, groundM: number, gold: RGB) {
    const { ctx } = this;
    const m = this.pxX;
    const right = this.sun.right(cx) >= 0;
    let w = 1.1 * m;
    let y = groundM;
    for (let tier = 0; tier < 6; tier++) {
      const h = tier === 0 ? 0.7 : 0.26;
      ctx.fillStyle = css(scale(gold, 1.02 - tier * 0.02));
      ctx.fillRect(cx - w / 2, this.y(y + h), w, h * this.pxY);
      ctx.fillStyle = css(scale(gold, 0.74));
      ctx.fillRect(right ? cx - w / 2 : cx + w * 0.2, this.y(y + h), w * 0.3, h * this.pxY);
      ctx.fillStyle = css(scale(gold, 1.25));
      ctx.fillRect(cx - w / 2 - 0.04 * m, this.y(y + h), w + 0.08 * m, Math.max(1, 0.05 * this.pxY));
      y += h;
      w *= 0.8;
    }
    ctx.fillStyle = css(scale(gold, 1.3));
    ctx.beginPath();
    ctx.ellipse(cx, this.y(y), w * 0.7, 0.18 * this.pxY, 0, Math.PI, 0);
    ctx.fill();
    const gw = 0.34 * m;
    const gh = 0.55 * this.pxY;
    const gy = this.y(groundM + 0.05);
    ctx.fillStyle = css(rgb('#2e2418'));
    ctx.beginPath();
    ctx.moveTo(cx - gw / 2, gy);
    ctx.lineTo(cx - gw / 2, gy - gh * 0.7);
    ctx.quadraticCurveTo(cx, gy - gh * 1.15, cx + gw / 2, gy - gh * 0.7);
    ctx.lineTo(cx + gw / 2, gy);
    ctx.closePath();
    ctx.fill();
  }

  /** Smoke rising from the city in a few columns, drifting and spreading as it rises. */
  smoke(def: PanelDef, ridge: Float32Array) {
    const city = def.city!;
    const { ctx, l } = this;
    const plumes = 2 + Math.floor(this.rand() * 2);
    const drift = this.rand() < 0.5 ? -1 : 1;
    for (let i = 0; i < plumes; i++) {
      const x = (city.from + (city.to - city.from) * (0.15 + 0.7 * this.rand())) * l.width;
      const groundM = this.baseAt(x) + at(ridge, this.col(x)) + 2;
      const rise = def.height * (0.3 + this.rand() * 0.25);
      const puffs = 90;
      for (let p = 0; p < puffs; p++) {
        const t = p / puffs;
        const yM = groundM + t * rise;
        const px = x + drift * Math.pow(t, 1.6) * rise * 0.9 * this.pxX + (this.rand() - 0.5) * (0.6 + t * 2.5) * this.pxX;
        const r = (0.25 + t * 2.2) * this.pxX * (0.7 + this.rand() * 0.6);
        const shade = 0.34 + 0.3 * t + (this.rand() - 0.5) * 0.08;
        const g = ctx.createRadialGradient(px, this.y(yM), 0, px, this.y(yM), r);
        const c: RGB = [shade * 0.98, shade * 0.93, shade * 0.88];
        g.addColorStop(0, css(c, city.smoke * 0.16 * (1 - t * 0.6)));
        g.addColorStop(1, css(c, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(px, this.y(yM), r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

/** The strip a panel is painted on, seen from inside. */
export function panelGeometry(layout: PanelLayout, inset = 0): CylinderGeometry {
  const h = layout.yTop - layout.yBottom;
  const segments = Math.max(16, Math.round((layout.thetaLength / (Math.PI * 2)) * 160));
  const g = new CylinderGeometry(layout.radius - inset, layout.radius - inset, h, segments, 1, true, layout.thetaStart, layout.thetaLength);
  g.translate(0, layout.yBottom + h / 2, 0);
  // Seen from inside, the strip runs the other way: turn the picture round.
  const uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
  return g;
}

export function panelTexture(canvas: HTMLCanvasElement): Texture {
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  // Premultiplied, so the outline's edge filters towards nothing rather than towards a stray colour (the shader divides it out).
  t.premultiplyAlpha = true;
  t.minFilter = LinearMipmapLinearFilter;
  t.anisotropy = 4;
  return t;
}

/** The panel's material: its painting under the hour's light, paled by the distance haze. */
export function panelMaterial(map: Texture, smoke: boolean): ShaderMaterial {
  const m = new ShaderMaterial({
    name: smoke ? 'akriti-set-smoke' : 'akriti-set-panel',
    side: BackSide,
    fog: false,
    transparent: smoke,
    depthWrite: !smoke,
    uniforms: {
      map: { value: map },
      uLight: { value: new Color(1, 1, 1) },
      uHaze: { value: new Color(1, 1, 1) },
      uHazeAmt: { value: 0 },
      uSun: { value: new Vector3(0, 1, 0) },
    },
    vertexShader: /* glsl */ `
varying vec2 vUv;
varying vec3 vWorld;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
    fragmentShader: /* glsl */ `
uniform sampler2D map; uniform vec3 uLight; uniform vec3 uHaze; uniform float uHazeAmt; uniform vec3 uSun;
varying vec2 vUv;
varying vec3 vWorld;
void main() {
  vec4 t = texture2D(map, vUv);
  // A cut-out, written opaque: a soft edge would leave the picture see-through there.
  ${smoke ? 'if (t.a < 0.004) discard;' : 'if (t.a < 0.5) discard;'}
  // Scenery standing towards the sun is seen from its shaded side, the more so the lower the sun.
  vec2 out2 = normalize(vWorld.xz + vec2(1e-4));
  vec2 sun2 = uSun.xz / max(length(uSun.xz), 1e-4);
  float backlit = max(0.0, dot(out2, sun2)) * (1.0 - uSun.y) * length(uSun.xz);
  vec3 c = mix(t.rgb / t.a * uLight * 1.18 * (1.0 - 0.55 * backlit), uHaze, uHazeAmt);
  gl_FragColor = vec4(c, ${smoke ? 't.a' : '1.0'});
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
  return m;
}
