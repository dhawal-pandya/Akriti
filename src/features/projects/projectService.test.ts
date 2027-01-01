import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { closeDatabase } from '../../persistence/database';
import { projectRepository } from '../../persistence/repositories/projectRepository';
import { useFigureStore } from '../../store/figureStore';
import { clearHistory, undo } from '../../store/historyStore';
import { useProjectStore } from '../../store/projectStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { applyPoseData, setJointAxis } from '../posing/poseActions';
import { capturePose, captureProject } from './projectDocument';
import { startingPose } from '../../data/presets/startingPose';
import { useCompositionStore } from '../../store/compositionStore';
import { addFigure, removeFigure } from '../figures/compositionActions';
import type { CrowdGroup } from '../../types/crowd';

const START = startingPose('ubc-male').joints;
import {
  __resetProjectServiceForTests,
  AUTOSAVE_MS,
  deleteProject,
  duplicateProject,
  importPoseText,
  importProjectText,
  initProjects,
  newProject,
  openProject,
  renameProject,
  saveNow,
} from './projectService';

const initial = {
  figure: useFigureStore.getState(),
  workspace: useWorkspaceStore.getState(),
  project: useProjectStore.getState(),
};

/** Fresh page load: in-memory state gone, IndexedDB and localStorage kept. */
async function reload() {
  await saveNow();
  await boot();
}

async function boot() {
  __resetProjectServiceForTests();
  await closeDatabase();
  useFigureStore.setState(initial.figure, true);
  useWorkspaceStore.setState(initial.workspace, true);
  useProjectStore.setState(initial.project, true);
  clearHistory();
  await initProjects();
}

beforeEach(async () => {
  await closeDatabase();
  globalThis.indexedDB = new IDBFactory();
  localStorage.clear();
  __resetProjectServiceForTests();
  useFigureStore.setState(initial.figure, true);
  useWorkspaceStore.setState(initial.workspace, true);
  useProjectStore.setState(initial.project, true);
  clearHistory();
  await initProjects();
});

const ARM = { joints: { 'upperArm.L': { x: 0, y: 12, z: -55 }, 'forearm.L': { x: 5, y: 70, z: 0 } }, hips: [0, -0.25, 0.02] as [number, number, number] };

describe('project lifecycle', () => {
  it('starts with a new, unsaved project and does not store it until something changes', async () => {
    expect(useProjectStore.getState().status).toBe('new');
    useWorkspaceStore.getState().setCamera({ position: [1, 2, 3], target: [0, 1, 0] });
    await saveNow();
    expect(await projectRepository.list()).toHaveLength(0);
  });

  it('autosaves after edits (debounced) and recovers the exact pose after a refresh', async () => {
    applyPoseData(ARM);
    setJointAxis('forearm.L', 'y', 80);
    useWorkspaceStore.getState().setCamera({ position: [2, 1.5, 3], target: [0, 1, 0] });
    expect(useProjectStore.getState().status).toBe('unsaved');
    await new Promise((r) => setTimeout(r, AUTOSAVE_MS + 150));
    await saveNow();
    expect(useProjectStore.getState().status).toBe('saved');
    const id = useProjectStore.getState().id;

    await reload();
    expect(useProjectStore.getState().id).toBe(id);
    expect(useFigureStore.getState().pose).toEqual({ ...ARM.joints, 'forearm.L': { x: 5, y: 80, z: 0 } });
    expect(useFigureStore.getState().hips).toEqual(ARM.hips);
    expect(useWorkspaceStore.getState().camera).toEqual({ position: [2, 1.5, 3], target: [0, 1, 0] });
    // Loading is not an undoable edit.
    expect(undo()).toBe(false);
  });

  it('every part of the figure counts as an edit: a face expression alone is autosaved', async () => {
    useFigureStore.getState().setFace({ expression: 'serene', amount: 0.6 });
    expect(useProjectStore.getState().status).toBe('unsaved');
    await saveNow();
    await reload();
    expect(useFigureStore.getState().face).toEqual({ expression: 'serene', amount: 0.6 });
  });

  it('a camera move during a new project\'s first save is written afterwards, not left unsaved', async () => {
    setJointAxis('forearm.L', 'y', 40);
    const first = saveNow();
    // Wait until the write is in flight; the project is not yet persisted.
    while (useProjectStore.getState().status !== 'saving') await Promise.resolve();
    expect(useProjectStore.getState().persisted).toBe(false);
    useWorkspaceStore.getState().setCamera({ position: [3, 1, 2], target: [0, 1, 0] });
    await first;
    expect(useProjectStore.getState().status).toBe('unsaved');
    // No further edits and no explicit save: autosave alone must finish the job.
    for (let i = 0; i < 20 && useProjectStore.getState().status !== 'saved'; i++) await new Promise((r) => setTimeout(r, AUTOSAVE_MS / 4));
    expect(useProjectStore.getState().status).toBe('saved');
    const stored = await projectRepository.get(useProjectStore.getState().id);
    expect(stored?.camera).toMatchObject({ position: [3, 1, 2], target: [0, 1, 0] });
  });

  it('names, lists and reopens projects', async () => {
    renameProject('  Nataraja study  ');
    await saveNow();
    const firstId = useProjectStore.getState().id;
    expect(useProjectStore.getState().name).toBe('Nataraja study');

    await newProject();
    applyPoseData(ARM);
    renameProject('Second');
    await saveNow();
    expect(useProjectStore.getState().projects.map((p) => p.name).sort()).toEqual(['Nataraja study', 'Second']);

    await openProject(firstId);
    expect(useProjectStore.getState().name).toBe('Nataraja study');
    // A new project's figure stands relaxed (post-roadmap review #3).
    expect(useFigureStore.getState().pose).toEqual(START);
  });

  it('duplicates without sharing mutable state', async () => {
    applyPoseData(ARM);
    await saveNow();
    const originalId = useProjectStore.getState().id;
    const copyId = (await duplicateProject(originalId))!;
    expect(copyId).not.toBe(originalId);

    setJointAxis('forearm.L', 'y', 10); // edit the original after duplicating
    await saveNow();
    const copy = (await projectRepository.get(copyId))!;
    expect(copy.name).toMatch(/copy/);
    expect(copy.figures[0]!.pose.joints['forearm.L']).toEqual({ x: 5, y: 70, z: 0 });
    expect(copy.figures[0]!.id).not.toBe(captureProject().figures[0]!.id);
  });

  it('deleting the open project starts a new one; recovery no longer points at it', async () => {
    applyPoseData(ARM);
    await saveNow();
    const id = useProjectStore.getState().id;
    await deleteProject(id);
    expect(useProjectStore.getState().id).not.toBe(id);
    expect(useProjectStore.getState().persisted).toBe(false);
    expect(await projectRepository.get(id)).toBeNull();
    await reload();
    expect(useFigureStore.getState().pose).toEqual(START);
  });
});

describe('import / export', () => {
  it('an exported project imports into a fresh browser and reproduces the composition', async () => {
    applyPoseData(ARM);
    useFigureStore.getState().setTransform({ position: [0.5, 0, -1], rotation: [0, 45, 0] });
    useWorkspaceStore.getState().toggleGrid();
    useFigureStore.getState().setBodyModel('ubc-female');
    renameProject('Exported');
    const exported = JSON.stringify(captureProject());

    // A different browser: empty storage, nothing carried over.
    await saveNow();
    await closeDatabase();
    globalThis.indexedDB = new IDBFactory();
    localStorage.clear();
    await boot();
    expect(useFigureStore.getState().pose).toEqual(START);

    expect(await importProjectText(exported)).toBe(true);
    const f = useFigureStore.getState();
    expect(f.pose).toEqual(ARM.joints);
    expect(f.hips).toEqual(ARM.hips);
    expect(f.transform).toEqual({ position: [0.5, 0, -1], rotation: [0, 45, 0] });
    expect(f.bodyModelId).toBe('ubc-female');
    expect(useWorkspaceStore.getState().showGrid).toBe(false);
    expect(useProjectStore.getState()).toMatchObject({ name: 'Exported', persisted: true });
    expect(await projectRepository.list()).toHaveLength(1);
  });

  it('importing a project whose id already exists creates a copy rather than overwriting', async () => {
    applyPoseData(ARM);
    await saveNow();
    const text = JSON.stringify(captureProject());
    const id = useProjectStore.getState().id;
    expect(await importProjectText(text)).toBe(true);
    expect(useProjectStore.getState().id).not.toBe(id);
    expect(useProjectStore.getState().name).toMatch(/imported/);
    expect(await projectRepository.list()).toHaveLength(2);
  });

  it('a crowd (Phase 15.9) is saved and restored; it goes with its figures, and undo brings it back', async () => {
    const first = useCompositionStore.getState().activeId;
    const second = addFigure()!;
    const host: CrowdGroup = { id: 'host', name: 'The host', of: [first, second], at: [3, -9], width: 10, depth: 5, facing: -90, spread: 25, count: 24, seed: 4, mirror: true };
    useCompositionStore.setState({ crowd: [host] });
    const exported = JSON.stringify(captureProject());
    expect(JSON.parse(exported).scene.crowd).toEqual([host]);

    await saveNow();
    await closeDatabase();
    globalThis.indexedDB = new IDBFactory();
    localStorage.clear();
    await boot();
    expect(useCompositionStore.getState().crowd).toEqual([]);
    expect(await importProjectText(exported)).toBe(true);
    expect(useCompositionStore.getState().crowd).toEqual([host]);

    // Without a figure it copied, a crowd copies the rest; without any, it goes.
    expect(removeFigure(second)).toBe(true);
    expect(useCompositionStore.getState().crowd).toEqual([{ ...host, of: [first] }]);
    undo();
    expect(useCompositionStore.getState().crowd).toEqual([host]);
    useCompositionStore.setState({ crowd: [{ ...host, of: [second] }] });
    expect(removeFigure(second)).toBe(true);
    expect(useCompositionStore.getState().crowd).toEqual([]);

    // A file whose crowd copies a figure it does not have is refused.
    const broken = JSON.parse(exported);
    broken.scene.crowd[0].of = ['nobody'];
    expect(await importProjectText(JSON.stringify(broken))).toBe(false);
  });

  it('rejects invalid project files without touching the current work', async () => {
    applyPoseData(ARM);
    expect(await importProjectText('{"format":"akriti.project","version":1}')).toBe(false);
    expect(useProjectStore.getState().notice?.kind).toBe('error');
    expect(useFigureStore.getState().pose).toEqual(ARM.joints);
  });

  it('pose files apply to the current figure as one undoable step', () => {
    applyPoseData(ARM);
    const text = JSON.stringify(capturePose());
    applyPoseData({ joints: {}, hips: [0, 0, 0] });
    expect(importPoseText(text)).toBe(true);
    expect(useFigureStore.getState().pose).toEqual(ARM.joints);
    undo();
    expect(useFigureStore.getState().pose).toEqual({});
    expect(importPoseText('nope')).toBe(false);
    expect(useProjectStore.getState().notice?.message).toMatch(/not valid JSON/);
  });
});
