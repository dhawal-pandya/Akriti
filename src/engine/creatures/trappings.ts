import { ConeGeometry, CylinderGeometry, DoubleSide, Group, IcosahedronGeometry, LatheGeometry, Matrix4, MeshStandardMaterial, Quaternion, SphereGeometry, TorusGeometry, Vector2, Vector3, type BufferGeometry, type Skeleton } from 'three';
import { ASSET_MATERIALS as M } from '../attachments/assetKit';
import type { CreatureData } from './creatureBuild';
import type { CreatureBoneDef } from './creatureRig';
import { backCloth, cord, gridCloth, lifted, loopPath, Piece, resampleCount, sagLine, sectionCentre, skinLine, strap, surfaceOf, v3, type BodySurface, type P3, type SkinPoint, type Weights } from './creatureFit';

/**
 * A creature's trappings (Roadmap 2, Phase 14, task 5): the horse's bridle and
 * reins, saddle, chariot harness and plume; bells and a marigold garland for
 * any of them; the bull's back cloth and horn caps; the elephant's caparison
 * and head cloth. Each is cut to the species' own skin (creatureFit.ts) from
 * landmarks on its bones (the poll and the muzzle, the withers, the back, the
 * loins, the point of the shoulder, the elbow), so one builder dresses every
 * species it is offered for, and each piece is carried by the bones that carry
 * the skin under it.
 */

export interface TrappingContext {
  species: string;
  data: CreatureData;
  bones: readonly CreatureBoneDef[];
  skeleton: Skeleton;
  /** The cloth or leather's colour (null: the piece's own). */
  colour: string | null;
}

export interface BuiltTrapping {
  object: Group;
  dispose: () => void;
}

type Builder = (ctx: TrappingContext) => BuiltTrapping;

// ---- landmarks --------------------------------------------------------------------

interface Marks {
  surf: BodySurface;
  bone: (id: string) => CreatureBoneDef;
  head: (id: string) => P3;
  poll: P3;
  muzzle: P3;
  /** The head's length (poll to muzzle) and the creature's size against a horse's (1 for a horse). */
  headLength: number;
  size: number;
  /** Where the top of the back is, over a point along the spine (z). */
  top: (z: number) => SkinPoint;
  /** The middle of the head's section a fraction `t` of the way from poll to muzzle. */
  headCentre: (t: number) => P3;
  headAxis: P3;
  /** The base of the neck and the way the neck runs from there. */
  neckBase: P3;
  neckAxis: P3;
}

function marks(ctx: TrappingContext): Marks {
  const surf = surfaceOf(ctx.data.body);
  const byId = new Map(ctx.bones.map((b) => [b.id, b]));
  const bone = (id: string) => {
    const b = byId.get(id);
    if (!b) throw new Error(`${ctx.species} has no bone "${id}"`);
    return b;
  };
  const head = (id: string) => bone(id).head;
  const hb = bone('head');
  const poll = hb.head;
  const muzzle = hb.tail ?? hb.head;
  const headAxis = v3.unit(v3.sub(muzzle, poll));
  const headLength = v3.len(v3.sub(muzzle, poll));
  let height = 0;
  for (let i = 1; i < ctx.data.body.position.length; i += 3) height = Math.max(height, ctx.data.body.position[i]!);
  const size = height / 2.03;
  // Inside the head: from the poll's line, down toward the jaw (square to the head's length).
  const faceUp = v3.unit(v3.sub([0, 1, 0], v3.scale(headAxis, headAxis[1])));
  const headCentre = (t: number) => sectionCentre(surf, v3.sub(v3.lerp(poll, muzzle, t), v3.scale(faceUp, headLength * 0.18)), headAxis);
  const top = (z: number): SkinPoint => {
    const h = surf.raycast([0, height + 1, z], [0, -1, 0], height + 2);
    if (!h) throw new Error(`No back over z = ${z}`);
    return h;
  };
  const neckIds = ['neck1', 'neck'].filter((id) => byId.has(id));
  const nb = bone(neckIds[0]!);
  const nextNeck = ctx.bones.find((b) => b.parent === nb.id)!;
  const neckAxis = v3.unit(v3.sub(nextNeck.head, nb.head));
  return { surf, bone, head, poll, muzzle, headLength, size, top, headCentre, headAxis, neckBase: nb.head, neckAxis };
}

/**
 * A height for a cloth's hem below a point on the back: `above` of the way from the
 * belly's underside up to the back (0: the belly line itself).
 */
function hemAbove(m: Marks, top: P3, above: number): number {
  const under = m.surf.raycast([top[0], top[1] - 4 * m.size, top[2]], [0, 1, 0], 4 * m.size);
  const belly = under ? under.p[1] : top[1] - 0.8 * m.size;
  return belly + (top[1] - belly) * above;
}

// ---- parts --------------------------------------------------------------------------

/** A placement in rest space: at `p`, its +Y along `up`. */
function placed(p: P3, up: P3, scale = 1): Matrix4 {
  const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(...up).normalize());
  return new Matrix4().compose(new Vector3(...p), q, new Vector3(scale, scale, scale));
}

/** A placement in rest space: at `p`, its +Z along `axis` (a ring's, which lies across its +Z). */
function facing(p: P3, axis: P3): Matrix4 {
  const q = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), new Vector3(...axis).normalize());
  return new Matrix4().compose(new Vector3(...p), q, new Vector3(1, 1, 1));
}

/** A bell, mouth down, `r` across its mouth, hanging from its top at the origin. */
function bellGeometry(r: number): BufferGeometry {
  const prof = [
    [0, 0],
    [0.35, -0.02],
    [0.45, -0.25],
    [0.55, -0.6],
    [0.8, -0.9],
    [1, -1],
    [0.92, -1.02],
  ].map(([x, y]) => new Vector2(x! * r, y! * r * 1.3));
  return new LatheGeometry(prof, 14);
}

/**
 * A tassel hanging from a hem point: a gold cap and a cone of thread. Where
 * the hem lies on the skin it hangs down along it, just off it.
 */
function tassel(piece: Piece, gold: Piece, at: SkinPoint, length: number): void {
  const down: P3 = [0, -1, 0];
  const along = v3.sub(down, v3.scale(at.n, v3.dot(down, at.n)));
  const dir = v3.len(along) > 0.3 ? v3.unit(along) : down;
  const p = v3.add(at.p, v3.scale(at.n, length * 0.22));
  gold.rigid(new SphereGeometry(length * 0.18, 8, 6), placed(p, [0, 1, 0]), at.w);
  piece.rigid(new ConeGeometry(length * 0.22, length, 8, 1, true), placed(v3.add(p, v3.scale(dir, length * 0.55)), v3.scale(dir, -1)), at.w);
}

/** A gold disc lying on the skin (or cloth) at a point, facing out. */
function disc(gold: Piece, at: SkinPoint, r: number, lift = 0.002): void {
  gold.rigid(new CylinderGeometry(r, r, r * 0.15, 16), placed(v3.add(at.p, v3.scale(at.n, lift)), at.n), at.w);
}

interface Mats {
  primary: MeshStandardMaterial;
  border: MeshStandardMaterial;
  dispose: () => void;
}

/** The piece's own materials: its cloth or leather (coloured), and a border woven in gold thread. */
function materials(colour: string, roughness: number, border = '#c99a3c'): Mats {
  const primary = new MeshStandardMaterial({ color: colour, roughness, side: DoubleSide });
  primary.name = 'trapping';
  const edge = new MeshStandardMaterial({ color: border, roughness: 0.45, metalness: 0.6, side: DoubleSide });
  edge.name = 'trapping-border';
  return { primary, border: edge, dispose: () => (primary.dispose(), edge.dispose()) };
}

/** Pieces as meshes on the skeleton, in one group. */
function assemble(ctx: TrappingContext, mats: Mats, parts: ReadonlyArray<readonly [Piece, MeshStandardMaterial | 'gold' | 'leather' | 'rope']>): BuiltTrapping {
  const object = new Group();
  for (const [piece, m] of parts) {
    if (piece.empty) continue;
    const material = m === 'gold' ? M.gold : m === 'leather' ? M.leather : m === 'rope' ? M.rope : m;
    object.add(piece.mesh(material, ctx.skeleton, m === 'gold' ? 'trapping-gold' : 'trapping'));
  }
  return {
    object,
    dispose: () => {
      object.traverse((o) => (o as { geometry?: BufferGeometry }).geometry?.dispose());
      mats.dispose();
    },
  };
}

// ---- the horse -----------------------------------------------------------------------

/** The bridle: crownpiece and throatlatch, browband, noseband, cheekpieces, the bit's rings, and the reins to the withers. */
const bridle: Builder = (ctx) => {
  const m = marks(ctx);
  const mats = materials(ctx.colour ?? '#4a2a17', 0.7);
  const leather = new Piece();
  const gold = new Piece();
  const w = 0.026 * m.size;
  const loopAt = (t: number, from = -180, to = 180) => loopPath(m.surf, m.headCentre(t), m.headAxis, from, to);
  // The crownpiece and throatlatch: over the poll and under the throat, its plane halfway between the head's
  // and the neck's (square to the head alone, it would run down inside the neck).
  const neckUp = v3.unit(v3.sub(m.poll, m.neckBase));
  const throatAxis = v3.unit(v3.add(m.headAxis, neckUp));
  strap(leather, m.surf, loopPath(m.surf, sectionCentre(m.surf, m.headCentre(0.06), throatAxis), throatAxis), w, 0.004, 0.004, true);
  strap(leather, m.surf, loopAt(0.15, -70, 70), w * 0.8);
  strap(leather, m.surf, loopAt(0.64), w * 1.1, 0.004, 0.004, true);
  // Cheekpieces: down each side of the face, from the crownpiece to the noseband.
  const sidePoint = (t: number, deg: number) => loopAt(t, deg - 1, deg + 1)[0]!;
  for (const s of [90, -90]) strap(leather, m.surf, skinLine(m.surf, sidePoint(0.05, s).p, sidePoint(0.64, s).p), w);
  // A gold boss where each cheekpiece meets the noseband, and on the browband's middle.
  for (const s of [90, -90]) disc(gold, sidePoint(0.64, s), w * 0.7, 0.01);
  disc(gold, sidePoint(0.15, 0), w * 0.9, 0.009);
  // The bit's rings at the corners of the mouth, and the reins from them up the neck to the withers.
  const withers = m.top(m.head('spine3')[2] + 0.12 * m.size);
  for (const s of [100, -100]) {
    const at = sidePoint(0.86, s);
    const ring = v3.add(at.p, v3.scale(at.n, 0.012));
    gold.rigid(new TorusGeometry(0.026 * m.size, 0.0045, 6, 20), facing(ring, at.n), at.w);
    // Back along the jaw to the throat's side, then up the neck's side to the withers, lying on it.
    const throat = sidePoint(0.1, Math.sign(s) * 120);
    const neckSide = loopPath(m.surf, sectionCentre(m.surf, v3.lerp(m.neckBase, m.head('head'), 0.5), m.neckAxis), m.neckAxis, Math.sign(s) * 60, Math.sign(s) * 60 + 1)[0]!;
    const path = [...skinLine(m.surf, at.p, throat.p, 0.02), ...skinLine(m.surf, throat.p, neckSide.p, 0.02).slice(1), ...skinLine(m.surf, neckSide.p, withers.p, 0.02).slice(1)];
    cord(leather, [{ ...at, p: ring }, ...lifted(path.slice(1), 0.016)], 0.006, 6);
  }
  return assemble(ctx, mats, [
    [leather, mats.primary],
    [gold, 'gold'],
  ]);
};

/** The saddle: a quilted cloth bordered in gold, a padded leather seat with a raised front and back, girth and breastplate, and stirrups. */
const saddle: Builder = (ctx) => {
  const m = marks(ctx);
  const mats = materials(ctx.colour ?? '#8e1b1b', 0.8);
  const cloth = new Piece();
  const border = new Piece();
  const leather = new Piece();
  const gold = new Piece();
  const zWithers = m.head('spine3')[2];
  const zLoins = m.head('spine1')[2];
  const grid = backCloth(m.surf, m.top(zWithers - 0.02 * m.size).p, m.top(zLoins - 0.04 * m.size).p, 0.55 * m.size, { depth: 0.3 * m.size });
  gridCloth(cloth, border, grid, 2);
  // Tassels at the cloth's four lower corners.
  const last = grid[0]!.length - 1;
  for (const row of [grid[0]!, grid[grid.length - 1]!]) for (const c of [0, last]) tassel(border, gold, row[c]!, 0.08 * m.size);
  // The seat: a smaller, thicker pad, its front and back rolled up.
  const seat = backCloth(m.surf, m.top(zWithers - 0.1 * m.size).p, m.top(zLoins + 0.14 * m.size).p, 0.2 * m.size, { depth: 0.3 * m.size, lift: 0.03 });
  gridCloth(leather, null, seat, 0);
  for (const row of [seat[0]!, seat[seat.length - 1]!]) cord(leather, lifted(row.slice(2, -2), 0.02), 0.025 * m.size, 8);
  // The girth behind the elbows, over the cloth, and the breastplate across the chest.
  const zGirth = m.head('forearm.L')[2] - 0.13 * m.size;
  const girth = loopPath(m.surf, sectionCentre(m.surf, [0, m.top(zGirth).p[1] - 0.32 * m.size, zGirth], [0, 0, 1]), [0, 0, 1]);
  strap(leather, m.surf, girth, 0.05 * m.size, 0.02, 0.004, true);
  const yChest = m.head('upperArm.L')[1] + 0.04 * m.size;
  const chestCentre = sectionCentre(m.surf, [0, yChest, m.head('upperArm.L')[2] - 0.15 * m.size], [0, -1, 0]);
  strap(leather, m.surf, loopPath(m.surf, chestCentre, [0, -1, 0], -75, 75), 0.035 * m.size, 0.006);
  disc(gold, loopPath(m.surf, chestCentre, [0, -1, 0], -1, 1)[0]!, 0.035 * m.size, 0.012);
  // Stirrups: a leather from each side of the seat down over the cloth, an iron hanging at its foot.
  const row = grid[Math.floor(grid.length / 2)]!;
  const middle = Math.floor(row.length / 2);
  for (const s of [1, -1]) {
    const down = (s > 0 ? row.slice(middle) : row.slice(0, middle + 1).reverse()).filter((pt) => pt.p[1] <= seat[0]![0]!.p[1] + 0.05);
    const leatherPath = lifted(down.slice(Math.floor(down.length * 0.35)), 0.012);
    if (leatherPath.length < 2) continue;
    cord(leather, leatherPath, 0.008, 4);
    const end = leatherPath[leatherPath.length - 1]!;
    // The iron hangs below its leather turned flat to the side, as a stirrup does with no foot in it.
    const out: P3 = v3.unit([end.n[0], 0, end.n[2]]);
    const r = 0.045 * m.size;
    gold.rigid(new TorusGeometry(r, 0.006, 6, 16), facing(v3.add(end.p, v3.add(v3.scale(out, 0.012), [0, -r, 0])), out), end.w);
  }
  return assemble(ctx, mats, [
    [cloth, mats.primary],
    [border, mats.border],
    [leather, 'leather'],
    [gold, 'gold'],
  ]);
};

/**
 * The chariot harness: a padded breast collar, traces along the flanks to
 * beyond the hindquarters (where a chariot's swingletree takes them), a
 * bellyband with a back pad and its rein rings, and a yoke saddle on the
 * withers for the chariot's yoke (the chariot comes with Phase 15.7).
 */
const harness: Builder = (ctx) => {
  const m = marks(ctx);
  const mats = materials(ctx.colour ?? '#7a1f14', 0.72);
  const pad = new Piece();
  const leather = new Piece();
  const gold = new Piece();
  const wood = new Piece();
  const y = m.head('upperArm.L')[1] + 0.02 * m.size;
  const centre = sectionCentre(m.surf, [0, y, m.head('upperArm.L')[2] - 0.2 * m.size], [0, -1, 0]);
  strap(pad, m.surf, loopPath(m.surf, centre, [0, -1, 0], -100, 100), 0.07 * m.size, 0.006, 0.012);
  // Traces: from the collar's ends back along the flanks, standing off them, then straight back.
  for (const s of [1, -1]) {
    const side = lifted(loopPath(m.surf, centre, [0, -1, 0], s * 100, s * 172, 0.03), 0.05 * m.size);
    const end = side[side.length - 1]!;
    const back = [1, 2, 3, 4, 5, 6].map((k) => ({ ...end, p: [end.p[0] + s * 0.01 * k, end.p[1] - 0.015 * k, end.p[2] - 0.12 * m.size * k] as P3 }));
    cord(leather, [...side, ...back], 0.012 * m.size, 6);
    gold.rigid(new TorusGeometry(0.02 * m.size, 0.004, 6, 14), facing(back[back.length - 1]!.p, [1, 0, 0]), end.w);
  }
  // The bellyband and the pad on the back, two gold rings standing up on it for the reins.
  const zBand = m.head('forearm.L')[2] - 0.15 * m.size;
  const band = loopPath(m.surf, sectionCentre(m.surf, [0, m.top(zBand).p[1] - 0.32 * m.size, zBand], [0, 0, 1]), [0, 0, 1]);
  strap(leather, m.surf, band, 0.06 * m.size, 0.006, 0.005, true);
  const back = backCloth(m.surf, m.top(zBand + 0.09 * m.size).p, m.top(zBand - 0.09 * m.size).p, 0.24 * m.size, { depth: 0.3 * m.size, lift: 0.012, step: 0.02 });
  gridCloth(pad, null, back, 0);
  const crest = back[Math.floor(back.length / 2)]!;
  const mid = Math.floor(crest.length / 2);
  for (const c of [mid - 3, mid + 3]) {
    const at = crest[c]!;
    gold.rigid(new TorusGeometry(0.022 * m.size, 0.005, 6, 14), facing(v3.add(at.p, v3.scale(at.n, 0.03)), [0, 0, 1]), at.w);
  }
  // The yoke saddle: a gilded wooden arch over the base of the neck, its feet on either side.
  const zYoke = m.head('spine3')[2] + 0.2 * m.size;
  const arch = lifted(loopPath(m.surf, sectionCentre(m.surf, [0, m.top(zYoke).p[1] - 0.22 * m.size, zYoke], [0, 0, 1]), [0, 0, 1], -55, 55, 0.02), 0.035);
  cord(wood, arch, 0.022 * m.size, 8);
  for (const end of [arch[0]!, arch[arch.length - 1]!]) gold.rigid(new SphereGeometry(0.03 * m.size, 10, 8), placed(end.p, [0, 1, 0]), end.w);
  return assemble(ctx, mats, [
    [pad, mats.primary],
    [leather, 'leather'],
    [wood, mats.border],
    [gold, 'gold'],
  ]);
};

/** A plume (kalgi) on the poll in a gold socket, and a jewelled medallion on the forehead: a royal horse's. */
const plume: Builder = (ctx) => {
  const m = marks(ctx);
  const mats = materials(ctx.colour ?? '#f2efe6', 0.6);
  const feather = new Piece();
  const gold = new Piece();
  const crown = loopPath(m.surf, m.headCentre(0.03), m.headAxis, -1, 1)[0]!;
  const socket = v3.add(crown.p, v3.scale(crown.n, 0.015));
  gold.rigid(new CylinderGeometry(0.018 * m.size, 0.012 * m.size, 0.05 * m.size, 12), placed(v3.add(socket, [0, 0.02 * m.size, 0]), [0, 1, 0]), crown.w);
  // Seven feathers fanned up and arching back.
  for (let k = -3; k <= 3; k++) {
    const dir = v3.unit([k * 0.12, 1, -0.25 - Math.abs(k) * 0.05]);
    const base = v3.add(socket, [0, 0.045 * m.size, 0]);
    const g = new SphereGeometry(1, 10, 8);
    const place = placed(v3.add(base, v3.scale(dir, 0.13 * m.size)), dir).multiply(new Matrix4().makeScale(0.025 * m.size, 0.14 * m.size, 0.008 * m.size));
    feather.rigid(g, place, crown.w);
  }
  const brow = loopPath(m.surf, m.headCentre(0.3), m.headAxis, -1, 1)[0]!;
  disc(gold, brow, 0.035 * m.size, 0.005);
  gold.rigid(new SphereGeometry(0.012 * m.size, 10, 8), placed(v3.add(brow.p, v3.scale(brow.n, 0.012)), brow.n), brow.w);
  return assemble(ctx, mats, [
    [feather, mats.primary],
    [gold, 'gold'],
  ]);
};

// ---- any of them ---------------------------------------------------------------------

/** The neck's band round its base, `along` of the way up the neck. */
function neckBand(m: Marks, along: number): { centre: P3; axis: P3 } {
  const at = v3.add(m.neckBase, v3.scale(m.neckAxis, along * m.size));
  return { centre: sectionCentre(m.surf, at, m.neckAxis), axis: m.neckAxis };
}

/** Bells on a cloth band round the base of the neck, a great bell under the throat. */
const neckBells: Builder = (ctx) => {
  const m = marks(ctx);
  const mats = materials(ctx.colour ?? '#a3241c', 0.75);
  const band = new Piece();
  const gold = new Piece();
  const { centre, axis } = neckBand(m, 0.16);
  const loop = loopPath(m.surf, centre, axis);
  strap(band, m.surf, loop, 0.05 * m.size, 0.006, 0.005, true);
  // Small bells along the band's lower half, a large one at its foot: those that hang free of the body.
  const lower = loopPath(m.surf, centre, axis, 115, 245, 0.07 * m.size);
  const clear = (p: P3, r: number) => {
    const h = m.surf.closest(p, r * 3);
    return !h || v3.dot(v3.sub(p, h.p), h.n) > r * 1.1;
  };
  lower.forEach((at, k) => {
    const middle = k === Math.floor(lower.length / 2);
    const r = (middle ? 0.05 : 0.022) * m.size;
    const hang = v3.add(at.p, v3.add(v3.scale(at.n, 0.012 + r), [0, -(middle ? 0.04 : 0.012) * m.size, 0]));
    if (!clear(v3.add(hang, [0, -r * 1.2, 0]), r) || !clear(hang, r * 0.5)) return;
    if (middle) cord(gold, [
      { ...at, p: v3.add(at.p, v3.scale(at.n, 0.012)) },
      { ...at, p: hang },
    ], 0.004, 4);
    gold.rigid(bellGeometry(r), placed(hang, [0, 1, 0]), at.w);
    gold.rigid(new SphereGeometry(r * 0.3, 8, 6), placed(v3.add(hang, [0, -r * 1.2, 0]), [0, 1, 0]), at.w);
  });
  return assemble(ctx, mats, [
    [band, mats.primary],
    [gold, 'gold'],
  ]);
};

/** A garland of marigolds round the neck, hanging in a loop before the chest. */
const garland: Builder = (ctx) => {
  const m = marks(ctx);
  const mats = materials(ctx.colour ?? '#f08a1c', 0.65, '#f4c430');
  const orange = new Piece();
  const yellow = new Piece();
  const thread = new Piece();
  const { centre, axis } = neckBand(m, 0.3);
  const up = lifted(loopPath(m.surf, centre, axis, -100, 100, 0.03), 0.03 * m.size);
  // The loop before the chest: from one side of the neck down and round to the other, kept off the skin.
  const a = up[up.length - 1]!, b = up[0]!;
  const low = sagLine(a, b, 0.32 * m.size, 0.03).map((pt) => {
    const h = m.surf.closest(pt.p, 0.08);
    if (!h || v3.dot(v3.sub(pt.p, h.p), h.n) > 0.035 * m.size) return pt;
    return { ...pt, p: v3.add(h.p, v3.scale(h.n, 0.035 * m.size)) };
  });
  const path = [...up, ...low.slice(1, -1)];
  cord(thread, [...path, path[0]!], 0.006, 5);
  const flower = new IcosahedronGeometry(0.024 * m.size, 1);
  path.forEach((pt, k) => (k % 2 ? yellow : orange).rigid(flower, placed(pt.p, [0, 1, 0]), pt.w));
  return assemble(ctx, mats, [
    [orange, mats.primary],
    [yellow, mats.border],
    [thread, 'rope'],
  ]);
};

// ---- the bull and the buffalo ----------------------------------------------------------

/** A back cloth (jhool) behind the hump: bright cloth bordered in gold, tassels along its hem. */
const backCloth_: Builder = (ctx) => {
  const m = marks(ctx);
  const mats = materials(ctx.colour ?? '#1f5fa8', 0.8);
  const cloth = new Piece();
  const border = new Piece();
  const gold = new Piece();
  // From behind the hump to the croup, its hems a hand above the belly line.
  const front = m.top(m.head('spine3')[2] - 0.06 * m.size).p;
  const rear = m.top((m.head('spine1')[2] + m.head('pelvis')[2]) / 2).p;
  const grid = backCloth(m.surf, front, rear, 0.5 * m.size, { depth: 0.32 * m.size, hem: (top) => hemAbove(m, top, 0.22) });
  gridCloth(cloth, border, grid, 2);
  // Tassels along both hems; gold discs on the cloth.
  const C = grid[0]!.length;
  for (let r = 0; r < grid.length; r += 3) for (const c of [0, C - 1]) tassel(border, gold, grid[r]![c]!, 0.07 * m.size);
  for (let r = 4; r < grid.length - 4; r += 5) for (let c = 6; c < C - 6; c += 6) disc(gold, grid[r]![c]!, 0.025 * m.size, 0.003);
  return assemble(ctx, mats, [
    [cloth, mats.primary],
    [border, mats.border],
    [gold, 'gold'],
  ]);
};

/** Brass caps on the tips of the horns, a knob on each. */
const hornCaps: Builder = (ctx) => {
  const m = marks(ctx);
  const mats = materials('#c08a3e', 0.4);
  const gold = new Piece();
  for (const part of ctx.data.parts.filter((p) => p.kind === 'horn')) {
    const pos = part.position;
    for (const s of [1, -1]) {
      // The tip: the point of this side's horn farthest from the poll.
      let tip = -1;
      let far = 0;
      for (let v = 0; v < pos.length / 3; v++) {
        if (Math.sign(pos[v * 3]!) !== s) continue;
        const d = v3.len(v3.sub([pos[v * 3]!, pos[v * 3 + 1]!, pos[v * 3 + 2]!], m.poll));
        if (d > far) [far, tip] = [d, v];
      }
      if (tip < 0) continue;
      const tp: P3 = [pos[tip * 3]!, pos[tip * 3 + 1]!, pos[tip * 3 + 2]!];
      // The horn's way at its tip: from the middle of the last few centimetres to the tip.
      const near: P3[] = [];
      for (let v = 0; v < pos.length / 3; v++) {
        const p: P3 = [pos[v * 3]!, pos[v * 3 + 1]!, pos[v * 3 + 2]!];
        if (Math.sign(p[0]) === s && v3.len(v3.sub(p, tp)) < 0.09 * m.size) near.push(p);
      }
      const mid = v3.scale(near.reduce((a, b) => v3.add(a, b), [0, 0, 0] as P3), 1 / near.length);
      const dir = v3.unit(v3.sub(tp, mid));
      const w: Weights = { i: [part.skinIndex[tip * 4]!, part.skinIndex[tip * 4 + 1]!, part.skinIndex[tip * 4 + 2]!, part.skinIndex[tip * 4 + 3]!], w: [part.skinWeight[tip * 4]!, part.skinWeight[tip * 4 + 1]!, part.skinWeight[tip * 4 + 2]!, part.skinWeight[tip * 4 + 3]!] };
      const len = 0.07 * m.size;
      gold.rigid(new ConeGeometry(0.024 * m.size, len, 14), placed(v3.sub(tp, v3.scale(dir, len * 0.3)), dir), w);
      gold.rigid(new SphereGeometry(0.014 * m.size, 10, 8), placed(v3.add(tp, v3.scale(dir, len * 0.25)), dir), w);
    }
  }
  return assemble(ctx, mats, [[gold, 'gold']]);
};

// ---- the elephant ------------------------------------------------------------------------

/** The caparison (jhool): a great cloth over the back down to the knees, a broad gold border, gold roundels, tassels along the hem, a girth rope. */
const caparison: Builder = (ctx) => {
  const m = marks(ctx);
  const mats = materials(ctx.colour ?? '#8e1b1b', 0.82);
  const cloth = new Piece();
  const border = new Piece();
  const gold = new Piece();
  const rope = new Piece();
  const front = m.top(m.head('spine3')[2] + 0.15 * m.size).p;
  const rear = m.top(m.head('spine1')[2] - 0.18 * m.size).p;
  // Down the flanks to just above the belly line, where the legs leave it free.
  const grid = backCloth(m.surf, front, rear, 1.25 * m.size / 1.5, { depth: 0.6 * m.size / 1.5, step: 0.04, hem: (top) => hemAbove(m, top, 0.1) });
  gridCloth(cloth, border, grid, 3);
  const C = grid[0]!.length;
  for (let r = 0; r < grid.length; r += 2) for (const c of [0, C - 1]) tassel(border, gold, grid[r]![c]!, 0.09);
  for (let r = 5; r < grid.length - 5; r += 4) for (let c = 7; c < C - 7; c += 5) disc(gold, grid[r]![c]!, 0.045, 0.004);
  const z = (front[2] + rear[2]) / 2;
  const girth = loopPath(m.surf, sectionCentre(m.surf, [0, m.top(z).p[1] - 0.7, z], [0, 0, 1]), [0, 0, 1]);
  cord(rope, lifted(girth, 0.03), 0.022, 8, true);
  return assemble(ctx, mats, [
    [cloth, mats.primary],
    [border, mats.border],
    [gold, 'gold'],
    [rope, 'rope'],
  ]);
};

/** The head cloth (mukhapat): a panel over the forehead and down the trunk, bordered in gold, a medallion at its top, tassels at its foot. */
const headCloth: Builder = (ctx) => {
  const m = marks(ctx);
  const mats = materials(ctx.colour ?? '#8e1b1b', 0.8);
  const cloth = new Piece();
  const border = new Piece();
  const gold = new Piece();
  // Rows down the forehead (poll to muzzle), then down the trunk's first two bones.
  const centres: { c: P3; axis: P3; half: number }[] = [];
  for (let k = 0; k <= 10; k++) {
    const t = 0.12 + (k / 10) * 0.85;
    centres.push({ c: m.headCentre(t), axis: m.headAxis, half: 48 - k * 2 });
  }
  for (const id of ['trunk1', 'trunk2']) {
    const b = m.bone(id);
    const child = ctx.bones.find((c) => c.parent === id);
    const end = child?.head ?? b.tail ?? b.head;
    const axis = v3.unit(v3.sub(end, b.head));
    for (let k = 1; k <= 4; k++) centres.push({ c: sectionCentre(m.surf, v3.lerp(b.head, end, k / 4), axis), axis, half: 26 });
  }
  const rows = centres.map(({ c, axis, half }) => lifted(loopPath(m.surf, c, axis, -half, half, 0.02), 0.006));
  const cols = Math.max(...rows.map((r) => r.length));
  const grid = rows.map((r) => resampleCount(r, cols));
  gridCloth(cloth, border, grid, 2);
  const foot = grid[grid.length - 1]!;
  for (let c = 0; c < foot.length; c += 2) tassel(border, gold, foot[c]!, 0.07);
  disc(gold, grid[2]![Math.floor(cols / 2)]!, 0.08, 0.006);
  for (let r = 5; r < grid.length - 2; r += 3) disc(gold, grid[r]![Math.floor(cols / 2)]!, 0.04, 0.005);
  return assemble(ctx, mats, [
    [cloth, mats.primary],
    [border, mats.border],
    [gold, 'gold'],
  ]);
};

/** Builders by catalogue source key (`procedural:<key>`). */
export const TRAPPING_BUILDERS: Record<string, Builder> = {
  'horse-bridle': bridle,
  'horse-saddle': saddle,
  'horse-harness': harness,
  'horse-plume': plume,
  'neck-bells': neckBells,
  'creature-garland': garland,
  'back-cloth': backCloth_,
  'horn-caps': hornCaps,
  'elephant-caparison': caparison,
  'elephant-headcloth': headCloth,
};

/** Builds a trapping by its catalogue source on a creature, or null if there is no such builder. */
export function buildTrapping(source: string, ctx: TrappingContext): BuiltTrapping | null {
  const key = source.startsWith('procedural:') ? source.slice(11) : source;
  const builder = TRAPPING_BUILDERS[key];
  return builder ? builder(ctx) : null;
}

