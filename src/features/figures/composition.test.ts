import { startingPose } from '../../data/presets/startingPose';
import { beforeEach, describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { compositionBounds, distanceForZoom, frameSubject, orthoZoomFor } from '../../engine/camera/framing';
import { jointAngleDeg, measureLabel } from '../../engine/scene/guideMath';
import { LIGHTING_PRESETS, lightingPreset } from '../../data/defaults/lighting';
import { parseJsonText, parseProjectDocument } from '../../persistence/migrations';
import { PROJECT_VERSION } from '../../persistence/schemas';
import { MAX_FIGURES, useCompositionStore } from '../../store/compositionStore';
import { useFigureStore } from '../../store/figureStore';
import { clearHistory, redo, undo, useHistoryStore } from '../../store/historyStore';
import { useProjectStore } from '../../store/projectStore';
import '../../store/selectionGuard';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { addAttachment } from '../accessories/attachmentActions';
import { setJointAxis } from '../posing/poseActions';
import { blankProject, captureProject, loadIntoStores } from '../projects/projectDocument';
import {
  activateFigure,
  addFigure,
  allFigures,
  cloneFigureData,
  duplicateFigure,
  figureData,
  freeSpot,
  removeFigure,
  renameFigure,
  selectAllFigures,
  setFigureTransform,
  toggleInGroup,
} from './compositionActions';
import { addArm } from './limbActions';

const initialFigure = useFigureStore.getState();
const initialWorkspace = useWorkspaceStore.getState();
const initialComposition = useCompositionStore.getState();

beforeEach(() => {
  useFigureStore.setState(initialFigure, true);
  useWorkspaceStore.setState(initialWorkspace, true);
  useCompositionStore.setState(initialComposition, true);
  clearHistory();
});

const comp = () => useCompositionStore.getState();
const fig = () => useFigureStore.getState();

describe('figures of a composition (Phase 6)', () => {
  it('adds figures beside each other up to the limit, each standing relaxed with its default hair', () => {
    const first = comp().activeId;
    setJointAxis('forearm.L', 'y', 40);
    const b = addFigure('ubc-female')!;
    const c = addFigure()!;
    expect(comp().figures.map((f) => f.id)).toEqual([first, b, c]);
    expect(comp().figures.map((f) => f.name)).toEqual(['Figure 1', 'Figure 2', 'Figure 3']);
    expect(comp().activeId).toBe(c);
    // A new figure stands relaxed, not in the T-pose (post-roadmap review #3).
    expect(fig().pose).toEqual(startingPose('ubc-male').joints);
    expect(fig().hips).toEqual(startingPose('ubc-male').hips);
    expect(figureData(b)!.pose).toEqual(startingPose('ubc-female').joints);
    expect(fig().attachments.map((a) => a.assetId)).toEqual(['hair-short']);
    expect(figureData(b)!.attachments.map((a) => a.assetId)).toEqual(['hair-long']);
    // The first figure's work is kept, parked.
    expect(figureData(first)!.pose['forearm.L']).toEqual({ x: 0, y: 40, z: 0 });
    // Nobody stands on anybody.
    const xs = allFigures().map((f) => f.data.transform.position[0]);
    expect(new Set(xs).size).toBe(3);
    for (let i = 0; i < xs.length; i++) for (let j = i + 1; j < xs.length; j++) expect(Math.abs(xs[i]! - xs[j]!)).toBeGreaterThan(0.9);
    // Five on a laptop (post-roadmap review #16); the limit is enforced (with a notice), never a silent failure.
    expect(MAX_FIGURES).toBe(5);
    expect(addFigure()).not.toBeNull();
    expect(addFigure()).not.toBeNull();
    expect(comp().figures).toHaveLength(5);
    expect(new Set(allFigures().map((f) => f.data.transform.position[0])).size).toBe(5);
    expect(addFigure()).toBeNull();
    expect(useProjectStore.getState().notice?.message).toMatch(/up to 5 figures/);
  });

  it('switching figures swaps their data without changing either, and is not an undo step', () => {
    const a = comp().activeId;
    setJointAxis('shin.L', 'x', 30);
    const b = addFigure()!;
    setJointAxis('upperArm.R', 'z', -50);
    const steps = useHistoryStore.getState().past.length;
    expect(activateFigure(a)).toBe(true);
    expect(fig().pose).toEqual({ 'shin.L': { x: 30, y: 0, z: 0 } });
    const bPose = { ...startingPose('ubc-male').joints, 'upperArm.R': { ...startingPose('ubc-male').joints['upperArm.R']!, z: -50 } };
    expect(figureData(b)!.pose).toEqual(bPose);
    expect(useHistoryStore.getState().past.length).toBe(steps);
    expect(activateFigure(b)).toBe(true);
    expect(fig().pose).toEqual(bPose);
    expect(activateFigure('missing')).toBe(false);
  });

  it('undo and redo cover every figure and the figures themselves', () => {
    const a = comp().activeId;
    const b = addFigure()!;
    setJointAxis('forearm.R', 'y', 60);
    activateFigure(a);
    setJointAxis('head', 'y', 20);
    // Undo the edit on A, then the edit on B (which brings B back to be edited), then adding B.
    undo();
    expect(fig().pose).toEqual({});
    expect(comp().activeId).toBe(a);
    undo();
    expect(comp().activeId).toBe(b);
    expect(fig().pose).toEqual(startingPose('ubc-male').joints);
    undo();
    expect(comp().figures.map((f) => f.id)).toEqual([a]);
    expect(comp().activeId).toBe(a);
    redo();
    redo();
    redo();
    expect(comp().figures.length).toBe(2);
    expect(figureData(a)!.pose).toEqual({ head: { x: 0, y: 20, z: 0 } });
    const start = startingPose('ubc-male').joints;
    expect(figureData(b)!.pose).toEqual({ ...start, 'forearm.R': { ...start['forearm.R']!, y: 60 } });
  });

  it('duplicates a figure with fresh ids (arms and items remapped), not shared state', () => {
    const a = comp().activeId;
    const arm = addArm('L')!;
    setJointAxis('forearm.L', 'y', 45, arm);
    addAttachment('trishul', { jointId: 'hand.L', limbId: arm });
    const copy = duplicateFigure(a)!;
    expect(comp().activeId).toBe(copy);
    expect(comp().figures.find((f) => f.id === copy)!.name).toBe('Figure 1 copy');
    const src = figureData(a)!;
    const dup = figureData(copy)!;
    expect(dup.limbs[0]!.id).not.toBe(src.limbs[0]!.id);
    expect(dup.limbs[0]!.pose).toEqual(src.limbs[0]!.pose);
    const held = dup.attachments.find((x) => x.assetId === 'trishul')!;
    expect(held.target.limbId).toBe(dup.limbs[0]!.id);
    expect(new Set([...src.attachments, ...dup.attachments].map((x) => x.id)).size).toBe(src.attachments.length * 2);
    expect(dup.transform.position[0]).not.toBe(src.transform.position[0]);
    // Editing the copy leaves the original alone.
    setJointAxis('forearm.L', 'y', 10, dup.limbs[0]!.id);
    expect(figureData(a)!.limbs[0]!.pose['forearm.L']).toEqual({ x: 0, y: 45, z: 0 });
    // The plain clone helper agrees.
    const again = cloneFigureData(src);
    expect(again.attachments.find((x) => x.assetId === 'trishul')!.target.limbId).toBe(again.limbs[0]!.id);
  });

  it('removes figures (never the last), renames them, and selection follows', () => {
    const a = comp().activeId;
    const b = addFigure()!;
    renameFigure(b, '  Durga  ');
    expect(comp().figures[1]!.name).toBe('Durga');
    renameFigure(b, '   ');
    expect(comp().figures[1]!.name).toBe('Durga');
    useWorkspaceStore.getState().select({ kind: 'figure' });
    expect(removeFigure(b)).toBe(true);
    expect(comp().activeId).toBe(a);
    expect(useWorkspaceStore.getState().selection).toBeNull();
    expect(removeFigure(a)).toBe(false);
    undo();
    expect(comp().figures.map((f) => f.name)).toEqual(['Figure 1', 'Durga']);
  });

  it('figures selected together move and turn as one; sizes apply to each', () => {
    const a = comp().activeId;
    const b = addFigure()!;
    activateFigure(a);
    const bStart = figureData(b)!.transform.position;
    toggleInGroup(b);
    expect(useWorkspaceStore.getState().figureGroup).toEqual([b]);
    expect(useWorkspaceStore.getState().selection).toEqual({ kind: 'figure' });
    setFigureTransform({ position: [0, 0, 1] });
    expect(figureData(b)!.transform.position).toEqual([bStart[0], 0, 1]);
    // A half turn about the active figure carries the other to the opposite side.
    setFigureTransform({ rotation: [0, 180, 0] });
    const p = figureData(b)!.transform.position;
    expect(p[0]).toBeCloseTo(-bStart[0], 3);
    expect(p[2]).toBeCloseTo(1, 3);
    expect(Math.abs(figureData(b)!.transform.rotation[1])).toBeCloseTo(180, 1);
    setFigureTransform({ scale: 1.5 });
    expect(fig().transform.scale).toBe(1.5);
    expect(figureData(b)!.transform.scale).toBe(1.5);
    // Sizes are clamped; 1 is stored as absent.
    setFigureTransform({ scale: 99 });
    expect(fig().transform.scale).toBe(4);
    setFigureTransform({ scale: 1 });
    expect(fig().transform.scale).toBeUndefined();
    // Selecting a joint ends the group selection.
    useWorkspaceStore.getState().select({ kind: 'joint', jointId: 'head' });
    expect(useWorkspaceStore.getState().figureGroup).toEqual([]);
    selectAllFigures();
    expect(useWorkspaceStore.getState().figureGroup).toEqual([b]);
  });

  it('finds free floor spots', () => {
    const at = (x: number) => ({ transform: { position: [x, 0, 0] as [number, number, number], rotation: [0, 0, 0] as [number, number, number] } }) as never;
    expect(freeSpot([at(0)])).toEqual([1.1, 0, 0]);
    expect(freeSpot([at(0), at(1.1)])).toEqual([-1.1, 0, 0]);
  });
});

describe('project format v7 (Phase 6)', () => {
  const t = '2026-01-01T00:00:00.000Z';
  const build = () => {
    useProjectStore.setState({ id: 'p1', name: 'Battle', createdAt: t, updatedAt: t });
    const a = comp().activeId;
    setJointAxis('forearm.L', 'y', 30);
    addFigure('ubc-female');
    setJointAxis('shin.R', 'x', 50);
    setFigureTransform({ scale: 1.3, rotation: [0, 45, 0] });
    addFigure();
    renameFigure(comp().activeId, 'Attendant');
    activateFigure(a);
    const w = useWorkspaceStore.getState();
    w.setLighting('dramatic');
    w.setLightIntensity(1.25);
    w.setBackground('#23324A');
    w.setFloor('solid');
    w.setFinish('bronze');
    return captureProject();
  };

  it('saves every figure (in order, whichever is being edited) and the scene look; loading restores them', () => {
    const doc = build();
    expect(doc.version).toBe(PROJECT_VERSION);
    expect(PROJECT_VERSION).toBe(9);
    expect(doc.figures.map((f) => f.name)).toEqual(['Figure 1', 'Figure 2', 'Attendant']);
    expect(doc.figures[1]!.transform).toEqual({ position: [1.1, 0, 0], rotation: [0, 45, 0], scale: 1.3 });
    expect(doc.figures[1]!.pose.joints['shin.R']).toEqual({ x: 50, y: 0, z: 0 });
    expect(doc.scene.lighting).toEqual({ preset: 'dramatic', intensity: 1.25 });
    expect(doc.scene.background).toBe('#23324a');
    expect(doc.scene.floor).toBe('solid');
    expect(doc.scene.finish).toBe('bronze');
    const parsed = parseProjectDocument(parseJsonText(JSON.stringify(doc)));
    expect(parsed).toEqual(doc);

    useFigureStore.setState(initialFigure, true);
    useWorkspaceStore.setState(initialWorkspace, true);
    useCompositionStore.setState(initialComposition, true);
    loadIntoStores(parsed, { persisted: true, restoreCamera: false });
    expect(comp().figures.map((f) => f.name)).toEqual(['Figure 1', 'Figure 2', 'Attendant']);
    expect(comp().activeId).toBe(doc.figures[0]!.id);
    expect(fig().pose['forearm.L']).toEqual({ x: 0, y: 30, z: 0 });
    expect(figureData(doc.figures[1]!.id)!.bodyModelId).toBe('ubc-female');
    expect(useWorkspaceStore.getState().lighting).toBe('dramatic');
    expect(useWorkspaceStore.getState().floor).toBe('solid');
    expect(useWorkspaceStore.getState().finish).toBe('bronze');
    expect(captureProject()).toEqual(doc);
  });

  it('upgrades v6 files: figures get names, the scene keeps the v6 look', () => {
    const v6 = blankProject('Old') as unknown as Record<string, unknown> & { figures: Record<string, unknown>[]; scene: Record<string, unknown> };
    v6.version = 6;
    delete v6.figures[0]!.name;
    delete v6.scene.lighting;
    delete v6.scene.background;
    delete v6.scene.floor;
    const doc = parseProjectDocument(v6);
    expect(doc.version).toBe(PROJECT_VERSION);
    expect(doc.figures[0]!.name).toBe('Figure 1');
    expect(doc.scene.lighting).toEqual({ preset: 'studio', intensity: 1 });
    expect(doc.scene.background).toBeNull();
    expect(doc.scene.floor).toBe('shadow');
    expect(doc.scene.finish).toBe('natural');
  });

  it('a phone opening a three-figure project keeps all three (work is never dropped)', () => {
    const doc = build();
    loadIntoStores(doc, { persisted: true, restoreCamera: false });
    expect(captureProject().figures.length).toBe(3);
  });
});

describe('framing, projection and guides', () => {
  it('frames one figure exactly as before and a composition as a whole', () => {
    const one = compositionBounds([{ x: 0.5, z: 0, baseY: 0, height: 1.8 }]);
    expect(one).toEqual({ cx: 0.5, cz: 0, baseY: 0, height: 1.8, width: expect.closeTo(1.89, 6) });
    const three = compositionBounds([
      { x: -1.1, z: 0, baseY: 0, height: 1.8 },
      { x: 0, z: 0, baseY: 0, height: 2.5 },
      { x: 1.1, z: 0.5, baseY: 0.2, height: 1.7 },
    ]);
    expect(three.cx).toBeCloseTo((-1.1 - 0.945 + 1.1 + 0.8925) / 2, 6);
    expect(three.height).toBeCloseTo(2.5, 6);
    expect(three.width).toBeGreaterThan(2.2 + 1.8);
    const near = frameSubject({ height: one.height, width: one.width, aspect: 1.6, fovDeg: 35, direction: [0, 0, 1] });
    const far = frameSubject({ height: three.height, width: three.width, aspect: 1.6, fovDeg: 35, direction: [0, 0, 1] });
    expect(far.position[2]).toBeGreaterThan(near.position[2]);
  });

  it('orthographic zoom shows what the perspective camera showed (and back)', () => {
    const z = orthoZoomFor(4, 900, 35);
    expect(distanceForZoom(z, 900, 35)).toBeCloseTo(4, 9);
    // Visible height at the target is the same: 2·d·tan(fov/2) = viewport / zoom.
    expect(900 / z).toBeCloseTo(2 * 4 * Math.tan((35 * Math.PI) / 360), 9);
  });

  it('measures joint angles and distances', () => {
    const j = new Vector3(0, 0, 0);
    expect(jointAngleDeg(new Vector3(1, 0, 0), j, new Vector3(-1, 0, 0))).toBeCloseTo(180);
    expect(jointAngleDeg(new Vector3(1, 0, 0), j, new Vector3(0, 2, 0))).toBeCloseTo(90);
    expect(jointAngleDeg(new Vector3(1, 0, 0), j, new Vector3(1, 1, 0))).toBeCloseTo(45);
    expect(measureLabel(0.4234)).toBe('42.3 cm');
    expect(measureLabel(1.764)).toBe('1.76 m');
  });

  it('every lighting preset is complete and unknown ids fall back to studio', () => {
    expect(new Set(LIGHTING_PRESETS.map((p) => p.id)).size).toBe(LIGHTING_PRESETS.length);
    for (const p of LIGHTING_PRESETS) {
      expect(p.label.length).toBeGreaterThan(0);
      expect(p.description.length).toBeGreaterThan(10);
      expect(p.hemisphere.intensity).toBeGreaterThan(0);
    }
    expect(lightingPreset('nope' as never).id).toBe('studio');
  });
});

describe('horses in a composition (Phase 14)', () => {
  it('adds a horse beside the figure; a scene can be horses alone; it saves and loads', () => {
    const first = comp().activeId;
    const h = addFigure('horse')!;
    expect(comp().figures.map((f) => f.name)).toEqual(['Figure 1', 'Horse 2']);
    expect(fig().bodyModelId).toBe('horse');
    expect(fig().pose).toEqual({});
    expect(fig().attachments).toEqual([]);
    expect(fig().skin).toEqual({ mode: 'coat', coat: 'bay' });
    setJointAxis('horse.neck1', 'x', 40);
    // The man goes: only the horse is left, and it is kept through a save and load.
    removeFigure(first);
    expect(comp().figures.map((f) => f.id)).toEqual([h]);
    const doc = parseProjectDocument(parseJsonText(JSON.stringify(captureProject())));
    expect(doc.figures.map((f) => f.bodyModelId)).toEqual(['horse']);
    expect(doc.figures[0]!.pose.joints['horse.neck1']).toEqual({ x: 40, y: 0, z: 0 });
    undo();
    expect(comp().figures).toHaveLength(2);
  });
});
