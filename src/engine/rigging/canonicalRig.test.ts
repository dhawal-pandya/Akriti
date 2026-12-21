import { describe, expect, it } from 'vitest';
import { CANONICAL_JOINTS, CANONICAL_JOINT_MAP, isCanonicalJointId, mirrorJointId } from './canonicalRig';

describe('canonical rig', () => {
  it('has unique joint IDs', () => {
    const ids = CANONICAL_JOINTS.map((j) => j.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('defines the expected major joints, both sides, and 15 finger joints per hand', () => {
    for (const id of ['root', 'pelvis', 'spine1', 'spine2', 'spine3', 'neck', 'head']) {
      expect(isCanonicalJointId(id)).toBe(true);
    }
    for (const side of ['L', 'R']) {
      for (const base of ['clavicle', 'upperArm', 'forearm', 'hand', 'thigh', 'shin', 'foot', 'toes']) {
        expect(isCanonicalJointId(`${base}.${side}`)).toBe(true);
      }
      const fingers = CANONICAL_JOINTS.filter((j) => j.group === 'hand' && j.side === side);
      expect(fingers).toHaveLength(15);
    }
    expect(CANONICAL_JOINTS).toHaveLength(53);
  });

  it('forms a single tree rooted at "root" (every parent exists, no cycles)', () => {
    const roots = CANONICAL_JOINTS.filter((j) => j.parent === null);
    expect(roots.map((r) => r.id)).toEqual(['root']);
    for (const joint of CANONICAL_JOINTS) {
      const seen = new Set<string>();
      let cur: string | null = joint.id;
      while (cur) {
        expect(seen.has(cur), `cycle at ${cur}`).toBe(false);
        seen.add(cur);
        const def = CANONICAL_JOINT_MAP.get(cur);
        expect(def, `missing joint ${cur}`).toBeDefined();
        cur = def!.parent;
      }
      expect(seen.has('root')).toBe(true);
    }
  });

  it('gives sided joints parents on the same side or the centre', () => {
    for (const j of CANONICAL_JOINTS) {
      if (j.side === 'C' || !j.parent) continue;
      const parent = CANONICAL_JOINT_MAP.get(j.parent)!;
      expect([j.side, 'C']).toContain(parent.side);
    }
  });

  it('uses user-facing joint labels independent of source bone names', () => {
    expect(CANONICAL_JOINT_MAP.get('upperArm.L')?.label).toBe('Left shoulder');
    expect(CANONICAL_JOINT_MAP.get('forearm.R')?.label).toBe('Right elbow');
    expect(CANONICAL_JOINT_MAP.get('shin.L')?.label).toBe('Left knee');
    expect(CANONICAL_JOINT_MAP.get('pinky2.R')?.label).toBe('Right little finger (middle joint)');
  });

  it('mirrors joint IDs across sides and leaves centre joints alone', () => {
    expect(mirrorJointId('hand.L')).toBe('hand.R');
    expect(mirrorJointId('index3.R')).toBe('index3.L');
    expect(mirrorJointId('spine2')).toBe('spine2');
    for (const j of CANONICAL_JOINTS) expect(isCanonicalJointId(mirrorJointId(j.id))).toBe(true);
  });
});
