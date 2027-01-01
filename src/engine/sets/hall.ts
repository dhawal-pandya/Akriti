import { BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, ExtrudeGeometry, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Shape, SphereGeometry, Vector3, type Material, type Object3D } from 'three';
import type { HallDef } from '../../data/sets/sets';
import { Batch } from '../attachments/propBuilders';

/**
 * A pillared hall round an open court (Roadmap 2, Phase 15.7): Janaka's at
 * Mithila, Dasharatha's at Ayodhya. Colonnades two rows deep stand behind the
 * figures and to either side (the front left open to the eye), on a raised
 * floor with steps down to the court, under a flat roof with curved eaves and a
 * parapet of little pavilions, a wall behind with its doorways. Built in the
 * backdrop's frame (turned with it): +Z towards the default camera, the court
 * round the origin. The sun's shadows reach only round the figures, so the
 * hall's inside is shaded in its colours (its floor, its inner pillars, its
 * wall, its ceiling): it takes the figures' shadows but casts none.
 */

/** A pillar in the plan: where it stands, which way its bracket runs (along the colonnade), how shaded (1 in the open, less inside). */
export interface HallPillar {
  x: number;
  z: number;
  along: 'x' | 'z';
  shade: number;
}

/** An axis-aligned box of the hall (its floor, a beam, a wall): from `min` to `max`. */
export interface HallBox {
  min: [number, number, number];
  max: [number, number, number];
}

export interface HallPlan {
  pillars: HallPillar[];
  /** The hall's raised floor: the back and the two sides. */
  floors: HallBox[];
  /** The colonnades' front edges (where the eaves, the parapet and the garlands run): from, to, facing the court (unit x, z). */
  fronts: { from: [number, number]; to: [number, number]; facing: [number, number] }[];
  /** The roof's top. */
  roof: number;
}

const round = (v: number) => Math.round(v * 1000) / 1000;

/** Where everything stands: the two rows of each colonnade, the floors under them, their front edges. */
export function hallPlan(h: HallDef): HallPlan {
  const inner = h.depth * 0.55;
  const pillars: HallPillar[] = [];
  // Behind: across the whole width, corners included, both rows.
  const span = h.width + inner;
  const nBack = Math.max(2, Math.round((2 * span) / h.spacing));
  for (let i = 0; i <= nBack; i++) {
    const x = round(-span + (2 * span * i) / nBack);
    pillars.push({ x, z: -h.back, along: 'x', shade: 1 });
    pillars.push({ x, z: round(-h.back - inner), along: 'x', shade: 0.72 });
  }
  // The sides: from the back's front row forward to their open ends.
  const nSide = Math.max(1, Math.round((h.front + h.back) / h.spacing));
  const step = (h.front + h.back) / nSide;
  for (const s of [-1, 1]) {
    for (let i = 1; i <= nSide; i++) {
      const z = round(-h.back + step * i);
      pillars.push({ x: s * h.width, z, along: 'z', shade: 1 });
      pillars.push({ x: round(s * (h.width + inner)), z, along: 'z', shade: 0.72 });
    }
  }
  const lip = 0.45;
  const floors: HallBox[] = [
    { min: [-(h.width + h.depth), 0, -(h.back + h.depth)], max: [h.width + h.depth, h.plinth, -h.back + lip] },
    { min: [-(h.width + h.depth), 0, -h.back + lip], max: [-h.width + lip, h.plinth, h.front + lip] },
    { min: [h.width - lip, 0, -h.back + lip], max: [h.width + h.depth, h.plinth, h.front + lip] },
  ];
  const fronts: HallPlan['fronts'] = [
    { from: [-(h.width + lip), -(h.back - lip)], to: [h.width + lip, -(h.back - lip)], facing: [0, 1] },
    { from: [-(h.width - lip), -(h.back - lip)], to: [-(h.width - lip), h.front + lip], facing: [1, 0] },
    { from: [h.width - lip, -(h.back - lip)], to: [h.width - lip, h.front + lip], facing: [-1, 0] },
  ];
  return { pillars, floors, fronts, roof: h.plinth + h.height + 0.42 + 0.26 };
}

const box = (b: HallBox): BoxGeometry => {
  const g = new BoxGeometry(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]);
  g.translate((b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2);
  return g;
};
const at = (x: number, y: number, z: number) => new Matrix4().makeTranslation(x, y, z);

/**
 * One pillar, its bracket along +X, from the hall's floor (y = 0) up to the
 * beam (`height`): a moulded base block, square and octagonal sections in
 * turn with bands between, a round shaft, a pot-shaped capital (*kalasha*)
 * under a square abacus, and a bracket (*potika*) with rolled ends.
 */
function pillarParts(height: number, stone: Material, trim: Material): Batch {
  const b = new Batch();
  b.add(new BoxGeometry(0.64, 0.34, 0.64), stone, at(0, 0.17, 0));
  b.add(new BoxGeometry(0.56, 0.12, 0.56), stone, at(0, 0.4, 0));
  b.add(new BoxGeometry(0.58, 0.04, 0.58), trim, at(0, 0.48, 0));
  b.add(new BoxGeometry(0.44, 0.62, 0.44), stone, at(0, 0.81, 0));
  b.add(new BoxGeometry(0.46, 0.05, 0.46), trim, at(0, 1.14, 0));
  b.add(new CylinderGeometry(0.2, 0.21, 0.5, 8).rotateY(Math.PI / 8), stone, at(0, 1.41, 0));
  b.add(new BoxGeometry(0.44, 0.05, 0.44), trim, at(0, 1.685, 0));
  b.add(new BoxGeometry(0.42, 0.46, 0.42), stone, at(0, 1.94, 0));
  b.add(new BoxGeometry(0.44, 0.05, 0.44), trim, at(0, 2.195, 0));
  const shaftTop = height - 0.86;
  b.add(new CylinderGeometry(0.17, 0.19, shaftTop - 2.22, 16), stone, at(0, (2.22 + shaftTop) / 2, 0));
  for (const y of [2.5, (2.22 + shaftTop) / 2, shaftTop - 0.1]) b.add(new CylinderGeometry(0.2, 0.2, 0.04, 16), trim, at(0, y, 0));
  // The capital: a pot swelling out and narrowing to a neck, under a square abacus.
  const pot: [number, number][] = [[0.17, 0], [0.24, 0.08], [0.27, 0.17], [0.24, 0.26], [0.15, 0.33], [0.13, 0.37], [0.21, 0.42], [0.21, 0.45]];
  b.add(potGeometry(pot), trim, at(0, shaftTop, 0));
  b.add(new BoxGeometry(0.62, 0.08, 0.62), stone, at(0, shaftTop + 0.49, 0));
  // The bracket along the beam, its ends rolled under.
  const by = height - 0.13;
  b.add(new BoxGeometry(1.3, 0.26, 0.4), stone, at(0, by, 0));
  for (const s of [-1, 1]) {
    b.add(new CylinderGeometry(0.11, 0.11, 0.4, 14).rotateX(Math.PI / 2), trim, at(s * 0.58, by - 0.13, 0));
    b.add(new SphereGeometry(0.06, 10, 8), trim, at(s * 0.58, by - 0.27, 0));
  }
  return b;
}

/** A turned profile (radius, height) as a closed surface of 16 sides. */
function potGeometry(profile: [number, number][]): BufferGeometry {
  const n = 16;
  const pos: number[] = [];
  for (const [r, y] of profile) for (let k = 0; k <= n; k++) pos.push(Math.cos((k / n) * Math.PI * 2) * r, y, Math.sin((k / n) * Math.PI * 2) * r);
  const index: number[] = [];
  for (let i = 0; i + 1 < profile.length; i++)
    for (let k = 0; k < n; k++) {
      const a = i * (n + 1) + k;
      index.push(a, a + n + 2, a + 1, a, a + n + 1, a + n + 2);
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** The eaves' profile (out from the beam, up), a curved overhang drooping to a lip. */
function eavesShape(): Shape {
  const s = new Shape();
  s.moveTo(0, 0);
  s.lineTo(0, 0.34);
  s.lineTo(0.18, 0.36);
  s.quadraticCurveTo(0.55, 0.32, 0.72, -0.08);
  s.lineTo(0.66, -0.14);
  s.quadraticCurveTo(0.42, 0.12, 0.06, 0.02);
  s.closePath();
  return s;
}

export interface HallMeshes {
  meshes: Object3D[];
  dispose(): void;
}

/** The hall as meshes: the pillars instanced, the rest one mesh a material. */
export function hallMeshes(h: HallDef, light: boolean): HallMeshes {
  const plan = hallPlan(h);
  const shade = (hex: string, k: number) => new Color(hex).multiplyScalar(k);
  const stone = new MeshStandardMaterial({ color: h.stone, roughness: 0.78, metalness: 0 });
  const trim = h.gilt ? new MeshStandardMaterial({ color: h.trim, roughness: 0.38, metalness: 1 }) : new MeshStandardMaterial({ color: h.trim, roughness: 0.8, metalness: 0 });
  const inside = new MeshStandardMaterial({ color: shade(h.stone, 0.66), roughness: 0.85, metalness: 0 });
  const ceiling = new MeshStandardMaterial({ color: shade(h.stone, 0.5), roughness: 0.9, metalness: 0 });
  const wall = new MeshStandardMaterial({ color: shade(h.wall, 0.7), roughness: 0.9, metalness: 0 });
  const dark = new MeshStandardMaterial({ color: '#241b15', roughness: 0.95, metalness: 0 });
  const flowers = new MeshStandardMaterial({ roughness: 0.8, metalness: 0 });
  const materials = [stone, trim, inside, ceiling, wall, dark, flowers];
  const meshes: Object3D[] = [];
  const geometries: BufferGeometry[] = [];
  const noPick = () => undefined;
  const lift = h.plinth;

  // The pillars: each part instanced at every pillar, those inside shaded.
  const parts = pillarParts(h.height, stone, trim).build();
  const turnZ = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2);
  for (const part of parts.children as Mesh[]) {
    const mesh = new InstancedMesh(part.geometry, part.material as Material, plan.pillars.length);
    plan.pillars.forEach((p, i) => {
      mesh.setMatrixAt(i, new Matrix4().compose(new Vector3(p.x, lift, p.z), p.along === 'x' ? new Quaternion() : turnZ, new Vector3(1, 1, 1)));
      mesh.setColorAt(i, new Color(p.shade, p.shade, p.shade));
    });
    mesh.name = 'akriti-set-hall';
    mesh.userData.label = 'Hall: pillars';
    mesh.receiveShadow = true;
    mesh.raycast = noPick;
    meshes.push(mesh);
    geometries.push(part.geometry);
  }

  const b = new Batch();
  const top = lift + h.height;
  const inner = h.depth * 0.55;
  // The floors: their tops shaded under the roof, their court-facing faces moulded, steps down at each middle.
  for (const f of plan.floors) b.add(box(f), inside);
  for (const e of plan.fronts) {
    const [fx, fz] = e.facing;
    const len = Math.hypot(e.to[0] - e.from[0], e.to[1] - e.from[1]);
    const mid = [(e.from[0] + e.to[0]) / 2, (e.from[1] + e.to[1]) / 2] as const;
    const alongX = fz !== 0;
    const sized = (hgt: number, d: number) => (alongX ? new BoxGeometry(len, hgt, d) : new BoxGeometry(d, hgt, len));
    // A cornice fillet at the top, a roll below it, a base moulding.
    b.add(sized(0.07, 0.12), stone, at(mid[0] + fx * 0.04, lift - 0.035, mid[1] + fz * 0.04));
    const roll = new CylinderGeometry(0.08, 0.08, len, 10);
    if (alongX) roll.rotateZ(Math.PI / 2);
    else roll.rotateX(Math.PI / 2);
    b.add(roll, trim, at(mid[0] + fx * 0.02, lift * 0.55, mid[1] + fz * 0.02));
    b.add(sized(0.1, 0.12), stone, at(mid[0] + fx * 0.04, 0.05, mid[1] + fz * 0.04));
    // Steps down to the court at the middle of each side.
    const steps = Math.max(2, Math.round(lift / 0.17));
    const rise = lift / steps;
    const cx = alongX ? 0 : mid[0];
    const cz = alongX ? mid[1] : (e.from[1] + e.to[1]) / 2 - 1;
    for (let k = 0; k < steps; k++) {
      const out = 0.36 * (steps - k);
      const g = alongX ? new BoxGeometry(3.2, rise, 0.36) : new BoxGeometry(0.36, rise, 3.2);
      b.add(g, stone, at(cx + fx * (out - 0.18), rise * (k + 0.5), cz + fz * (out - 0.18)));
    }
  }
  // The beams over each row of pillars, a gilt or dark band along their court faces.
  const beamY = top + 0.21;
  const span = h.width + inner;
  const backRows = [-h.back, -h.back - inner];
  for (const z of backRows) {
    b.add(new BoxGeometry(2 * span + 0.7, 0.42, 0.42), stone, at(0, beamY, z));
    b.add(new BoxGeometry(2 * span + 0.7, 0.06, 0.02), trim, at(0, beamY - 0.08, z + 0.22));
  }
  for (const s of [-1, 1])
    for (const x of [s * h.width, s * (h.width + inner)]) {
      const len = h.front + h.back + 0.35;
      b.add(new BoxGeometry(0.42, 0.42, len), stone, at(x, beamY, -h.back + len / 2));
      b.add(new BoxGeometry(0.02, 0.06, len), trim, at(x - s * 0.22, beamY - 0.08, -h.back + len / 2));
    }
  // The roof: a slab over the hall, its underside dark.
  const roofY = top + 0.42;
  const slab = 0.26;
  b.add(box({ min: [-(h.width + h.depth + 0.2), roofY, -(h.back + h.depth + 0.2)], max: [h.width + h.depth + 0.2, roofY + slab, -h.back + 0.5] }), ceiling);
  for (const s of [-1, 1]) {
    const x0 = s > 0 ? h.width - 0.5 : -(h.width + h.depth + 0.2);
    const x1 = s > 0 ? h.width + h.depth + 0.2 : -h.width + 0.5;
    b.add(box({ min: [x0, roofY, -h.back + 0.5], max: [x1, roofY + slab, h.front + 0.5] }), ceiling);
  }
  // The eaves along each front, curving out and down over the pillars.
  const eaves = eavesShape();
  for (const e of plan.fronts) {
    const [fx, fz] = e.facing;
    const len = Math.hypot(e.to[0] - e.from[0], e.to[1] - e.from[1]) + 0.9;
    const g = new ExtrudeGeometry(eaves, { depth: len, bevelEnabled: false, curveSegments: 8 });
    g.translate(0, 0, -len / 2);
    // The shape's +x is out over the court, its +y up, the extrusion along the front.
    const m = new Matrix4().makeBasis(new Vector3(fx, 0, fz), new Vector3(0, 1, 0), new Vector3(fz, 0, -fx));
    const edge = [(e.from[0] + e.to[0]) / 2 - fx * 0.35, (e.from[1] + e.to[1]) / 2 - fz * 0.35];
    b.add(g, stone, at(edge[0]!, roofY - 0.05, edge[1]!).multiply(m));
    // The parapet on the roof's edge: a low band, a little pavilion (*kuta*) over every other pillar, barrel-roofed ones (*shala*) between.
    const alongX = fz !== 0;
    const bandAt = (x: number, z: number) => at(x, roofY + slab + 0.14, z);
    b.add(alongX ? new BoxGeometry(len - 0.6, 0.28, 0.34) : new BoxGeometry(0.34, 0.28, len - 0.6), stone, bandAt(edge[0]!, edge[1]!));
    if (light) continue;
    const n = Math.round(len / (h.spacing / 2));
    for (let k = 1; k < n; k++) {
      const t = -len / 2 + 0.3 + ((len - 0.6) * k) / n;
      const x = alongX ? t : edge[0]!;
      const z = alongX ? edge[1]! : t;
      const base = roofY + slab + 0.28;
      if (k % 2) {
        b.add(new BoxGeometry(0.5, 0.42, 0.5), stone, at(x, base + 0.21, z));
        const dome = new SphereGeometry(0.31, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2);
        dome.scale(1, 0.85, 1);
        b.add(dome, stone, at(x, base + 0.42, z));
        b.add(new CylinderGeometry(0.02, 0.06, 0.2, 8), trim, at(x, base + 0.78, z));
      } else {
        b.add(alongX ? new BoxGeometry(0.9, 0.32, 0.4) : new BoxGeometry(0.4, 0.32, 0.9), stone, at(x, base + 0.16, z));
        const vault = new CylinderGeometry(0.2, 0.2, 0.9, 12, 1, false, 0, Math.PI);
        if (alongX) vault.rotateZ(Math.PI / 2);
        else vault.rotateX(Math.PI / 2).rotateY(Math.PI / 2);
        b.add(vault, stone, at(x, base + 0.32, z));
      }
    }
  }
  // The walls behind, a band along them, a doorway at each middle.
  const wallH = h.height + 0.42;
  const wt = 0.35;
  b.add(box({ min: [-(h.width + h.depth), lift, -(h.back + h.depth)], max: [h.width + h.depth, roofY, -(h.back + h.depth) + wt] }), wall);
  for (const s of [-1, 1]) {
    const x0 = s > 0 ? h.width + h.depth - wt : -(h.width + h.depth);
    b.add(box({ min: [x0, lift, -(h.back + h.depth)], max: [x0 + wt, roofY, h.front + 0.45] }), wall);
  }
  const doorH = Math.min(3.1, wallH - 0.8);
  const bz = -(h.back + h.depth) + wt + 0.005;
  b.add(new BoxGeometry(1.8, doorH, 0.01), dark, at(0, lift + doorH / 2, bz));
  for (const s of [-1, 1]) b.add(new BoxGeometry(0.14, doorH + 0.14, 0.05), trim, at(s * 0.97, lift + doorH / 2, bz + 0.02));
  b.add(new BoxGeometry(2.08, 0.16, 0.05), trim, at(0, lift + doorH + 0.07, bz + 0.02));
  for (const s of [-1, 1]) {
    const x = s * (h.width + h.depth - wt - 0.005);
    b.add(new BoxGeometry(0.01, doorH, 1.8), dark, at(x, lift + doorH / 2, (h.front - h.back) / 2));
    b.add(new BoxGeometry(0.05, 0.16, 2.08), trim, at(x - s * 0.02, lift + doorH + 0.07, (h.front - h.back) / 2));
  }
  b.add(new BoxGeometry(2 * (h.width + h.depth) - 2 * wt, 0.12, 0.03), trim, at(0, lift + 1.0, bz + 0.015));

  const built = b.build();
  for (const mesh of [...built.children] as Mesh[]) {
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.name = 'akriti-set-hall';
    mesh.userData.label = 'Hall';
    mesh.raycast = noPick;
    meshes.push(mesh);
    geometries.push(mesh.geometry);
  }

  // Garlands swagged from capital to capital along each front row, a tassel at each low point.
  if (h.garlands?.length && !light) {
    const spots: { p: Vector3; c: Color }[] = [];
    const colours = h.garlands.map((c) => new Color(c));
    const hang = (a: Vector3, c: Vector3) => {
      const n = Math.round(a.distanceTo(c) / 0.075);
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        const p = a.clone().lerp(c, t);
        p.y -= 0.55 * Math.sin(Math.PI * t);
        spots.push({ p, c: colours[k % 7 === 3 && colours.length > 1 ? 1 : 0]! });
      }
      const low = a.clone().lerp(c, 0.5);
      low.y -= 0.55;
      for (let k = 1; k <= 4; k++) spots.push({ p: low.clone().setY(low.y - k * 0.075), c: colours[colours.length - 1]! });
    };
    const front = plan.pillars.filter((p) => p.shade === 1);
    const y = top - 0.28;
    const rows: HallPillar[][] = [front.filter((p) => p.along === 'x').sort((p, q) => p.x - q.x), ...[-1, 1].map((s) => front.filter((p) => p.along === 'z' && Math.sign(p.x) === s).sort((p, q) => p.z - q.z))];
    for (const row of rows)
      for (let i = 0; i + 1 < row.length; i++) {
        const [p, q] = [row[i]!, row[i + 1]!];
        const dir = new Vector3(q.x - p.x, 0, q.z - p.z).normalize();
        hang(new Vector3(p.x, y, p.z).addScaledVector(dir, 0.3), new Vector3(q.x, y, q.z).addScaledVector(dir, -0.3));
      }
    const bloom = new SphereGeometry(0.042, 8, 6);
    const mesh = new InstancedMesh(bloom, flowers, spots.length);
    spots.forEach((s, i) => {
      mesh.setMatrixAt(i, at(s.p.x, s.p.y, s.p.z));
      mesh.setColorAt(i, s.c);
    });
    mesh.name = 'akriti-set-hall';
    mesh.userData.label = 'Hall: garlands';
    mesh.raycast = noPick;
    meshes.push(mesh);
    geometries.push(bloom);
  }

  return {
    meshes,
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const m of meshes) if (m instanceof InstancedMesh) m.dispose();
    },
  };
}
