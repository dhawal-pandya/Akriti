// @vitest-environment node
/**
 * Starter scenes (Phase 6.5): every template builds a valid project, opening
 * one never changes the template, and every contact between its figures is
 * made on the real meshes, as the app makes it when the scene opens (each
 * figure placed by its transform, body types applied).
 *
 * AKRITI_SCENE_REPORT=<file> writes how close each contact came.
 */
import { writeFileSync } from 'node:fs';
import { Group } from 'three';
import { describe, expect, it } from 'vitest';
import { SCENE_TEMPLATES, type SceneTemplate } from '../../data/scenes/sceneTemplates';
import { LINK_TOLERANCE, linkError, measureGoal, solveLink } from '../../engine/posing/figureLinks';
import { projectDocumentSchema, type ProjectDocument } from '../../persistence/schemas';
import { buildShapedLab, loadLab, type Lab } from '../../test/rigLab';
import { POSE_PRESET_MAP } from '../../data/presets/poses';
import { plainPose } from '../posing/poseOps';
import { sceneDocument, scenesFor } from './sceneDocument';

type FigureDoc = ProjectDocument['figures'][0];

describe('starter scenes', () => {
  it('have unique ids, poses that exist, and two to three figures at most', () => {
    expect(new Set(SCENE_TEMPLATES.map((t) => t.id)).size).toBe(SCENE_TEMPLATES.length);
    for (const t of SCENE_TEMPLATES) {
      expect(t.figures.length, t.id).toBeGreaterThan(0);
      expect(t.figures.length, t.id).toBeLessThanOrEqual(3);
      for (const f of t.figures) expect(POSE_PRESET_MAP.has(f.pose), `${t.id}: ${f.pose}`).toBe(true);
      for (const l of t.links ?? []) {
        expect(t.figures[l.from], t.id).toBeDefined();
        expect(t.figures[l.to], t.id).toBeDefined();
        expect(l.from, t.id).not.toBe(l.to);
      }
      if (t.kind === 'deity') expect(t.inspiredBy?.sources.length, `${t.id} names its sources`).toBeGreaterThan(0);
    }
  });

  it('each builds a valid project document', () => {
    for (const t of SCENE_TEMPLATES) {
      const doc = sceneDocument(t);
      const parsed = projectDocumentSchema.safeParse(doc);
      expect(parsed.success, `${t.id}: ${parsed.success ? '' : parsed.error.message}`).toBe(true);
      expect(doc.figures).toHaveLength(t.figures.length);
      expect(doc.scene.links).toHaveLength(t.links?.length ?? 0);
      expect(doc.name).toBe(t.name);
    }
  });

  it('opening a scene never changes its template, and every copy has its own ids', () => {
    for (const t of SCENE_TEMPLATES) {
      const before = structuredClone(t);
      const a = sceneDocument(t);
      const b = sceneDocument(t);
      expect(t).toEqual(before);
      expect(a.id).not.toBe(b.id);
      expect(a.figures.map((f) => f.id)).not.toEqual(b.figures.map((f) => f.id));
      // Editing one copy leaves the other (and the template) alone.
      a.figures[0]!.pose.joints['head'] = { x: 30, y: 0, z: 0 };
      expect(b.figures[0]!.pose.joints['head']).not.toEqual({ x: 30, y: 0, z: 0 });
      expect(t).toEqual(before);
      // Links point at this copy's figures.
      const ids = new Set(a.figures.map((f) => f.id));
      for (const l of a.scene.links) expect(ids.has(l.from) && ids.has(l.to)).toBe(true);
    }
  });

  it('holds the items its poses hold, and gives extra arms their items', () => {
    const duel = sceneDocument(SCENE_TEMPLATES.find((t) => t.id === 'duel.swords')!);
    expect(duel.figures[0]!.attachments.map((a) => a.assetId)).toContain('sword');
    expect(duel.figures[1]!.attachments.map((a) => a.assetId)).toEqual(expect.arrayContaining(['shield', 'sword']));
    const durga = sceneDocument(SCENE_TEMPLATES.find((t) => t.id === 'deity.durga-mahishasura')!);
    const goddess = durga.figures[0]!;
    expect(goddess.limbs).toHaveLength(6);
    for (const limb of goddess.limbs) expect(goddess.attachments.some((a) => a.target.limbId === limb.id)).toBe(true);
  });

  it('a phone is offered only single-figure scenes', () => {
    const phone = scenesFor(1, SCENE_TEMPLATES);
    expect(phone.length).toBeGreaterThanOrEqual(5);
    expect(phone.every((t) => t.figures.length === 1)).toBe(true);
    expect(scenesFor(3, SCENE_TEMPLATES)).toHaveLength(SCENE_TEMPLATES.length);
  });

  describe('contacts between figures are made on the real meshes', () => {
    const labs = new Map<string, Promise<Lab>>();
    const labFor = (f: FigureDoc): Promise<Lab> => {
      if (!f.shape) return loadLab(f.bodyModelId);
      const key = `${f.bodyModelId}:${JSON.stringify(f.shape.values)}`;
      let lab = labs.get(key);
      if (!lab) {
        lab = buildShapedLab(f.bodyModelId).then((s) => s.reshape(f.shape!.values));
        labs.set(key, lab);
      }
      return lab;
    };
    /** Places the lab's body where the figure stands (as its group does in the app). */
    const place = (lab: Lab, f: FigureDoc) => {
      let parent = lab.root.parent as Group | null;
      if (!parent) {
        parent = new Group();
        parent.add(lab.root);
      }
      const DEG = Math.PI / 180;
      parent.position.set(...f.transform.position);
      parent.rotation.set(f.transform.rotation[0] * DEG, f.transform.rotation[1] * DEG, f.transform.rotation[2] * DEG);
      parent.scale.setScalar(f.transform.scale ?? 1);
      parent.updateMatrixWorld(true);
    };
    const unplace = (lab: Lab) => {
      const parent = lab.root.parent;
      if (parent) {
        parent.remove(lab.root);
        lab.root.updateMatrixWorld(true);
      }
    };

    const report: string[] = [];
    for (const t of SCENE_TEMPLATES.filter((s: SceneTemplate) => s.links?.length)) {
      it(t.id, { timeout: 300_000 }, async () => {
        const doc = sceneDocument(t);
        const byId = new Map(doc.figures.map((f) => [f.id, f]));
        const goalOf = async (link: (typeof doc.scene.links)[0]) => {
          const B = byId.get(link.to)!;
          const lab = await labFor(B);
          place(lab, B);
          try {
            return measureGoal(lab, B.pose.joints, B.pose.hips, B.attachments, link.goal);
          } finally {
            unplace(lab);
          }
        };
        // As the app does when the scene opens: each contact made in turn.
        for (const link of doc.scene.links) {
          const goal = await goalOf(link);
          expect(goal, `${link.goal.kind} measurable`).not.toBeNull();
          const A = byId.get(link.from)!;
          const lab = await labFor(A);
          place(lab, A);
          try {
            const r = solveLink(lab, A.pose.joints, A.pose.hips, A.attachments, link.reach, goal!, { limits: true, gap: link.gap });
            A.pose.joints = plainPose(r.joints);
          } finally {
            unplace(lab);
          }
        }
        // Then every contact holds at once (a later one did not undo an earlier one).
        for (const link of doc.scene.links) {
          const goal = (await goalOf(link))!;
          const A = byId.get(link.from)!;
          const lab = await labFor(A);
          place(lab, A);
          let d: number;
          try {
            d = linkError(lab, A.pose.joints, A.pose.hips, A.attachments, link.reach, goal, link.gap);
          } finally {
            unplace(lab);
          }
          report.push(`${t.id} ${A.name} ${link.reach.kind}.${'side' in link.reach ? link.reach.side : ''} → ${link.goal.kind}: ${(d * 1000).toFixed(0)}mm`);
          if (process.env.AKRITI_SCENE_REPORT) writeFileSync(process.env.AKRITI_SCENE_REPORT, report.join('\n') + '\n');
          expect(d, `${A.name}'s ${link.reach.kind} reaches its goal`).toBeLessThanOrEqual(LINK_TOLERANCE * 1.5);
        }
      });
    }
  });
});
