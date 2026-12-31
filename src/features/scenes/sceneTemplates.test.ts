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
import { Group, MeshBasicMaterial, Vector3 as V3, type SkinnedMesh, type Vector3 } from 'three';
import { getCreatureBody, isCreatureBody } from '../../engine/creatures/creatureJoints';
import { CREATURE_COATS } from '../../engine/creatures/creatureLooks';
import { buildBones } from '../../engine/creatures/creatureRig';
import { jointRotationToQuaternion } from '../../engine/rigging/jointFrames';
import { buildArmTemplate, buildHeadTemplate, LimbRig, type ArmTemplate } from '../../engine/rigging/limbRig';
import { findSkinnedMeshes } from '../../test/glbSkeleton';
import { describe, expect, it } from 'vitest';
import { PRESET_SCENES, SCENE_TEMPLATES, type SceneTemplate } from '../../data/scenes/sceneTemplates';
import { fitCollisionModel, placeCapsules, segmentClosest, type Capsule, type CollisionModel } from '../../engine/posing/bodyCollision';
import { itemPoint, LINK_TOLERANCE, linkError, measureGoal, solveLink } from '../../engine/posing/figureLinks';
import type { LinkGoal } from '../../types/link';
import { MAX_FIGURES_IN_FILE, projectDocumentSchema, type ProjectDocument } from '../../persistence/schemas';
import { MAX_FIGURES } from '../../store/compositionStore';
import { buildShapedLab, loadLab, type Lab } from '../../test/rigLab';
import { POSE_PRESET_MAP } from '../../data/presets/poses';
import { creaturePosesFor } from '../../data/presets/creaturePoses';
import { plainPose } from '../posing/poseOps';
import { sceneDocument, scenesFor } from './sceneDocument';

type FigureDoc = ProjectDocument['figures'][0];

/**
 * How far two figures' body capsules may overlap. Capsules are rounder than
 * flesh, so touching parts (a palm on a head, arms round a back, a foot on a
 * chest) overlap their cores by a few centimetres; a limb through a body
 * overlaps by 10 cm or more.
 */
const FIGURE_OVERLAP_MAX = 0.06;


const DEG = Math.PI / 180;
/** Ravana's heart: the skin of the chest left of the breastbone, a little below its top. */
const HEART: LinkGoal = { kind: 'skin', joint: 'spine3', dir: [0.35, -0.3, 1] };
describe('starter scenes', () => {
  it('have unique ids, poses that exist, and as many figures as they need (up to what a file holds)', () => {
    expect(new Set(SCENE_TEMPLATES.map((t) => t.id)).size).toBe(SCENE_TEMPLATES.length);
    for (const t of SCENE_TEMPLATES) {
      expect(t.figures.length, t.id).toBeGreaterThan(0);
      expect(t.figures.length, t.id).toBeLessThanOrEqual(MAX_FIGURES_IN_FILE);
      for (const f of t.figures) {
        const known = f.body && isCreatureBody(f.body) ? creaturePosesFor(f.body).some((p) => p.id === f.pose) : POSE_PRESET_MAP.has(f.pose);
        expect(known, `${t.id}: ${f.pose}`).toBe(true);
      }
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

  it('dresses figures in the colours the scene gives their garments, the rest as the garment comes', () => {
    const piece = sceneDocument(SCENE_TEMPLATES.find((t) => t.id === 'deity.rama-ravana')!);
    const worn = (name: string) => piece.figures.find((f) => f.name === name)!.garments.map((g) => [g.garmentId, g.colours]);
    // Ravana in red silk, gold flowers (Trijata's dream); the brothers' uttariya the orange of their dhoti.
    expect(worn('Ravana')).toEqual([
      ['dhoti-silk', { base: '#a8191f', border: null, motif: '#f0c45a' }],
      ['sash-hips', { base: '#7f0f15', border: null, motif: null }],
    ]);
    for (const brother of ['Rama', 'Lakshmana']) expect(worn(brother)).toEqual([['dhoti-kaccha', null], ['uttariya', { base: '#e06a17', border: null, motif: null }]]);
  });

  it('a phone is offered only single-figure scenes', () => {
    const phone = scenesFor(1, SCENE_TEMPLATES);
    expect(phone.length).toBeGreaterThanOrEqual(5);
    expect(phone.every((t) => t.figures.length === 1)).toBe(true);
    // A laptop lists every preset, however many figures it has (2026-12-27); adding figures by hand stays at three.
    expect(scenesFor(Infinity, PRESET_SCENES)).toHaveLength(PRESET_SCENES.length);
    const crowd = { ...PRESET_SCENES[0]!, figures: Array.from({ length: MAX_FIGURES + 2 }, () => PRESET_SCENES[0]!.figures[0]!) };
    expect(scenesFor(Infinity, [crowd])).toEqual([crowd]);
    expect(scenesFor(1, [crowd])).toEqual([]);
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

    /** The scene as it opens: every contact made in turn (memoised: the overlap check reuses it). */
    const solved = new Map<string, Promise<ProjectDocument>>();
    const solveScene = (t: SceneTemplate) => {
      let p = solved.get(t.id);
      if (!p) {
        p = (async () => {
          const doc = sceneDocument(t);
          const byId = new Map(doc.figures.map((f) => [f.id, f]));
          for (const link of doc.scene.links) {
            const B = byId.get(link.to)!;
            const labB = await labFor(B);
            place(labB, B);
            let goal;
            try {
              goal = measureGoal(labB, B.pose.joints, B.pose.hips, B.attachments, link.goal);
            } finally {
              unplace(labB);
            }
            if (!goal) continue;
            const A = byId.get(link.from)!;
            const lab = await labFor(A);
            place(lab, A);
            try {
              A.pose.joints = plainPose(solveLink(lab, A.pose.joints, A.pose.hips, A.attachments, link.reach, goal, { limits: true, gap: link.gap }).joints);
            } finally {
              unplace(lab);
            }
          }
          return doc;
        })();
        solved.set(t.id, p);
      }
      return p;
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

    // Giants (Roadmap 2, Phase 11): a figure scaled up reaches as a man does. Ravana stands 1.35× a man;
    // here the elder of the blessing is that size, the one he blesses a little further off (the giant reaches down to a man's head).
    it('a giant (1.35×) makes its contacts: the blessing from a giant’s height', { timeout: 300_000 }, async () => {
      const base = SCENE_TEMPLATES.find((t) => t.id === 'gentle.ashirwad')!;
      const giant: SceneTemplate = {
        ...base,
        id: 'test.giant-ashirwad',
        figures: [{ ...base.figures[0]!, scale: 1.35 }, { ...base.figures[1]!, at: [0, 0, 1.15] }],
      };
      const doc = sceneDocument(giant);
      const [A, B] = doc.figures as [FigureDoc, FigureDoc];
      const link = doc.scene.links[0]!;
      const labB = await labFor(B);
      place(labB, B);
      const goal = (() => {
        try {
          return measureGoal(labB, B.pose.joints, B.pose.hips, B.attachments, link.goal);
        } finally {
          unplace(labB);
        }
      })();
      expect(goal).not.toBeNull();
      const lab = await labFor(A);
      place(lab, A);
      try {
        const r = solveLink(lab, A.pose.joints, A.pose.hips, A.attachments, link.reach, goal!, { limits: true, gap: link.gap });
        expect(linkError(lab, r.joints, A.pose.hips, A.attachments, link.reach, goal!, link.gap), 'the giant’s palm on the head').toBeLessThanOrEqual(LINK_TOLERANCE * 1.5);
      } finally {
        unplace(lab);
      }
    });

    // Valmiki, Yuddha Kanda 108.17–18: the Brahma weapon falls on Ravana's chest and tears through his heart.
    it('Rama and Ravana: Rama’s drawn arrow points at Ravana’s heart', { timeout: 300_000 }, async () => {
      const doc = sceneDocument(SCENE_TEMPLATES.find((t) => t.id === 'deity.rama-ravana')!);
      const rama = doc.figures.find((f) => f.name === 'Rama')!;
      const ravana = doc.figures.find((f) => f.name === 'Ravana')!;
      const labR = await labFor(ravana);
      place(labR, ravana);
      let heart: Vector3;
      try {
        // Left of the breastbone, a little below the top of the chest.
        heart = measureGoal(labR, ravana.pose.joints, ravana.pose.hips, ravana.attachments, HEART)!.point;
      } finally {
        unplace(labR);
      }
      const lab = await labFor(rama);
      place(lab, rama);
      try {
        lab.set(rama.pose.joints, rama.pose.hips);
        const toWorld = lab.figureToWorld();
        const nock = itemPoint(lab, rama.attachments, 'L', 'nock')!.at.applyMatrix4(toWorld);
        const tip = itemPoint(lab, rama.attachments, 'L', 'tip')!.at.applyMatrix4(toWorld);
        const dir = tip.clone().sub(nock).normalize();
        const to = heart.clone().sub(tip);
        const along = to.dot(dir);
        const miss = to.clone().sub(dir.clone().multiplyScalar(along));
        if (process.env.AKRITI_AIM) console.log(`arrow ${along.toFixed(2)} m to the heart; misses by ${miss.length().toFixed(3)} m (up ${miss.y.toFixed(3)}, across ${Math.hypot(miss.x, miss.z).toFixed(3)}); yaw off ${(Math.atan2(to.x, to.z) / DEG - Math.atan2(dir.x, dir.z) / DEG).toFixed(1)}°, pitch off ${(Math.asin(to.clone().normalize().y) / DEG - Math.asin(dir.y) / DEG).toFixed(1)}° (aim: pitch ${(Math.asin(to.clone().normalize().y) / DEG).toFixed(2)}°)`);
        expect(along, 'the heart is ahead of the arrow').toBeGreaterThan(1.5);
        expect(miss.length(), 'the arrow’s line passes through the heart').toBeLessThan(0.05);
      } finally {
        unplace(lab);
      }
    });

    // Valmiki, Kishkindha Kanda 16.35: the arrow falls on Vali's chest. Sugriva, grappling with him, is
    // not in its way.
    it('Rama shoots Vali: Rama’s drawn arrow points at Vali’s heart, its line clear of Sugriva', { timeout: 300_000 }, async () => {
      const doc = await solveScene(SCENE_TEMPLATES.find((t) => t.id === 'deity.rama-vali')!);
      const fig = (name: string) => doc.figures.find((f) => f.name === name)!;
      const [rama, vali, sugriva] = [fig('Rama'), fig('Vali'), fig('Sugriva')];
      const labV = await labFor(vali);
      place(labV, vali);
      let heart: Vector3;
      try {
        heart = measureGoal(labV, vali.pose.joints, vali.pose.hips, vali.attachments, HEART)!.point;
      } finally {
        unplace(labV);
      }
      const lab = await labFor(rama);
      place(lab, rama);
      let tip: Vector3;
      let dir: Vector3;
      try {
        lab.set(rama.pose.joints, rama.pose.hips);
        const toWorld = lab.figureToWorld();
        const nock = itemPoint(lab, rama.attachments, 'L', 'nock')!.at.applyMatrix4(toWorld);
        tip = itemPoint(lab, rama.attachments, 'L', 'tip')!.at.applyMatrix4(toWorld);
        dir = tip.clone().sub(nock).normalize();
      } finally {
        unplace(lab);
      }
      const to = heart.clone().sub(tip);
      const along = to.dot(dir);
      const miss = to.clone().sub(dir.clone().multiplyScalar(along));
      // Sugriva's body, as capsules: how close the arrow's path comes to it, up to where it goes in (a
      // few centimetres short of the heart's skin; Sugriva's hands are on Vali).
      const entry = heart.clone().addScaledVector(dir, -0.06);
      let closest = '';
      const labS = await labFor(sugriva);
      labS.set({}, 'ground');
      const model = fitCollisionModel(labS);
      place(labS, sugriva);
      let clear = Infinity;
      try {
        labS.set(sugriva.pose.joints, sugriva.pose.hips);
        const toWorld = labS.figureToWorld();
        const s = sugriva.transform.scale ?? 1;
        for (const c of placeCapsules(model, (_g, j) => (labS.binding.bones.has(j) ? labS.boneMatrix(j) : null))) {
          c.a.applyMatrix4(toWorld);
          c.b.applyMatrix4(toWorld);
          const k = segmentClosest(tip, entry, c.a, c.b);
          const d = k.d - (c.r + (c.rb - c.r) * k.t) * s;
          if (d < clear) [clear, closest] = [d, c.part];
        }
      } finally {
        unplace(labS);
      }
      if (process.env.AKRITI_AIM) console.log(`arrow ${along.toFixed(2)} m to Vali's heart; misses by ${miss.length().toFixed(3)} m (up ${miss.y.toFixed(3)}, across ${Math.hypot(miss.x, miss.z).toFixed(3)}); yaw off ${(Math.atan2(to.x, to.z) / DEG - Math.atan2(dir.x, dir.z) / DEG).toFixed(1)}°, pitch off ${(Math.asin(to.clone().normalize().y) / DEG - Math.asin(dir.y) / DEG).toFixed(1)}° (aim: pitch ${(Math.asin(to.clone().normalize().y) / DEG).toFixed(2)}°); clear of Sugriva by ${clear.toFixed(3)} m (his ${closest})`);
      expect(along, 'the heart is ahead of the arrow').toBeGreaterThan(1.5);
      expect(miss.length(), 'the arrow’s line passes through the heart').toBeLessThan(0.05);
      expect(clear, `the arrow’s path passes clear of Sugriva (his ${closest})`).toBeGreaterThan(0.05);
    });

    // Figures do not pass through each other (contacts touch; nothing crosses), extra arms and heads included
    // (post-roadmap review #15): each is mounted on the lab as the app mounts it, with the arm's or head's capsules.
    const models = new Map<string, CollisionModel>();
    const limbTemplates = new Map<Lab, { L: ArmTemplate | null; R: ArmTemplate | null; head: ArmTemplate | null }>();
    const templatesOf = (lab: Lab) => {
      let t = limbTemplates.get(lab);
      if (!t) {
        const body = findSkinnedMeshes(lab.root).sort((a: SkinnedMesh, b: SkinnedMesh) => b.geometry.getAttribute('position').count - a.geometry.getAttribute('position').count)[0]!;
        t = { L: buildArmTemplate(lab.binding, body, 'L'), R: buildArmTemplate(lab.binding, body, 'R'), head: buildHeadTemplate(lab.binding, body, []) };
        limbTemplates.set(lab, t);
      }
      return t;
    };
    const limbMaterial = new MeshBasicMaterial();
    const overlapReport: string[] = [];
    // Human figures only here (their measured meshes); scenes of creatures have their own check below.
    for (const t of SCENE_TEMPLATES.filter((s: SceneTemplate) => s.figures.length > 1 && !s.figures.some((f) => f.body && isCreatureBody(f.body)))) {
      it(`${t.id}: no figure passes through another`, { timeout: 300_000 }, async () => {
        const doc = await solveScene(t);
        const placed: { name: string; caps: Capsule[] }[] = [];
        for (const f of doc.figures) {
          const lab = await labFor(f);
          const key = `${f.bodyModelId}:${JSON.stringify(f.shape?.values ?? null)}`;
          if (!models.has(key)) {
            lab.set({}, 'ground');
            models.set(key, fitCollisionModel(lab));
          }
          place(lab, f);
          const rigs = new Map<string, LimbRig>();
          try {
            lab.set(f.pose.joints, f.pose.hips);
            const templates = templatesOf(lab);
            for (const l of f.limbs) {
              const template = l.template === 'head' ? templates.head : templates[l.side];
              const parent = lab.binding.bones.get(l.attach.parentJoint);
              const rest = lab.binding.restInRoot.get(l.attach.parentJoint);
              if (!l.visible || !template || !parent || !rest) continue;
              const rig = new LimbRig(template, limbMaterial, l.id, l.side);
              rig.mount(parent, rest);
              rig.setAttach(l.attach);
              rig.applyPose(l.pose);
              rigs.set(l.id, rig);
            }
            lab.root.updateMatrixWorld(true);
            const toWorld = lab.figureToWorld();
            const limbs = f.limbs.filter((l) => rigs.has(l.id)).map((l) => ({ id: l.id, side: l.side, kind: l.template }));
            const caps = placeCapsules(
              models.get(key)!,
              (g, j) => {
                if (g === 'body') return lab.binding.bones.has(j) ? lab.boneMatrix(j) : null;
                const bone = rigs.get(g)?.byId.get(j);
                return bone ? lab.figureMatrixOf(bone) : null;
              },
              limbs,
            );
            const s = f.transform.scale ?? 1;
            const limbScale = new Map(f.limbs.map((l) => [l.id, l.attach.scale ?? 1]));
            for (const c of caps) {
              const k = s * (limbScale.get(c.group) ?? 1);
              c.a.applyMatrix4(toWorld);
              c.b.applyMatrix4(toWorld);
              c.r *= k;
              c.rb *= k;
            }
            // Every visible extra arm and head is in the test.
            for (const l of f.limbs.filter((x) => x.visible)) expect(caps.some((c) => c.group === l.id), `${f.name}: ${l.id}`).toBe(true);
            placed.push({ name: f.name, caps });
          } finally {
            for (const rig of rigs.values()) rig.dispose();
            lab.root.updateMatrixWorld(true);
            unplace(lab);
          }
        }
        let worst = { pair: '', depth: 0 };
        for (let i = 0; i < placed.length; i++)
          for (let j = i + 1; j < placed.length; j++)
            for (const x of placed[i]!.caps)
              for (const y of placed[j]!.caps) {
                const c = segmentClosest(x.a, x.b, y.a, y.b);
                const depth = x.r + (x.rb - x.r) * c.s + y.r + (y.rb - y.r) * c.t - c.d;
                if (depth > worst.depth) worst = { pair: `${placed[i]!.name}/${x.group === 'body' ? '' : 'extra '}${x.part} × ${placed[j]!.name}/${y.group === 'body' ? '' : 'extra '}${y.part}`, depth };
              }
        overlapReport.push(`${t.id}: ${worst.pair || '—'} ${(worst.depth * 1000).toFixed(0)}mm`);
        if (process.env.AKRITI_OVERLAP_REPORT) writeFileSync(process.env.AKRITI_OVERLAP_REPORT, overlapReport.join('\n') + '\n');
        expect(worst.depth, worst.pair).toBeLessThanOrEqual(FIGURE_OVERLAP_MAX);
      });
    }
  });
});

describe('starter scenes with creatures (Phase 14)', () => {
  const creatureScenes = SCENE_TEMPLATES.filter((t) => t.figures.some((f) => f.body && isCreatureBody(f.body)));

  it('there is a scene of horses alone, and one a phone can open', () => {
    expect(creatureScenes.some((t) => t.figures.length > 1 && t.figures.every((f) => f.body === 'horse'))).toBe(true);
    expect(scenesFor(1, creatureScenes).length).toBeGreaterThan(0);
  });

  it('each creature stands on the floor (or the stage it is set on) in its pose and coat, wearing only its trappings', () => {
    for (const t of creatureScenes) {
      const doc = sceneDocument(t);
      t.figures.forEach((f, i) => {
        if (!f.body || !isCreatureBody(f.body)) return;
        const fig = doc.figures[i]!;
        expect(fig.bodyModelId).toBe(f.body);
        expect(fig.skin).toEqual({ mode: 'coat', coat: f.coat ?? CREATURE_COATS[f.body]!.default });
        // Its trappings, each made for its species, on its own bones, in the template's order.
        expect(fig.attachments.map((a) => a.assetId)).toEqual((f.trappings ?? []).map((x) => (typeof x === 'string' ? x : x.id)));
        for (const a of fig.attachments) expect(a.target.jointId.startsWith(`${f.body}.`)).toBe(true);
        // Its lowest foot on the floor, or on the stage it is set on (worked out from its bones).
        const feet = footHeights(fig);
        expect(Math.min(...feet), `${t.id}: ${f.name}`).toBeCloseTo(f.at?.[1] ?? 0, 3);
      });
    }
  });

  it('no creature passes through another (their trunks a barrel apart, their legs, necks and tails a limb apart)', () => {
    for (const t of creatureScenes) {
      const doc = sceneDocument(t);
      const points = doc.figures.map((f) => (isCreatureBody(f.bodyModelId) ? bonePoints(f) : []));
      for (let a = 0; a < points.length; a++)
        for (let b = a + 1; b < points.length; b++) {
          let min = Infinity;
          for (const p of points[a]!) for (const q of points[b]!) min = Math.min(min, p.at.distanceTo(q.at) - p.r - q.r);
          expect(min, `${t.id}: ${doc.figures[a]!.name} and ${doc.figures[b]!.name}`).toBeGreaterThan(0);
        }
    }
  });
});

/** A creature figure's bones posed and placed: every joint and bone tip, in the scene. */
function posedBones(f: ProjectDocument['figures'][0]) {
  const body = getCreatureBody(f.bodyModelId)!;
  const { bones, byId } = buildBones(body.bones);
  for (const d of body.bones) {
    const r = f.pose.joints[`${f.bodyModelId}.${d.id}`];
    if (d.parent && r) jointRotationToQuaternion(`${f.bodyModelId}.${d.id}`, r, byId.get(d.id)!.quaternion);
  }
  bones[0]!.position.set(...f.pose.hips);
  const place = new Group();
  place.position.set(...f.transform.position);
  place.rotation.set(...(f.transform.rotation.map((r) => r * DEG) as [number, number, number]));
  place.scale.setScalar(f.transform.scale ?? 1);
  place.add(bones[0]!);
  place.updateMatrixWorld(true);
  return { body, byId };
}

/** The trunk's bones: they carry the barrel. */
const TRUNK = new Set(['pelvis', 'spine1', 'spine2', 'spine3']);

/**
 * A creature figure's bones posed and placed, each joint and bone tip with the
 * room its body takes round it: the trunk's a barrel (two-thirds of the
 * body's half-width), the legs', neck's, head's and tail's a limb (7 cm), at
 * the figure's scale. The root, on the floor under the body, takes none.
 */
function bonePoints(f: ProjectDocument['figures'][0]): { at: Vector3; r: number }[] {
  const { body, byId } = posedBones(f);
  const scale = f.transform.scale ?? 1;
  return body.bones
    .filter((d) => d.parent)
    .flatMap((d) => {
      const bone = byId.get(d.id)!;
      const r = (TRUNK.has(d.id) ? body.halfWidthM * 0.65 : 0.07) * scale;
      const out = [{ at: bone.getWorldPosition(new V3()), r }];
      if (d.tail) out.push({ at: bone.localToWorld(new V3(d.tail[0] - d.head[0], d.tail[1] - d.head[1], d.tail[2] - d.head[2])), r: 0.07 * scale });
      return out;
    });
}

/** Each foot's toe and heel (its sole's ends), in the scene. */
function footHeights(f: ProjectDocument['figures'][0]): number[] {
  const { body, byId } = posedBones(f);
  return body.bones
    .filter((d) => d.tail && d.tail[1] < 0.02)
    .flatMap((d) => {
      const t = [d.tail![0] - d.head[0], d.tail![1] - d.head[1], d.tail![2] - d.head[2]] as const;
      const bone = byId.get(d.id)!;
      return [bone.localToWorld(new V3(...t)).y, bone.localToWorld(new V3(0, t[1], -0.5 * t[2])).y];
    });
}
