import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useFigureStore } from '../store/figureStore';
import { useWorkspaceStore } from '../store/workspaceStore';
import { App } from './App';

// jsdom has no WebGL: these tests exercise the shell, inspector and its
// state wiring. The real 3D path is covered by Playwright (e2e/).
const initialFigure = useFigureStore.getState();
const initialWorkspace = useWorkspaceStore.getState();

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  useFigureStore.setState(initialFigure, true);
  useWorkspaceStore.setState({ ...initialWorkspace, inspectorOpen: false, theme: 'dark' }, true);
});

/** The inspector belongs to Edit mode: entering Edit mode opens it (the 📷/✋ switch is drawn over the 3D view, absent without WebGL). */
const openInspector = async () => {
  act(() => useWorkspaceStore.getState().setMode('edit'));
};
const slider = (axis: string) => within(screen.getByTestId(`axis-${axis}`)).getByRole('slider');
const numberField = (axis: string) => within(screen.getByTestId(`axis-${axis}`)).getByRole('spinbutton');

describe('App shell', () => {
  it('stays usable and explains the problem when WebGL is unavailable', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: /Akriti/ })).toBeInTheDocument();
    expect(screen.getByTestId('renderer-unavailable')).toHaveTextContent(/does not support WebGL/);
  });

  it('toggles the theme', async () => {
    render(<App />);
    await userEvent.click(screen.getByTestId('theme-toggle'));
    expect(useWorkspaceStore.getState().theme).toBe('light');
  });

  it('opens and closes the inspector', async () => {
    render(<App />);
    await openInspector();
    expect(screen.getByTestId('inspector')).toBeInTheDocument();
    expect(screen.getByTestId('selection-hint')).toBeInTheDocument();
    await userEvent.click(within(screen.getByTestId('inspector')).getByRole('button', { name: 'Close inspector' }));
    expect(screen.queryByTestId('inspector')).not.toBeInTheDocument();
    // Camera mode never shows the inspector.
    act(() => useWorkspaceStore.getState().setMode('camera'));
    act(() => useWorkspaceStore.setState({ inspectorOpen: true }));
    expect(screen.queryByTestId('inspector')).not.toBeInTheDocument();
  });

  it('switches body model in Body → Type', async () => {
    useWorkspaceStore.setState({ libraryOpen: true, libraryTab: 'body', bodySection: 'type' });
    render(<App />);
    await userEvent.click(screen.getByTestId('body-model-ubc-female'));
    expect(useFigureStore.getState().bodyModelId).toBe('ubc-female');
  });
});

describe('joint inspector', () => {
  it('selecting a joint from the list shows its anatomical controls', async () => {
    render(<App />);
    await openInspector();
    await userEvent.click(screen.getByTestId('joint-upperArm.L'));
    expect(useWorkspaceStore.getState().selection).toEqual({ kind: 'joint', jointId: 'upperArm.L' });
    expect(screen.getByTestId('selected-joint-label')).toHaveTextContent('Left shoulder');
    expect(screen.getByTestId('axis-z')).toHaveTextContent('Raise / lower');
    expect(screen.getByTestId('axis-y')).toHaveTextContent('Swing forward / back');
    expect(screen.getByTestId('axis-x')).toHaveTextContent('Twist');
  });

  it('sliders and number fields write the same pose state', () => {
    useWorkspaceStore.setState({ selection: { kind: 'joint', jointId: 'forearm.R' }, inspectorOpen: true, mode: 'edit' });
    render(<App />);
    fireEvent.change(slider('y'), { target: { value: '80' } });
    expect(useFigureStore.getState().pose['forearm.R']).toEqual({ x: 0, y: 80, z: 0 });
    fireEvent.change(numberField('y'), { target: { value: '95' } });
    expect(useFigureStore.getState().pose['forearm.R']!.y).toBe(95);
    expect(slider('y')).toHaveValue('95');
  });

  it('respects limits in the slider range, and widens it when limits are off', async () => {
    useWorkspaceStore.setState({ selection: { kind: 'joint', jointId: 'shin.L' }, inspectorOpen: true, mode: 'edit' });
    render(<App />);
    expect(slider('x')).toHaveAttribute('max', '150');
    act(() => useWorkspaceStore.getState().openSettings('view'));
    await userEvent.click(screen.getByTestId('limits-toggle'));
    act(() => useWorkspaceStore.getState().closeSettings());
    expect(slider('x')).toHaveAttribute('max', '180');
  });

  it('resets a joint and a limb', async () => {
    useFigureStore.getState().setPose({ 'upperArm.L': { x: 0, y: 0, z: 30 }, 'forearm.L': { x: 0, y: 40, z: 0 }, neck: { x: 5, y: 0, z: 0 } });
    useWorkspaceStore.setState({ selection: { kind: 'joint', jointId: 'upperArm.L' }, inspectorOpen: true, mode: 'edit' });
    render(<App />);
    await userEvent.click(screen.getByTestId('reset-joint'));
    expect(useFigureStore.getState().pose).toEqual({ 'forearm.L': { x: 0, y: 40, z: 0 }, neck: { x: 5, y: 0, z: 0 } });
    await userEvent.click(screen.getByTestId('reset-limb'));
    expect(useFigureStore.getState().pose).toEqual({ neck: { x: 5, y: 0, z: 0 } });
  });

  it('marks posed joints in the list', () => {
    useFigureStore.getState().setPose({ 'thigh.R': { x: 20, y: 0, z: 0 } });
    useWorkspaceStore.setState({ inspectorOpen: true, mode: 'edit' });
    render(<App />);
    expect(within(screen.getByTestId('joint-thigh.R')).getByLabelText('posed')).toBeInTheDocument();
    expect(within(screen.getByTestId('joint-thigh.L')).queryByLabelText('posed')).toBeNull();
  });

  it('Escape clears the selection', async () => {
    useWorkspaceStore.setState({ selection: { kind: 'joint', jointId: 'head' }, inspectorOpen: true, mode: 'edit' });
    render(<App />);
    await userEvent.keyboard('{Escape}');
    expect(useWorkspaceStore.getState().selection).toBeNull();
  });
});

describe('whole-figure controls', () => {
  it('moves and rotates the figure without touching joint rotations', async () => {
    useFigureStore.getState().setPose({ head: { x: 10, y: 0, z: 0 } });
    useWorkspaceStore.setState({ inspectorOpen: true, mode: 'edit' });
    render(<App />);
    await userEvent.click(screen.getByTestId('select-figure'));
    fireEvent.change(within(screen.getByTestId('figure-position-x')).getByRole('slider'), { target: { value: '1.5' } });
    fireEvent.change(within(screen.getByTestId('figure-rotation-y')).getByRole('slider'), { target: { value: '45' } });
    expect(useFigureStore.getState().transform).toEqual({ position: [1.5, 0, 0], rotation: [0, 45, 0] });
    expect(useFigureStore.getState().pose).toEqual({ head: { x: 10, y: 0, z: 0 } });
    await userEvent.click(screen.getByTestId('reset-figure'));
    expect(useFigureStore.getState().transform.position).toEqual([0, 0, 0]);
  });
});
