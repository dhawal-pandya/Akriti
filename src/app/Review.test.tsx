import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FirstRunHint } from '../components/layout/FirstRunHint';
import { ViewportControls } from '../components/layout/ViewportControls';
import { startingPose } from '../data/presets/startingPose';
import { blankProject } from '../features/projects/projectDocument';
import { addScene, loadScene } from '../features/projects/projectService';
import { allFigures } from '../features/figures/compositionActions';
import { undo } from '../store/historyStore';
import { setJointAxis } from '../features/posing/poseActions';
import { useCompositionStore } from '../store/compositionStore';
import { useFigureStore } from '../store/figureStore';
import { clearHistory } from '../store/historyStore';
import { useProjectStore } from '../store/projectStore';
import { useWorkspaceStore } from '../store/workspaceStore';
import { App } from './App';
import { addAttachment } from '../features/accessories/attachmentActions';
import { registerFigureRuntime, type FigureRuntime } from '../engine/scene/figureRuntime';
import { handleShortcut } from './shortcuts';
import { LibraryPanel } from '../components/panels/LibraryPanel';

// Roadmap 1's post-roadmap review: the first-time user's friction, fixed.
const initial = { figure: useFigureStore.getState(), workspace: useWorkspaceStore.getState(), project: useProjectStore.getState(), composition: useCompositionStore.getState() };

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  useFigureStore.setState(initial.figure, true);
  useCompositionStore.setState(initial.composition, true);
  useWorkspaceStore.setState({ ...initial.workspace, inspectorOpen: false, libraryOpen: false }, true);
  useProjectStore.setState({ ...initial.project, name: blankProject().name, status: 'new' }, true);
  clearHistory();
  localStorage.clear();
});

describe('post-roadmap review', () => {
  it('#6: before the first change, the save status is a promise, not a warning', () => {
    render(<App />);
    const status = screen.getByTestId('save-status');
    expect(status.textContent).toContain('Saves automatically on this device');
    expect(status.textContent).not.toMatch(/Not saved/);
    expect(status.getAttribute('title')).toBe('Saves automatically on this device');
  });

  it('#5: the viewport bar says what each button does', () => {
    render(<ViewportControls />);
    expect(screen.getByTestId('library-toggle').textContent).toBe('Library');
    expect(screen.getByTestId('camera-reset').textContent).toBe('Reset view');
    expect(screen.getByTestId('views-toggle').textContent).toBe('Views');
  });

  it('#3: a new project and a new figure stand relaxed; the first-run hint starts from a scene', async () => {
    const doc = blankProject();
    const start = startingPose(doc.figures[0]!.bodyModelId);
    expect(doc.figures[0]!.pose.joints).toEqual(start.joints);
    // Relaxed: the arms down by the sides, not out in a T.
    expect(Math.abs(start.joints['upperArm.L']!.z)).toBeGreaterThan(60);
    expect(Math.abs(start.joints['upperArm.R']!.z)).toBeGreaterThan(60);

    render(<FirstRunHint />);
    await userEvent.setup().click(screen.getByTestId('hint-start-from-scene'));
    const w = useWorkspaceStore.getState();
    expect(w.libraryOpen).toBe(true);
    expect(w.libraryTab).toBe('scene');
    expect(w.sceneSection).toBe('presets');
    expect(screen.queryByTestId('first-run-hint')).toBeNull();
    expect(localStorage.getItem('akriti.hint.seen')).toBe('1');
  });

  it('#7: the scene-loaded notice offers Undo, which brings back the figures and the name, while it still applies', async () => {
    render(<App />);
    act(() => setJointAxis('head', 'y', 20));
    clearHistory();
    act(() => setJointAxis('head', 'y', 25));
    const before = structuredClone(useFigureStore.getState().pose);
    const name = useProjectStore.getState().name;
    act(() => void loadScene('single.swordsman'));
    expect(useProjectStore.getState().name).not.toBe(name);
    const undoButton = await screen.findByTestId('notice-action');
    expect(undoButton.textContent).toBe('Undo');
    await userEvent.setup().click(undoButton);
    expect(useFigureStore.getState().pose).toEqual(before);
    expect(useProjectStore.getState().name).toBe(name);
    expect(screen.queryByTestId('notice')).toBeNull();

    // Once something else has changed, Undo in the notice would undo that instead: it is not offered.
    act(() => void loadScene('single.swordsman'));
    expect(screen.getByTestId('notice-action')).toBeTruthy();
    act(() => setJointAxis('head', 'y', 30));
    expect(screen.queryByTestId('notice-action')).toBeNull();
    expect(screen.getByTestId('notice').textContent).toMatch(/Loaded/);
  });

  it('#12: keys on a laptop: E and C switch modes, F focuses the selection, Delete removes an item, ? lists them', () => {
    const key = (k: string, init: KeyboardEventInit = {}, target?: HTMLElement) => {
      const e = new KeyboardEvent('keydown', { key: k, cancelable: true, ...init });
      if (target) Object.defineProperty(e, 'target', { value: target });
      return handleShortcut(e);
    };
    const w = () => useWorkspaceStore.getState();
    expect(key('e')).toBe(true);
    expect(w().mode).toBe('edit');
    expect(key('c')).toBe(true);
    expect(w().mode).toBe('camera');

    // F: the selected joint's place (from the figure on screen), else the figures.
    const off = registerFigureRuntime({ bodyModelId: 'ubc-male', withProbe: (fn) => fn(null as never), groundedHipsY: () => 0, jointWorld: (id) => (id === 'hand.L' ? [0.8, 1.4, 0] : null) } as FigureRuntime);
    act(() => w().select({ kind: 'joint', jointId: 'hand.L' }));
    key('f');
    expect(w().focusRequest?.target).toEqual([0.8, 1.4, 0]);
    act(() => w().select(null));
    key('f');
    expect(w().focusRequest?.target).toBeNull();
    off();

    // Delete removes the selected item (one undo step), and nothing else.
    const id = addAttachment('trishul')!;
    act(() => w().select({ kind: 'attachment', id }));
    expect(key('Delete')).toBe(true);
    expect(useFigureStore.getState().attachments.some((a) => a.id === id)).toBe(false);
    act(() => w().select({ kind: 'joint', jointId: 'head' }));
    const before = useFigureStore.getState().attachments.length;
    expect(key('Backspace')).toBe(false);
    expect(useFigureStore.getState().attachments.length).toBe(before);

    // Typing in a field is typing, not a shortcut.
    act(() => w().setMode('camera'));
    const field = document.createElement('input');
    expect(key('e', {}, field)).toBe(false);
    expect(w().mode).toBe('camera');

    expect(key('?')).toBe(true);
    expect(w().settingsOpen).toBe('view');
  });

  it('#10: one search across the library; a result does what it does in its own tab', async () => {
    useWorkspaceStore.setState({ libraryOpen: true, libraryTab: 'body' });
    const user = userEvent.setup();
    render(<LibraryPanel />);
    await user.click(screen.getByTestId('library-search-toggle'));
    const field = screen.getByTestId('library-search');
    expect(document.activeElement).toBe(field);
    await user.type(field, 'trishul');
    // Results from several tabs at once.
    expect(screen.getByTestId('search-item-trishul')).toBeTruthy();
    expect(screen.getByTestId('search-gesture-trishula')).toBeTruthy();
    // An item goes in a free hand, as its own tab's suggested hand would.
    await user.click(screen.getByTestId('search-item-trishul'));
    const held = useFigureStore.getState().attachments.find((a) => a.assetId === 'trishul');
    expect(held?.target.jointId).toMatch(/^hand\./);
    // A pose applies.
    await user.clear(field);
    await user.type(field, 'tree');
    const before = useFigureStore.getState().pose;
    await user.click(screen.getByTestId('search-pose-yoga.tree'));
    expect(useFigureStore.getState().pose).not.toEqual(before);
    expect(useFigureStore.getState().pose['thigh.L'] ?? useFigureStore.getState().pose['thigh.R']).toBeDefined();
    expect(screen.getByTestId('search-pose-yoga.tree').getAttribute('aria-pressed')).toBe('true');
    // Nothing found says so; Escape closes the search and the tabs come back.
    await user.clear(field);
    await user.type(field, 'xyzzy');
    expect(screen.getByTestId('library-search-empty').textContent).toContain('xyzzy');
    await user.keyboard('{Escape}');
    expect(screen.queryByTestId('library-search')).toBeNull();
    expect(screen.getByTestId('library-tab-body')).toBeTruthy();
  });

  it('#8: a scene\'s figures can join the ones here instead of replacing them, as one undo step', () => {
    setJointAxis('forearm.L', 'x', 40);
    const mine = useCompositionStore.getState().activeId;
    const myPose = structuredClone(useFigureStore.getState().pose);
    const lighting = useWorkspaceStore.getState().lighting;
    expect(addScene('gentle.hug')).toBe(true);
    const c = useCompositionStore.getState();
    expect(c.figures).toHaveLength(3);
    // The figure here is untouched and still the one being edited.
    expect(c.activeId).toBe(mine);
    expect(useFigureStore.getState().pose).toEqual(myPose);
    expect(useWorkspaceStore.getState().lighting).toBe(lighting);
    // The scene's figures stand to the right, with their contacts remapped to them.
    const added = allFigures().filter((f) => f.id !== mine);
    expect(added).toHaveLength(2);
    for (const f of added) expect(f.data.transform.position[0]).toBeGreaterThan(1);
    expect(c.links).toHaveLength(4);
    for (const l of c.links) {
      expect(added.some((f) => f.id === l.from)).toBe(true);
      expect(added.some((f) => f.id === l.to)).toBe(true);
    }
    // Added twice: fresh ids, further right.
    expect(addScene('gentle.hug')).toBe(true);
    const twice = allFigures();
    expect(new Set(twice.map((f) => f.id)).size).toBe(5);
    expect(Math.min(...twice.slice(3).map((f) => f.data.transform.position[0]))).toBeGreaterThan(Math.max(...added.map((f) => f.data.transform.position[0])));
    expect(useProjectStore.getState().notice?.action?.label).toBe('Undo');
    // Undo takes away only what was added.
    undo();
    undo();
    expect(useCompositionStore.getState().figures.map((f) => f.id)).toEqual([mine]);
    expect(useCompositionStore.getState().links).toEqual([]);
  });

  it('#8: a phone keeps to one figure', () => {
    const original = window.matchMedia;
    window.matchMedia = ((q: string) => ({ matches: q.includes('coarse'), media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
    const screen0 = vi.spyOn(window.screen, 'width', 'get').mockReturnValue(390);
    expect(addScene('gentle.hug')).toBe(false);
    expect(useCompositionStore.getState().figures).toHaveLength(1);
    expect(useProjectStore.getState().notice?.message).toMatch(/one figure/);
    window.matchMedia = original;
    screen0.mockRestore();
  });

  it('#13: light drawing for older phones is a saved device setting in Settings → View', async () => {
    render(<App />);
    act(() => useWorkspaceStore.getState().openSettings('view'));
    const toggle = await screen.findByTestId('light-drawing-toggle');
    expect(useWorkspaceStore.getState().lightDrawing).toBe(false);
    await userEvent.setup().click(toggle);
    expect(useWorkspaceStore.getState().lightDrawing).toBe(true);
    expect(localStorage.getItem('akriti.lightDrawing')).toBe('on');
  });
});
