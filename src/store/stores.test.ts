import { beforeEach, describe, expect, it } from 'vitest';
import { RIG_CHECK_POSE } from '../data/presets/rigCheckPose';
import { useFigureStore } from './figureStore';
import { useWorkspaceStore } from './workspaceStore';

const initialFigure = useFigureStore.getState();
const initialWorkspace = useWorkspaceStore.getState();

beforeEach(() => {
  useFigureStore.setState(initialFigure, true);
  useWorkspaceStore.setState(initialWorkspace, true);
  localStorage.clear();
});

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

  it('stores a copy of a pose, so preset data cannot be mutated through the store', () => {
    useFigureStore.getState().setPose(RIG_CHECK_POSE);
    const stored = useFigureStore.getState().pose;
    expect(stored).toEqual(RIG_CHECK_POSE);
    expect(stored).not.toBe(RIG_CHECK_POSE);
    stored['upperArm.L']!.x = 999;
    expect(RIG_CHECK_POSE['upperArm.L']!.x).not.toBe(999);
  });

  it('resetPose returns to the rest pose', () => {
    useFigureStore.getState().setPose(RIG_CHECK_POSE);
    useFigureStore.getState().resetPose();
    expect(useFigureStore.getState().pose).toEqual({});
  });

  it('records load errors', () => {
    useFigureStore.getState().reportModelError('404');
    expect(useFigureStore.getState()).toMatchObject({ modelStatus: 'error', modelError: '404' });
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

  it('camera reset increments a token for the viewport to act on', () => {
    const before = useWorkspaceStore.getState().cameraResetToken;
    useWorkspaceStore.getState().requestCameraReset();
    expect(useWorkspaceStore.getState().cameraResetToken).toBe(before + 1);
  });
});
