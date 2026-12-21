import { beforeEach, describe, expect, it } from 'vitest';
import { enforceLimits, limbJoints, resetLimb, setJoint, setJointAxis } from '../features/posing/poseActions';
import type { Pose } from '../types/pose';
import { useFigureStore } from './figureStore';
import { useWorkspaceStore } from './workspaceStore';

const initialFigure = useFigureStore.getState();
const initialWorkspace = useWorkspaceStore.getState();

beforeEach(() => {
  useFigureStore.setState(initialFigure, true);
  useWorkspaceStore.setState(initialWorkspace, true);
  localStorage.clear();
});

const SAMPLE: Pose = { 'upperArm.L': { x: 0, y: 10, z: -60 }, 'forearm.L': { x: 0, y: 45, z: 0 } };

describe('figureStore', () => {
  it('rejects unknown body models instead of entering a broken state', () => {
    expect(() => useFigureStore.getState().setBodyModel('does-not-exist')).toThrow(/Unknown body model/);
    expect(useFigureStore.getState().bodyModelId).toBe(initialFigure.bodyModelId);
  });

  it('switching models resets load status and rig report', () => {
    useFigureStore.getState().reportModelReady({
      mappingId: 'x',
      totalBones: 1,
      mapped: [],
      missingRequired: [],
      missingOptional: [],
      unmappedSourceBones: [],
      supported: true,
    });
    useFigureStore.getState().setBodyModel('ubc-female');
    const s = useFigureStore.getState();
    expect(s.bodyModelId).toBe('ubc-female');
    expect(s.modelStatus).toBe('loading');
    expect(s.rigReport).toBeNull();
  });

  it('stores a copy of a pose, so source data cannot be mutated through the store', () => {
    useFigureStore.getState().setPose(SAMPLE);
    const stored = useFigureStore.getState().pose;
    expect(stored).toEqual(SAMPLE);
    stored['upperArm.L']!.x = 999;
    expect(SAMPLE['upperArm.L']!.x).toBe(0);
  });

  it('keeps poses sparse: a joint rotated back to zero is removed', () => {
    useFigureStore.getState().setJointRotation('neck', { x: 10, y: 0, z: 0 });
    expect(useFigureStore.getState().pose.neck).toEqual({ x: 10, y: 0, z: 0 });
    useFigureStore.getState().setJointRotation('neck', { x: 0, y: 0, z: 0 });
    expect('neck' in useFigureStore.getState().pose).toBe(false);
  });

  it('keeps the whole-figure transform separate from joint rotations', () => {
    useFigureStore.getState().setPose(SAMPLE);
    useFigureStore.getState().setTransform({ position: [1, 0, -2], rotation: [0, 90, 0] });
    expect(useFigureStore.getState().pose).toEqual(SAMPLE);
    useFigureStore.getState().resetTransform();
    expect(useFigureStore.getState().transform).toEqual({ position: [0, 0, 0], rotation: [0, 0, 0] });
    expect(useFigureStore.getState().pose).toEqual(SAMPLE);
  });

  it('records load errors', () => {
    useFigureStore.getState().reportModelError('404');
    expect(useFigureStore.getState()).toMatchObject({ modelStatus: 'error', modelError: '404' });
  });
});

describe('pose actions', () => {
  it('clamps to anatomical limits when limits are on', () => {
    setJoint('shin.L', { x: 175, y: 0, z: 0 });
    expect(useFigureStore.getState().pose['shin.L']!.x).toBe(150);
  });

  it('allows any rotation when limits are off, and re-clamps when turned back on', () => {
    useWorkspaceStore.getState().setLimitsEnabled(false);
    setJoint('shin.L', { x: 175, y: 0, z: 0 });
    expect(useFigureStore.getState().pose['shin.L']!.x).toBe(175);
    useWorkspaceStore.getState().setLimitsEnabled(true);
    enforceLimits();
    expect(useFigureStore.getState().pose['shin.L']!.x).toBe(150);
  });

  it('sets a single axis without disturbing the others', () => {
    setJoint('upperArm.R', { x: 5, y: 10, z: 20 });
    setJointAxis('upperArm.R', 'y', 30);
    expect(useFigureStore.getState().pose['upperArm.R']).toEqual({ x: 5, y: 30, z: 20 });
  });

  it('ignores non-finite input', () => {
    setJoint('neck', { x: 10, y: 0, z: 0 });
    setJointAxis('neck', 'x', Number.NaN);
    expect(useFigureStore.getState().pose.neck!.x).toBe(10);
  });

  it('reset limb clears the joint and all its descendants only', () => {
    expect(limbJoints('upperArm.L')).toEqual(expect.arrayContaining(['upperArm.L', 'forearm.L', 'hand.L', 'index3.L']));
    expect(limbJoints('upperArm.L')).not.toContain('clavicle.L');
    useFigureStore.getState().setPose({ ...SAMPLE, 'clavicle.L': { x: 0, y: 0, z: 10 }, neck: { x: 5, y: 0, z: 0 } });
    resetLimb('upperArm.L');
    expect(useFigureStore.getState().pose).toEqual({ 'clavicle.L': { x: 0, y: 0, z: 10 }, neck: { x: 5, y: 0, z: 0 } });
  });
});

describe('workspaceStore', () => {
  it('persists the theme to localStorage and the document class', () => {
    useWorkspaceStore.getState().setTheme('light');
    expect(localStorage.getItem('akriti.theme')).toBe('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    useWorkspaceStore.getState().toggleTheme();
    expect(useWorkspaceStore.getState().theme).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('selecting opens the inspector; deselecting leaves it as is', () => {
    useWorkspaceStore.getState().select({ kind: 'joint', jointId: 'head' });
    expect(useWorkspaceStore.getState().inspectorOpen).toBe(true);
    useWorkspaceStore.getState().select(null);
    expect(useWorkspaceStore.getState()).toMatchObject({ selection: null, inspectorOpen: true });
  });

  it('view requests carry an incrementing token so repeated requests re-trigger', () => {
    useWorkspaceStore.getState().requestView('front');
    const first = useWorkspaceStore.getState().viewRequest!;
    useWorkspaceStore.getState().requestView('front');
    expect(useWorkspaceStore.getState().viewRequest!.token).toBe(first.token + 1);
  });

  it('switching camera views or modes never changes the pose', () => {
    useFigureStore.getState().setPose(SAMPLE);
    useWorkspaceStore.getState().requestView('left');
    useWorkspaceStore.getState().setMode('edit');
    useWorkspaceStore.getState().requestCameraReset();
    expect(useFigureStore.getState().pose).toEqual(SAMPLE);
  });
});
