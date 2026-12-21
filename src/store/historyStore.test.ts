import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyPoseData, mirrorWholePose, resetJoint, setJointAxis } from '../features/posing/poseActions';
import { useFigureStore } from './figureStore';
import {
  asHistoryStep,
  beginHistoryGesture,
  clearHistory,
  COALESCE_MS,
  endHistoryGesture,
  HISTORY_LIMIT,
  redo,
  undo,
  useHistoryStore,
  withoutHistory,
} from './historyStore';
import { useWorkspaceStore } from './workspaceStore';

const initialFigure = useFigureStore.getState();
const initialWorkspace = useWorkspaceStore.getState();
let now = 1_000_000;
const tick = (ms: number) => {
  now += ms;
  vi.setSystemTime(now);
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(now);
  useFigureStore.setState(initialFigure, true);
  useWorkspaceStore.setState(initialWorkspace, true);
  clearHistory();
});
afterEach(() => vi.useRealTimers());

const elbow = () => useFigureStore.getState().pose['forearm.L']?.y ?? 0;

describe('undo / redo', () => {
  it('undoes and redoes separate edits in order', () => {
    setJointAxis('forearm.L', 'y', 30);
    tick(COALESCE_MS + 1);
    setJointAxis('forearm.L', 'y', 60);
    expect(useHistoryStore.getState().past).toHaveLength(2);
    expect(undo()).toBe(true);
    expect(elbow()).toBe(30);
    expect(undo()).toBe(true);
    expect(elbow()).toBe(0);
    expect(undo()).toBe(false);
    expect(redo()).toBe(true);
    expect(elbow()).toBe(30);
    expect(redo()).toBe(true);
    expect(elbow()).toBe(60);
    expect(redo()).toBe(false);
  });

  it('merges a rapid burst (a slider drag) into one step', () => {
    for (let v = 1; v <= 40; v++) {
      setJointAxis('forearm.L', 'y', v);
      tick(16);
    }
    expect(useHistoryStore.getState().past).toHaveLength(1);
    undo();
    expect(elbow()).toBe(0);
  });

  it('a gizmo gesture is one step even with pauses longer than the merge window', () => {
    beginHistoryGesture();
    setJointAxis('forearm.L', 'y', 10);
    tick(COALESCE_MS * 3);
    setJointAxis('forearm.L', 'y', 50);
    endHistoryGesture();
    expect(useHistoryStore.getState().past).toHaveLength(1);
    setJointAxis('forearm.L', 'y', 70); // right after the gesture: a new step
    expect(useHistoryStore.getState().past).toHaveLength(2);
    undo();
    expect(elbow()).toBe(50);
    undo();
    expect(elbow()).toBe(0);
  });

  it('discrete actions are always their own step, even straight after a slider change', () => {
    setJointAxis('forearm.L', 'y', 45);
    resetJoint('forearm.L');
    expect(useHistoryStore.getState().past).toHaveLength(2);
    undo();
    expect(elbow()).toBe(45);
  });

  it('presets and mirror are undoable, including the hips', () => {
    applyPoseData({ joints: { 'shin.L': { x: 90, y: 0, z: 0 } }, hips: [0.1, -0.4, 0] });
    mirrorWholePose();
    expect(useFigureStore.getState().hips).toEqual([-0.1, -0.4, 0]);
    undo();
    expect(useFigureStore.getState().hips).toEqual([0.1, -0.4, 0]);
    undo();
    expect(useFigureStore.getState().hips).toEqual([0, 0, 0]);
    expect(useFigureStore.getState().pose).toEqual({});
  });

  it('a new edit after undo discards the redo branch', () => {
    setJointAxis('forearm.L', 'y', 30);
    undo();
    setJointAxis('forearm.L', 'y', 10);
    expect(useHistoryStore.getState().future).toHaveLength(0);
    expect(redo()).toBe(false);
  });

  it('covers placement and body model too', () => {
    asHistoryStep(() => useFigureStore.getState().setTransform({ position: [1, 0, 0] }));
    asHistoryStep(() => useFigureStore.getState().setBodyModel('ubc-female'));
    undo();
    expect(useFigureStore.getState().bodyModelId).toBe(initialFigure.bodyModelId);
    undo();
    expect(useFigureStore.getState().transform.position).toEqual([0, 0, 0]);
  });

  it('withoutHistory changes are not recorded; clearHistory forgets everything', () => {
    withoutHistory(() => useFigureStore.getState().setPose({ head: { x: 10, y: 0, z: 0 } }));
    expect(useHistoryStore.getState().past).toHaveLength(0);
    setJointAxis('forearm.L', 'y', 30);
    clearHistory();
    expect(undo()).toBe(false);
  });

  it(`keeps at most ${HISTORY_LIMIT} steps`, () => {
    for (let i = 0; i < HISTORY_LIMIT + 20; i++) asHistoryStep(() => setJointAxis('forearm.L', 'y', (i % 100) + 1));
    expect(useHistoryStore.getState().past).toHaveLength(HISTORY_LIMIT);
  });
});
