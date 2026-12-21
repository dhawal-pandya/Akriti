import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_BODY_MODEL_ID } from '../data/models/bodyModels';
import { POSE_PRESET_MAP, presetPoseData } from '../data/presets/poses';
import { useFigureStore } from '../store/figureStore';
import { clearHistory } from '../store/historyStore';
import { useProjectStore } from '../store/projectStore';
import { useWorkspaceStore } from '../store/workspaceStore';
import { App } from './App';

// Pose library, undo/redo and the projects dialog (shell only; jsdom has no
// WebGL, so presets fall back to their stored hips height).
const initial = { figure: useFigureStore.getState(), workspace: useWorkspaceStore.getState(), project: useProjectStore.getState() };

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  useFigureStore.setState(initial.figure, true);
  useWorkspaceStore.setState({ ...initial.workspace, inspectorOpen: false, libraryOpen: false }, true);
  useProjectStore.setState({ ...initial.project, name: 'Study', status: 'saved' }, true);
  clearHistory();
});

const user = () => userEvent.setup();

describe('pose library', () => {
  it('applies a preset as editable data and keeps the preset itself unchanged', async () => {
    const u = user();
    render(<App />);
    await u.click(screen.getByTestId('library-toggle'));
    await u.click(screen.getByTestId('pose-category-everyday'));
    await u.click(screen.getByTestId('preset-everyday.kneeling'));
    const preset = POSE_PRESET_MAP.get('everyday.kneeling')!;
    const data = presetPoseData(preset, DEFAULT_BODY_MODEL_ID);
    const shin = preset.pose.joints['shin.L']!.x;
    expect(useFigureStore.getState().pose).toEqual(data.joints);
    expect(useFigureStore.getState().hips).toEqual(data.hips);

    // Edit the applied pose through the inspector.
    act(() => useWorkspaceStore.getState().select({ kind: 'joint', jointId: 'shin.L' }));
    const field = within(screen.getByTestId('axis-x')).getByRole('spinbutton');
    fireEvent.change(field, { target: { value: '45' } });
    expect(useFigureStore.getState().pose['shin.L']!.x).toBe(45);
    expect(preset.pose.joints['shin.L']!.x).toBe(shin);
  });

  it('reset and mirror act on the whole pose and are undoable from the top bar', async () => {
    const u = user();
    render(<App />);
    await u.click(screen.getByTestId('library-toggle'));
    await u.click(screen.getByTestId('pose-category-yoga'));
    await u.click(screen.getByTestId('preset-yoga.tree'));
    const tree = structuredClone(useFigureStore.getState().pose);

    await u.click(screen.getByTestId('mirror-pose'));
    expect(useFigureStore.getState().pose['thigh.R']).toEqual(tree['thigh.L']);
    expect(useFigureStore.getState().pose['thigh.L']).toBeUndefined();

    await u.click(screen.getByTestId('reset-pose'));
    expect(useFigureStore.getState().pose).toEqual({});

    await u.click(screen.getByTestId('undo'));
    await u.click(screen.getByTestId('undo'));
    expect(useFigureStore.getState().pose).toEqual(tree);
    await u.click(screen.getByTestId('redo'));
    expect(useFigureStore.getState().pose['thigh.R']).toEqual(tree['thigh.L']);
  });

  it('undo / redo buttons are disabled when there is nothing to undo or redo', () => {
    render(<App />);
    expect(screen.getByTestId('undo')).toBeDisabled();
    expect(screen.getByTestId('redo')).toBeDisabled();
  });

  it('keyboard shortcuts undo and redo, but not while typing in a text field', async () => {
    const u = user();
    render(<App />);
    await u.click(screen.getByTestId('library-toggle'));
    await u.click(screen.getByTestId('preset-basic.a-pose'));
    act(() => {
      fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    });
    expect(useFigureStore.getState().pose).toEqual({});
    act(() => {
      fireEvent.keyDown(window, { key: 'z', ctrlKey: true, shiftKey: true });
    });
    expect(useFigureStore.getState().pose['upperArm.L']).toBeDefined();

    await u.click(screen.getByTestId('project-menu'));
    fireEvent.keyDown(screen.getByTestId('project-name-input'), { key: 'z', ctrlKey: true });
    expect(useFigureStore.getState().pose['upperArm.L']).toBeDefined();
  });
});

describe('inspector additions', () => {
  it('copies a limb to the other side and moves the hips', async () => {
    const u = user();
    render(<App />);
    useFigureStore.getState().setPose({ 'upperArm.L': { x: 0, y: 20, z: -40 }, 'forearm.L': { x: 0, y: 90, z: 0 } });
    act(() => useWorkspaceStore.getState().select({ kind: 'joint', jointId: 'upperArm.L' }));
    await u.click(screen.getByTestId('copy-to-other-side'));
    expect(useFigureStore.getState().pose['forearm.R']).toEqual({ x: 0, y: 90, z: 0 });

    act(() => useWorkspaceStore.getState().select({ kind: 'joint', jointId: 'pelvis' }));
    fireEvent.change(within(screen.getByTestId('hips-1')).getByRole('spinbutton'), { target: { value: '-0.3' } });
    expect(useFigureStore.getState().hips[1]).toBe(-0.3);
    await u.click(screen.getByTestId('reset-hips'));
    expect(useFigureStore.getState().hips).toEqual([0, 0, 0]);
  });
});

describe('projects dialog', () => {
  it('shows the project name and save status, and renames on blur', async () => {
    const u = user();
    render(<App />);
    expect(screen.getByTestId('project-name')).toHaveTextContent('Study');
    expect(screen.getAllByTestId('save-status')[0]).toHaveTextContent('Saved');
    await u.click(screen.getByTestId('project-menu'));
    const input = screen.getByTestId('project-name-input');
    await u.clear(input);
    await u.type(input, 'Durga sketch');
    await u.tab();
    expect(useProjectStore.getState().name).toBe('Durga sketch');
    expect(screen.getByTestId('project-name')).toHaveTextContent('Durga sketch');
  });

  it('closes with Escape without clearing the selection', async () => {
    const u = user();
    render(<App />);
    act(() => useWorkspaceStore.getState().select({ kind: 'joint', jointId: 'head' }));
    await u.click(screen.getByTestId('project-menu'));
    await u.keyboard('{Escape}');
    expect(screen.queryByTestId('projects-dialog')).toBeNull();
    expect(useWorkspaceStore.getState().selection).toEqual({ kind: 'joint', jointId: 'head' });
  });
});
