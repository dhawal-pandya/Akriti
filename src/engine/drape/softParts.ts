import { CylinderGeometry, Group, Object3D, Quaternion, SphereGeometry, TorusGeometry, Vector3, type Mesh } from 'three';
import { handPoints } from '../../data/assets/catalogue';
import { GARLAND_KINDS, GARLAND_SPEC, garlandPath, type GarlandKind } from '../../data/assets/garlandFits';
import { HAIR_STYLES, hairSettings, type HairStyle } from '../../data/assets/hairStyles';
import { skullFit, skullPoint } from '../../data/assets/skullFits';
import type { HairParams } from '../../types/figure';
import { ASSET_MATERIALS as M, hairMaterial, part, profiledTube, spaced, taperedTube, tube } from '../attachments/assetKit';
import { jataTopknot, scalp } from '../attachments/hairBuilders';
import { GARLAND_OBJECTS } from '../attachments/ornamentBuilders';
import { haarFromLoops } from '../attachments/jewelleryBuilders';
import { strandMesh } from '../attachments/strandHair';
import { FUR_GLOSS, FUR_ROOT, FUR_WIDTH } from '../attachments/apeHead';
import { TAIL_FUR_COUNT, TAIL_FUR_POINTS, growTailFur, tailFurLayout } from './tailFur';
import { faceZone, hairGuides, strandLayout, type HairQuality } from './hairGuides';
import { FACIAL_HAIR_SOFT } from '../attachments/facialHair';
import type { StrandInput } from './strands';
import type { SoftChainSpec } from './softChain';
import { growStrands, strandPoints } from './strands';

/**
 * Soft parts of catalogue items (Phase 5.8), by builder key: what the drape
 * engine settles (chains in the item's frame) and how the item is drawn from
 * the result. Hair, garlands, ropes and cords all go through this one table:
 * a new soft item is a new entry, no engine change.
 */

type P3 = [number, number, number];

export interface SoftContext {
  bodyKey: string;
  /** Hair settings (hair items). */
  hair?: HairParams;
  /** A crown or band sits on the same head (hair grows below it). */
  underCrown: boolean;
  quality: HairQuality;
  /** The hand the item is held in (held items). */
  side: 'L' | 'R';
}

/** What the worker needs: plain data. */
export interface SoftPlan {
  chains: SoftChainSpec[];
  strands: StrandInput | null;
}

export interface SoftRender {
  object: Group;
  /** Redraws from settled chains (item frame) and strands (item frame, or null). */
  update: (chains: Float32Array[], strands: Float32Array | null) => void;
  /** Frees the item's own geometry and materials. */
  dispose: () => void;
}

export interface SoftDef {
  plan: (ctx: SoftContext) => SoftPlan;
  render: (ctx: SoftContext, plan: SoftPlan) => SoftRender;
}

const points = (a: Float32Array): P3[] => Array.from({ length: a.length / 3 }, (_, i) => [a[i * 3]!, a[i * 3 + 1]!, a[i * 3 + 2]!]);
const flat = (ps: P3[]) => new Float32Array(ps.flat());
const pin = (rest: Float32Array, index: number, frame = 'item'): SoftChainSpec['pins'][number] => ({ index, frame, local: [rest[index * 3]!, rest[index * 3 + 1]!, rest[index * 3 + 2]!] });

/** Clears and disposes a group's generated geometry (materials are shared). */
function clear(g: Object3D) {
  for (const c of [...g.children]) {
    c.removeFromParent();
    c.traverse((o) => (o as Mesh).geometry?.dispose?.());
  }
}

/** A group whose content is rebuilt from the chains on every update. */
function rebuilt(build: (chains: P3[][], strands: Float32Array | null) => Object3D[], plan: SoftPlan, fixed: Object3D[] = []): SoftRender {
  const object = new Group();
  const live = new Group();
  object.add(...fixed, live);
  const update = (chains: Float32Array[], strands: Float32Array | null) => {
    clear(live);
    live.add(...build(chains.map(points), strands));
  };
  update(
    plan.chains.map((c) => c.rest),
    null,
  );
  return { object, update, dispose: () => clear(live) };
}

/** Points resampled at equal spacing along a polyline (open). */
function resample(ps: P3[], n: number): P3[] {
  const at = spaced(ps, 1e-3);
  const out: P3[] = [];
  for (let i = 0; i < n; i++) {
    const v = at[Math.round((i / (n - 1)) * (at.length - 1))]!.at;
    out.push([v.x, v.y, v.z]);
  }
  return out;
}

// ---- garlands ---------------------------------------------------------------

/** A garland path's chain: what rests on the neck and shoulders stays with the chest; the rest hangs. */
function garlandChain(bodyKey: string, kind: GarlandKind, radius = GARLAND_SPEC[kind].radius): SoftChainSpec {
  const loop = garlandPath(bodyKey, kind);
  const rest = flat(loop);
  const top = loop[0]![1];
  const n = loop.length;
  const pins: SoftChainSpec['pins'] = [];
  loop.forEach((p, i) => {
    const restsOnShoulders = p[2] < 0.02 && p[1] > top - 0.06;
    const serpentBody = kind === 'serpent' && !(i > n * 0.25 && i < n * 0.44);
    if (restsOnShoulders || serpentBody) pins.push(pin(rest, i));
  });
  return { rest, closed: true, radius, bend: kind === 'serpent' ? 0.6 : 0.15, pins, pinsOutside: true };
}

function garland(kind: GarlandKind): SoftDef {
  return {
    plan: ({ bodyKey }) => ({ chains: [garlandChain(bodyKey, kind)], strands: null }),
    render: (_ctx, plan) => rebuilt(([loop]) => [GARLAND_OBJECTS[kind](loop!)], plan),
  };
}

/**
 * The layered haar (Phase 14.5): its three strands (pearls at the collarbones,
 * the gold chain, the long pearl rope) settled as garlands are, each kept just
 * clear of the skin and of whatever is worn over it.
 */
const HAAR_STRANDS: readonly GarlandKind[] = ['necklace', 'rudraksha', 'flowers'];
const haarLayered: SoftDef = {
  plan: ({ bodyKey }) => ({ chains: HAAR_STRANDS.map((kind) => garlandChain(bodyKey, kind, 0.006)), strands: null }),
  render: (_ctx, plan) => rebuilt(([upper, middle, long]) => [haarFromLoops(upper!, middle!, long!)], plan),
};

// ---- hair -------------------------------------------------------------------

function hairPlan(style: HairStyle, ctx: SoftContext): SoftPlan {
  const fit = skullFit(ctx.bodyKey);
  const params = hairSettings(style.id, ctx.hair);
  const guides = hairGuides(fit, style, params, ctx.underCrown);
  const layout = strandLayout(fit, style, guides, ctx.quality);
  const length = style.length * params.length;
  const n = guides.chains[0]!.rest.length / 3;
  return {
    chains: guides.chains,
    strands: layout
      ? {
          layout,
          params,
          length,
          tieIndex: guides.tieIndex,
          centre: fit.centre,
          // About 1.5 cm a drawn segment; finer for curls (a few segments a turn).
          subdiv: Math.max(1, Math.round(length / (n - 1) / (0.015 * (1 - 0.6 * params.curl)))),
          face: faceZone(fit),
          partX: guides.parting ?? 0,
        }
      : null,
  };
}


function hair(style: HairStyle): SoftDef {
  return {
    plan: (ctx) => hairPlan(style, ctx),
    render: (ctx, plan) => {
      const fit = skullFit(ctx.bodyKey);
      const params = hairSettings(style.id, ctx.hair);
      const material = hairMaterial(params.colour);
      if (style.render === 'strands' && plan.strands) {
        const s = plan.strands;
        const n = strandPoints(plan.chains[0]!.rest.length / 3, s.subdiv);
        const widths = new Float32Array(s.layout.count).map((_, i) => s.layout.rand[i * 3 + 2]!);
        const ribbons = strandMesh(s.layout.count, n, style.width, widths, params.colour);
        const object = new Group();
        if (!style.shaved) object.add(scalp(fit, { extra: style.extra, crown: 0.006 + params.volume * 0.008 }, material));
        object.add(ribbons.mesh);
        if (style.knot) {
          // A knot where the hair is tied (topknot, shikha), set into the scalp a little.
          const tieAt = skullPoint(fit, 40 + params.tie * 80, 180, 0.012 + style.knot * 0.6);
          object.add(part(new SphereGeometry(style.knot, 16, 12), material, tieAt, [0, 0, 0], [1, 0.85, 1]));
        }
        // Until the first drape arrives: strands grown on the rest guides (no collision).
        const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
        const grow = (chains: Float32Array[]) => {
          const g = growStrands(s, chains.map((c) => Float64Array.from(c)), identity, null);
          return Float32Array.from(g);
        };
        ribbons.update(grow(plan.chains.map((c) => c.rest)));
        return {
          object,
          update: (chains, strands) => ribbons.update(strands ?? grow(chains)),
          dispose: () => {
            object.traverse((o) => (o as Mesh).geometry?.dispose?.());
            (ribbons.mesh.material as { dispose: () => void }).dispose();
          },
        };
      }
      if (style.render === 'braids') {
        const lobe = new SphereGeometry(style.width, 10, 8);
        return rebuilt(
          (chains) =>
            chains.flatMap((c) => {
              const out: Object3D[] = [];
              const segs = spaced(c, style.width * 1.1);
              segs.forEach(({ at }, i) => {
                const k = 1 - (i / segs.length) * 0.45;
                const o = part(lobe, material, [at.x + (i % 2 ? 0.006 : -0.006) * k, at.y, at.z], [0, 0, (i % 2 ? 1 : -1) * 0.44], [k * 1.15, k * 0.8, k]);
                out.push(o);
              });
              const tip = c.at(-1)!;
              out.push(part(new CylinderGeometry(style.width * 0.55, style.width * 0.15, 0.04, 10), material, [tip[0], tip[1] - 0.02, tip[2]]));
              return out;
            }),
          plan,
          [scalp(fit, {}, material)],
        );
      }
      // Locks: thick tapering ropes (jata keeps its coiled topknot).
      const fixed = style.id === 'hair-jata' ? [jataTopknot(fit, material)] : [scalp(fit, { extra: style.extra ?? 4 }, material)];
      return rebuilt((chains) => chains.map((c) => taperedTube(c, style.width, 0.35, material)), plan, fixed);
    },
  };
}

// ---- ropes and cords ----------------------------------------------------------

const PASHA_TAIL: P3[] = [
  [0, 0.1, 0],
  [0.005, 0.05, 0],
  [0, 0, 0],
  [-0.01, -0.08, 0.01],
  [0.01, -0.2, 0.02],
  [0.02, -0.34, 0.02],
];

const pasha: SoftDef = {
  plan: () => {
    const rest = flat(resample(PASHA_TAIL, 16));
    // Held in the fist: the top of the tail is fixed, the end hangs.
    return { chains: [{ rest, closed: false, radius: 0.008, bend: 0.35, pins: [0, 1, 2, 3, 4].map((i) => pin(rest, i)) }], strands: null };
  },
  render: (_ctx, plan) => {
    const loop: P3[] = [];
    for (let i = 0; i <= 16; i++) {
      const a = -Math.PI / 2 + (i / 16) * Math.PI * 2;
      loop.push([Math.cos(a) * 0.09, 0.2 + Math.sin(a) * 0.1, Math.sin(a * 2) * 0.01]);
    }
    const knot = part(new TorusGeometry(0.012, 0.006, 6, 12), M.rope, [0, 0.1, 0], [Math.PI / 2, 0, 0]);
    return rebuilt(([tail]) => [tube(tail!, 0.006, M.rope, false, 32)], plan, [tube(loop, 0.006, M.rope, true, 64), knot]);
  },
};

/** The damaru's two cords, tied at its waist, each with a striking bead. */
const damaru: SoftDef = {
  plan: () => ({
    chains: [1, -1].map((side) => {
      const rest = flat(Array.from({ length: 8 }, (_, i): P3 => [side * (0.016 + i * 0.009), -0.004 * i, 0]));
      return { rest, closed: false, radius: 0.004, bend: 0.1, pins: [pin(rest, 0)] };
    }),
    strands: null,
  }),
  render: (_ctx, plan) => {
    const bead = new SphereGeometry(0.008, 10, 8);
    const drum = [
      part(new CylinderGeometry(0.05, 0.012, 0.065, 24), M.wood, [0, 0.0325, 0]),
      part(new CylinderGeometry(0.012, 0.05, 0.065, 24), M.wood, [0, -0.0325, 0]),
      part(new CylinderGeometry(0.051, 0.051, 0.004, 24), M.ivory, [0, 0.066, 0]),
      part(new CylinderGeometry(0.051, 0.051, 0.004, 24), M.ivory, [0, -0.066, 0]),
      part(new TorusGeometry(0.014, 0.004, 6, 16), M.gold, [0, 0, 0], [Math.PI / 2, 0, 0]),
    ];
    return rebuilt((chains) => chains.flatMap((c) => [tube(c, 0.0018, M.rope, false, 16, 4), part(bead, M.ivory, c.at(-1)!)]), plan, drum);
  },
};

/** A japa mala hanging from the hand: a loop of beads draped over the fingers. */
const japaMala: SoftDef = {
  plan: () => {
    const n = 54;
    // A long narrow loop below the palm, its top over the fingers.
    const rest = flat(Array.from({ length: n }, (_, i): P3 => {
      const a = (i / n) * Math.PI * 2;
      return [0.03 * Math.sin(a), 0.012 - 0.12 * (1 - Math.cos(a)), 0.018 * Math.sin(a * 2)];
    }));
    return { chains: [{ rest, closed: true, radius: 0.006, bend: 0.05, pins: [pin(rest, 0), pin(rest, 1), pin(rest, n - 1)] }], strands: null };
  },
  render: (_ctx, plan) => {
    const bead = new SphereGeometry(0.0055, 8, 6);
    return rebuilt(
      ([loop]) => {
        const g = new Group();
        g.add(tube(loop!, 0.0012, M.rope, true, 80, 4));
        for (const { at } of spaced(loop!, 0.012, true)) g.add(part(bead, M.rudraksha, [at.x, at.y, at.z]));
        const low = loop!.reduce((a, b) => (b[1] < a[1] ? b : a));
        g.add(part(new SphereGeometry(0.009, 10, 8), M.rudraksha, low));
        return [g];
      },
      plan,
    );
  },
};

/** A flower garland held between the two hands. */
const heldGarland: SoftDef = {
  plan: ({ bodyKey, side }) => {
    const n = 40;
    const other = side === 'L' ? 'R' : 'L';
    const grip = handPoints(bodyKey).grip;
    // The other end in the other hand's grip (mirrored for the right hand).
    const end: P3 = [other === 'R' ? -grip[0] : grip[0], grip[1], grip[2]];
    const rest = flat(Array.from({ length: n }, (_, i): P3 => [0, -0.25 * Math.sin((i / (n - 1)) * Math.PI), (i / (n - 1)) * 0.5]));
    return {
      chains: [
        {
          rest,
          closed: false,
          radius: 0.016,
          bend: 0.15,
          pins: [
            { index: 0, frame: 'item', local: [0, 0, 0] },
            { index: n - 1, frame: `joint:hand.${other}`, local: end },
          ],
          betweenPins: true,
        },
      ],
      strands: null,
    };
  },
  render: (_ctx, plan) => {
    const flower = new SphereGeometry(0.015, 10, 8);
    return rebuilt(
      ([c]) => {
        const g = new Group();
        g.add(tube(c!, 0.004, M.leaf, false, 60, 4));
        spaced(c!, 0.024).forEach(({ at }, i) => g.add(part(flower, i % 6 === 0 ? M.hibiscus : M.marigold, [at.x, at.y, at.z], [0, 0, 0], [1, 0.75, 1])));
        return [g];
      },
      plan,
    );
  },
};

// ---- tails (Phase 13.5) ---------------------------------------------------------

/**
 * A vanara's tail at length 100%, in the frame of its root at the base of the
 * spine (+Y up, +Z the figure's front): out and down behind, then rising in
 * an arc behind the back, as the images raise it. `curl` turns the tip over.
 */
const TAIL_ARC: P3[] = [
  [0, 0, 0],
  [0, -0.008, -0.05],
  [0, -0.03, -0.12],
  [0, -0.055, -0.2],
  [0, -0.06, -0.29],
  [0, -0.03, -0.37],
  [0, 0.04, -0.43],
  [0, 0.15, -0.47],
  [0, 0.28, -0.48],
  [0, 0.41, -0.46],
  [0, 0.52, -0.41],
];
const TAIL_STRAIGHT: P3[] = [
  [0, 0.62, -0.35],
  [0, 0.71, -0.29],
  [0, 0.79, -0.24],
];
const TAIL_CURLED: P3[] = [
  [0, 0.6, -0.33],
  [0, 0.62, -0.25],
  [0, 0.58, -0.19],
];
export const TAIL_POINTS = 30;
/** Radius of the tail at its root (m). */
const TAIL_RADIUS = 0.024;
/** Where the tip's tuft begins (along the tail, 0 … 1). */
const TUFT = 0.84;
/**
 * The tail's radius along it (× the root's): narrowing to a little over half,
 * then a teardrop tuft that swells and closes to a point.
 */
export function tailProfile(u: number): number {
  if (u <= TUFT) return 1 - 0.45 * (u / TUFT);
  const t = (u - TUFT) / (1 - TUFT);
  return (0.55 + 0.5 * t) * Math.sqrt(Math.max(0, 1 - t ** 2.5));
}

/** How far a swung tail is swept over to the side at full swing, its arc tipped about the line back from its root (radians): 65°. */
const TAIL_SWING = (65 * Math.PI) / 180;
/** A lashing tail's bend, at full lash (radians of turn along the tail, before the wave's sign). */
const TAIL_LASH = { side: 4.2, up: 3.8 };

/**
 * The tail's rest shape for a length (×), curl of the tip (0 … 1), swing to the figure's left (+) or
 * right (−, −1 … 1) and lash (0 … 1).
 *
 * Lashing, it is caught mid-thrash, as a whip is: bent joint by joint (so it never stretches), a wave
 * runs down it from side to side, its bends growing and tightening towards the tip, so the end flicks
 * back against the sweep, rising and dipping a little as it goes. Swung, the whole arc is swept over to
 * a side, tipped about the line running back from its root.
 */
export function tailRest(length: number, curl: number, swing = 0, lash = 0): P3[] {
  const tip = TAIL_STRAIGHT.map((p, i): P3 => [0, p[1] + (TAIL_CURLED[i]![1] - p[1]) * curl, p[2] + (TAIL_CURLED[i]![2] - p[2]) * curl]);
  const arc = resample([...TAIL_ARC, ...tip], TAIL_POINTS).map((p) => new Vector3(p[0], p[1], p[2]));
  if (swing === 0 && lash === 0) return arc.map((p): P3 => [p.x * length, p.y * length, p.z * length]);
  const n = arc.length - 1;
  const left = new Vector3(1, 0, 0);
  const turn = new Quaternion();
  const step = new Quaternion();
  const lift = new Quaternion();
  const out: Vector3[] = [arc[0]!.clone()];
  for (let i = 0; i < n; i++) {
    const u = i / n;
    const seg = arc[i + 1]!.clone().sub(arc[i]!);
    const t = seg.clone().normalize();
    // The wave: one and a third swings along the tail, its bends shortening and strengthening towards the tip.
    const wave = Math.sin(2 * Math.PI * 1.35 * u ** 1.35 + 0.35) * (0.25 + u) ** 1.3;
    const side = (lash * TAIL_LASH.side * wave) / n;
    const up = (lash * TAIL_LASH.up * Math.cos(2 * Math.PI * 0.85 * u + 0.6) * (0.3 + u)) / n;
    // Each joint's bend about axes of the unbent tail (sideways: about the tangent × left), as a chain of joints.
    step.setFromAxisAngle(t.clone().cross(left).normalize(), side).multiply(lift.setFromAxisAngle(left, -up));
    turn.multiply(step);
    out.push(out[i]!.clone().add(seg.applyQuaternion(turn)));
  }
  // Swept over to the side: the arc tipped about the line back from the root (+Z rolls up into −X, so the left is −).
  const sweep = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -swing * TAIL_SWING);
  return out.map((p): P3 => {
    p.applyQuaternion(sweep);
    return [p.x * length, p.y * length, p.z * length];
  });
}

function tail(jewelled: boolean): SoftDef {
  return {
    plan: ({ hair }) => {
      const rest = flat(tailRest(hair?.length ?? 1, hair?.curl ?? 0.6, hair?.swing ?? 0, hair?.wave ?? 0));
      // The root is fixed at the base of the spine (moved out of the skin first); the rest keeps its carriage, swaying.
      const hold = Array.from({ length: TAIL_POINTS - 2 }, (_, i) => ({ index: i + 2, weight: 0.22 }));
      return { chains: [{ rest, closed: false, radius: 0.02, bend: 0.85, pins: [pin(rest, 0), pin(rest, 1)], hold, pinsOutside: true }], strands: null };
    },
    render: ({ hair, quality }, plan) => {
      const colour = hair?.colour ?? TAIL_COLOUR;
      const fur = hairMaterial(colour);
      if (!jewelled && quality !== 'solid') {
        // A living tail: the tube under fur grown along it, the fur following it as it moves (half as many strands at low quality).
        const layout = tailFurLayout(TUFT, Math.round(TAIL_FUR_COUNT * (quality === 'low' ? 0.5 : 1)));
        const strands = strandMesh(layout.count, TAIL_FUR_POINTS, FUR_WIDTH * 1.15, layout.widths, colour, FUR_GLOSS, FUR_ROOT);
        strands.mesh.name = 'tail-fur';
        const grown = new Float32Array(layout.count * TAIL_FUR_POINTS * 3);
        const drawn = rebuilt(
          ([c]) => {
            strands.update(growTailFur(layout, c!, TAIL_RADIUS, tailProfile, grown));
            // The root closed against the skin.
            return [profiledTube(c!, TAIL_RADIUS, tailProfile, fur, 72, 10), part(new SphereGeometry(TAIL_RADIUS, 12, 8), fur, c![0]!)];
          },
          plan,
          [strands.mesh],
        );
        return {
          ...drawn,
          dispose: () => {
            drawn.dispose();
            strands.mesh.geometry.dispose();
            (strands.mesh.material as { dispose: () => void }).dispose();
          },
        };
      }
      const band = new TorusGeometry(1, 0.16, 6, 18);
      const up = new Vector3(0, 0, 1);
      const q = new Quaternion();
      return rebuilt(([c]) => {
        const g = new Group();
        g.add(profiledTube(c!, TAIL_RADIUS, tailProfile, fur, 72, 10));
        if (!jewelled) {
          // Drawn solid: the root closed against the skin.
          g.add(part(new SphereGeometry(TAIL_RADIUS, 12, 8), fur, c![0]!));
          return [g];
        }
        // Gold bands along it, a cap at the root and a jewelled finial at the tip.
        const marks = spaced(c!, 0.11);
        marks.forEach(({ at, tangent }, i) => {
          if (i === 0 || i === marks.length - 1) return;
          const u = i / (marks.length - 1);
          if (u > TUFT) return;
          const r = TAIL_RADIUS * tailProfile(u) + 0.002;
          const ring = part(band, M.gold, [at.x, at.y, at.z]);
          ring.quaternion.copy(q.setFromUnitVectors(up, tangent));
          ring.scale.setScalar(r);
          g.add(ring);
        });
        g.add(part(new SphereGeometry(TAIL_RADIUS * 1.15, 12, 8), M.gold, c![0]!, [0, 0, 0], [1, 0.7, 1]));
        // A gold band where the tuft begins, set with a ruby.
        const tuft = marks[Math.min(marks.length - 1, Math.round(TUFT * (marks.length - 1)))]!;
        const collar = part(band, M.gold, [tuft.at.x, tuft.at.y, tuft.at.z]);
        collar.quaternion.copy(q.setFromUnitVectors(up, tuft.tangent));
        collar.scale.set(TAIL_RADIUS * 0.6, TAIL_RADIUS * 0.6, TAIL_RADIUS * 1.6);
        g.add(collar);
        const side = new Vector3(0, 1, 0).cross(tuft.tangent).normalize().multiplyScalar(TAIL_RADIUS * 0.62);
        g.add(part(new SphereGeometry(TAIL_RADIUS * 0.22, 10, 8), M.ruby, [tuft.at.x + side.x, tuft.at.y + side.y, tuft.at.z + side.z]));
        return [g];
      }, plan);
    },
  };
}
/** The tail's own colour (a tawny brown) when none is set. */
export const TAIL_COLOUR = '#8a5a2b';

export const SOFT_DEFS: Record<string, SoftDef> = {
  'vanara-tail': tail(false),
  'tail-ornament': tail(true),
  ...Object.fromEntries(GARLAND_KINDS.map((k) => [k, garland(k)])),
  ...Object.fromEntries(Object.values(HAIR_STYLES).map((s) => [s.id, hair(s)])),
  pasha,
  damaru,
  'japa-mala': japaMala,
  'held-garland': heldGarland,
  'haar-layered': haarLayered,
  ...FACIAL_HAIR_SOFT,
};

/** The builder key of a catalogue source (`procedural:<key>`). */
export const softKey = (source: string | undefined) => (source?.startsWith('procedural:') ? source.slice(11) : '');
