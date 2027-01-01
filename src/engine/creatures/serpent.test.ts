import { Quaternion, Vector3, type SkinnedMesh } from 'three';
import { describe, expect, it } from 'vitest';
import { CREATURE_POSES, creatureStartPose } from '../../data/presets/creaturePoses';
import { mirrorPose } from '../../features/posing/poseOps';
import type { Pose } from '../../types/pose';
import { getJointFrame, jointRotationToQuaternion, jointSquash, quaternionToJointRotation } from '../rigging/jointFrames';
import { getCreatureBody } from './creatureJoints';
import { CREATURE_LOOKS } from './creatureLooks';
import { createCreature } from './creatureModel';
import { buildBones } from './creatureRig';
import { serpentData } from './serpentBuild';
import { byArc, layChain, line, serpentChains } from './serpentPose';
import { COBRA, rootArc, serpentBones, serpentFrames, serpentRadius, BELLY } from './serpentRig';

/**
 * The serpent rig (Roadmap 2, Phase 16, task 1): the chain, the skin with its
 * hood, the scales' and mark's coordinates, the hood's fold, and poses made
 * from curves.
 */

const body = getCreatureBody('cobra')!;
const data = serpentData(COBRA, 0.004);

/** Bones posed (no skin): the world position of each bone's head. */
function posed(pose: Pose) {
  const { bones, byId } = buildBones(body.bones);
  for (const d of body.bones) {
    if (!d.parent) continue;
    const r = pose[`cobra.${d.id}`];
    if (r) jointRotationToQuaternion(`cobra.${d.id}`, r, byId.get(d.id)!.quaternion);
  }
  bones[0]!.updateMatrixWorld(true);
  return { byId, at: (id: string) => byId.get(id)!.getWorldPosition(new Vector3()) };
}

const preset = (id: string) => CREATURE_POSES.find((p) => p.id === id)!.pose.joints;

describe('the cobra: its chain', () => {
  it('has a root at the neck’s base, a neck forward, a head and jaw, the hood’s two sides and a body back to the tail', () => {
    const ids = body.bones.map((b) => b.id);
    expect(ids[0]).toBe('root');
    expect(ids.filter((id) => id.startsWith('neck'))).toHaveLength(COBRA.neck);
    expect(ids.filter((id) => id.startsWith('body'))).toHaveLength(COBRA.body);
    for (const id of ['head', 'jaw', 'hood.L', 'hood.R']) expect(ids).toContain(id);
    // Every bone at rest lies on the centreline, raised so the belly rests on the ground.
    for (const b of serpentBones(COBRA)) {
      if (b.id.startsWith('hood') || b.id === 'jaw') continue;
      expect(b.radius, b.id).toBeGreaterThan(0);
      expect(b.head[1], b.id).toBeCloseTo(b.radius!, 6);
    }
    // The snout ahead (+Z), the tail's tip behind.
    const head = body.bones.find((b) => b.id === 'head')!;
    const last = body.bones.find((b) => b.id === `body${COBRA.body}`)!;
    expect(head.tail![2]).toBeCloseTo(rootArc(COBRA), 3);
    expect(last.tail![2]).toBeCloseTo(rootArc(COBRA) - COBRA.length, 3);
  });

  it('gives every joint a frame: the neck and body bend, swing and roll; the jaw opens; the hood folds', () => {
    const frames = serpentFrames(COBRA);
    for (const b of body.bones) if (b.parent) expect(getJointFrame(`cobra.${b.id}`), b.id).toBeDefined();
    expect(frames.jaw!.x.max).toBeGreaterThanOrEqual(30);
    expect(frames.hood!.z.squash).toBeGreaterThan(0);
    expect(frames.hood!.z.unit).toBe('%');
  });

  it('folds the hood by narrowing it, not by turning it: the fold is kept apart from the rotation', () => {
    const id = 'cobra.hood.L';
    expect(jointSquash(id, { x: 0, y: 0, z: 0 })).toBe(1);
    expect(jointSquash(id, { x: 0, y: 0, z: 100 })).toBeCloseTo(0.3, 6);
    expect(jointSquash(id, { x: 0, y: 0, z: 50 })).toBeCloseTo(0.65, 6);
    // Past its limit (constraints off) it folds no further.
    expect(jointSquash(id, { x: 0, y: 0, z: 180 })).toBeCloseTo(0.3, 6);
    const q = jointRotationToQuaternion(id, { x: 0, y: 0, z: 100 });
    expect(q.angleTo(new Quaternion())).toBeCloseTo(0, 6);
    // The gizmo (a rotation back to joint values) keeps the fold it was given.
    const back = quaternionToJointRotation(id, jointRotationToQuaternion(id, { x: 5, y: -4, z: 70 }), { x: 5, y: -4, z: 70 });
    expect(back).toEqual({ x: 5, y: -4, z: 70 });
    // Other joints are untouched.
    expect(jointSquash('cobra.neck3', { x: 30, y: 10, z: 5 })).toBe(1);
  });
});

describe('the cobra: its skin', () => {
  const count = data.body.position.length / 3;
  const p = data.body.position;

  it('is closed and wound outwards, its normals agreeing with its faces', () => {
    const idx = data.body.index;
    let volume = 0;
    let agree = 0;
    const a = new Vector3();
    const b = new Vector3();
    const c = new Vector3();
    const n = new Vector3();
    for (let t = 0; t < idx.length; t += 3) {
      a.fromArray(p, idx[t]! * 3);
      b.fromArray(p, idx[t + 1]! * 3);
      c.fromArray(p, idx[t + 2]! * 3);
      volume += a.dot(new Vector3().crossVectors(b, c)) / 6;
      const face = new Vector3().subVectors(b, a).cross(new Vector3().subVectors(c, a));
      n.fromArray(data.body.normal, idx[t]! * 3).add(new Vector3().fromArray(data.body.normal, idx[t + 1]! * 3)).add(new Vector3().fromArray(data.body.normal, idx[t + 2]! * 3));
      if (face.dot(n) > 0) agree++;
    }
    // A tube 1.6 m long, a few centimetres round: some hundreds of cubic centimetres.
    expect(volume).toBeGreaterThan(0.0005);
    expect(volume).toBeLessThan(0.01);
    expect(agree / (idx.length / 3)).toBeGreaterThan(0.99);
  });

  it('lies on the ground along its length, every vertex fully weighted, the hood’s sides on the hood’s bones', () => {
    let low = Infinity;
    const names = body.bones.map((b) => b.id);
    let hoodL = 0;
    let hoodR = 0;
    for (let v = 0; v < count; v++) {
      low = Math.min(low, p[v * 3 + 1]!);
      let sum = 0;
      for (let j = 0; j < 4; j++) {
        const w = data.body.skinWeight[v * 4 + j]!;
        sum += w;
        const bone = names[data.body.skinIndex[v * 4 + j]!];
        if (w > 0.9 && bone === 'hood.L') {
          hoodL++;
          expect(p[v * 3]!).toBeGreaterThan(0);
        }
        if (w > 0.9 && bone === 'hood.R') {
          hoodR++;
          expect(p[v * 3]!).toBeLessThan(0);
        }
      }
      expect(sum).toBeCloseTo(1, 4);
    }
    expect(Math.abs(low)).toBeLessThan(0.005);
    expect(hoodL).toBeGreaterThan(20);
    expect(hoodR).toBe(hoodL);
    expect(data.eyes).toHaveLength(2);
    expect(data.eyes.every((e) => e.bone === 'head')).toBe(true);
  });

  it('knows where each point lies for its scales and for the hood’s mark, only on the hood’s back', () => {
    expect(data.body.scales.length).toBe(count * 3);
    expect(data.body.marks.length).toBe(count * 3);
    let marked = 0;
    for (let v = 0; v < count; v++) {
      const [u, across, much] = [data.body.marks[v * 3]!, data.body.marks[v * 3 + 1]!, data.body.marks[v * 3 + 2]!];
      if (much <= 0) continue;
      marked++;
      expect(u).toBeGreaterThan(0);
      expect(u).toBeLessThan(1);
      expect(Math.abs(across)).toBeLessThanOrEqual(1.0001);
      // On the back: above the centreline.
      expect(data.body.scales[v * 3 + 2]!, 'not the belly').toBeLessThan(0.5);
    }
    expect(marked).toBeGreaterThan(50);
  });

  it('spreads its hood at rest and folds it to a third of the width, on its skin', () => {
    const look = CREATURE_LOOKS.cobra!;
    const m = createCreature(data, body.bones, look.coats[look.default]!);
    const skin = m.skinned[0] as SkinnedMesh;
    // The hood's widest ring, at rest.
    const hoodZ = rootArc(COBRA) - (COBRA.head + COBRA.hood.length * 0.42);
    const ring: number[] = [];
    for (let v = 0; v < count; v++) if (Math.abs(p[v * 3 + 2]! - hoodZ) < 0.006) ring.push(v);
    const width = () => {
      const q = new Vector3();
      let w = 0;
      for (const v of ring) w = Math.max(w, Math.abs(skin.getVertexPosition(v, q).x));
      return w;
    };
    m.setPose({});
    const spread = width();
    const r = serpentRadius(COBRA, COBRA.head + COBRA.hood.length * 0.42);
    expect(spread).toBeGreaterThan(r * COBRA.hood.width * 0.9);
    m.setPose({ 'cobra.hood.L': { x: 0, y: 0, z: 100 }, 'cobra.hood.R': { x: 0, y: 0, z: 100 } });
    const folded = width();
    expect(folded).toBeLessThan(spread * 0.6);
    expect(folded).toBeGreaterThan(r);
    m.dispose();
  });
});

describe('the cobra: poses made from curves', () => {
  it('measures a curve by its length', () => {
    const c = byArc((u) => [Math.cos(u), 0, Math.sin(u)], 0, Math.PI);
    const at = c(1);
    expect(at[0]).toBeCloseTo(Math.cos(1), 3);
    expect(at[2]).toBeCloseTo(Math.sin(1), 3);
    // Beyond its end it runs straight on.
    expect(c(Math.PI + 0.5)[0]).toBeCloseTo(-1, 2);
    expect(c(Math.PI + 0.5)[2]).toBeCloseTo(-0.5, 2);
  });

  it('lays a chain of bones along a curve: each bone’s head on it, its back kept up', () => {
    const chains = serpentChains(COBRA);
    const pose: Pose = {};
    // A half circle on the ground, turning to the left, descending as the rest chain does.
    const h = (s: number) => serpentRadius(COBRA, rootArc(COBRA) + s) * BELLY - serpentRadius(COBRA, rootArc(COBRA)) * BELLY;
    const arc = line.arc([0, 0, -1], [1, 0, 0], 0.3);
    layChain('cobra', chains.body, (s) => [arc(s)[0], h(s), arc(s)[2]], pose);
    const { at, byId } = posed(pose);
    const root = at('root');
    let s = 0;
    const bones = body.bones.filter((b) => b.id.startsWith('body'));
    for (let i = 0; i < bones.length; i++) {
      const want = arc(s);
      const got = at(bones[i]!.id).sub(root);
      expect(got.x, bones[i]!.id).toBeCloseTo(want[0], 2);
      expect(got.z, bones[i]!.id).toBeCloseTo(want[2], 2);
      // No roll: the bone's up stays up.
      const up = new Vector3(0, 1, 0).applyQuaternion(byId.get(bones[i]!.id)!.getWorldQuaternion(new Quaternion()));
      expect(up.y, bones[i]!.id).toBeGreaterThan(0.98);
      const next = bones[i + 1]?.head ?? bones[i]!.tail!;
      s += new Vector3(...next).sub(new Vector3(...bones[i]!.head)).length();
    }
  });

  it('has its poses: lying, coiled, reared with the hood spread, ready to strike; all within the joints’ limits', () => {
    const ids = CREATURE_POSES.filter((p) => p.body === 'cobra').map((p) => p.id);
    expect(ids).toEqual(['cobra-lying', 'cobra-coiled', 'cobra-reared', 'cobra-strike']);
    for (const id of ids)
      for (const [joint, r] of Object.entries(preset(id))) {
        const f = getJointFrame(joint);
        for (const a of ['x', 'y', 'z'] as const) {
          expect(r![a], `${id} ${joint}.${a}`).toBeGreaterThanOrEqual(f[a].min);
          expect(r![a], `${id} ${joint}.${a}`).toBeLessThanOrEqual(f[a].max);
        }
      }
  });

  it('lies on the ground when coiled, the hood folded; rears a third of its length, the head level and facing forward', () => {
    const coiled = posed(preset('cobra-coiled'));
    for (const b of body.bones) if (b.id.startsWith('body')) expect(Math.abs(coiled.at(b.id).y - b.radius!), b.id).toBeLessThan(0.002);
    expect(preset('cobra-coiled')['cobra.hood.L']!.z).toBe(100);
    const reared = posed(preset('cobra-reared'));
    const head = reared.at('head');
    expect(head.y).toBeGreaterThan(rootArc(COBRA) * 0.75);
    // The head level, pointing forward.
    const snout = new Vector3(0, 0, 1).applyQuaternion(reared.byId.get('head')!.getWorldQuaternion(new Quaternion()));
    expect(snout.z).toBeGreaterThan(0.95);
    // The hood spread.
    expect(preset('cobra-reared')['cobra.hood.L']).toBeUndefined();
  });

  it('mirrors like any pose: the lying curves reversed left for right', () => {
    const a = posed(preset('cobra-lying'));
    const b = posed(mirrorPose(preset('cobra-lying')));
    for (const id of ['body6', 'body12', 'body18', 'head']) {
      expect(b.at(id).x, id).toBeCloseTo(-a.at(id).x, 4);
      expect(b.at(id).y, id).toBeCloseTo(a.at(id).y, 4);
      expect(b.at(id).z, id).toBeCloseTo(a.at(id).z, 4);
    }
  });

  it('starts reared, on the floor, when a cobra is added; the animals on legs still start at rest', () => {
    const start = creatureStartPose('cobra');
    expect(start.joints).toEqual(preset('cobra-reared'));
    expect(start.hips[1]).toBeGreaterThanOrEqual(0);
    expect(creatureStartPose('horse')).toEqual({ joints: {}, hips: [0, 0, 0] });
  });
});
