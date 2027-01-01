import { beforeEach, describe, expect, it } from 'vitest';
import { CROWD_MAX } from '../../engine/crowd/crowdSpots';
import { useCompositionStore } from '../../store/compositionStore';
import { useFigureStore } from '../../store/figureStore';
import { clearHistory, redo, undo } from '../../store/historyStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { addFigure, activateFigure, placeFigure } from '../figures/compositionActions';
import { addCrowd, MAX_CROWDS, removeCrowd, setCrowdMirror, toggleCrowdFigure, updateCrowd, varyCrowd } from './crowdActions';
import { SCENE_TEMPLATE_MAP } from '../../data/scenes/sceneTemplates';
import { sceneDocument } from '../scenes/sceneDocument';
import { parseProjectDocument } from '../../persistence/migrations';

const initialFigure = useFigureStore.getState();
const initialWorkspace = useWorkspaceStore.getState();
const initialComposition = useCompositionStore.getState();

beforeEach(() => {
  useFigureStore.setState(initialFigure, true);
  useWorkspaceStore.setState(initialWorkspace, true);
  useCompositionStore.setState(initialComposition, true);
  clearHistory();
});

const crowd = () => useCompositionStore.getState().crowd;

describe('the Crowd panel\'s actions (Phase 15.9)', () => {
  it('adds a crowd of the figure in hand, behind the composition, facing as it does; one undo step', () => {
    const first = useCompositionStore.getState().activeId;
    useFigureStore.getState().setTransform({ position: [1, 0, 2], rotation: [0, -70, 0] });
    const id = addCrowd(undefined, () => 0.25)!;
    expect(crowd()).toHaveLength(1);
    const g = crowd()[0]!;
    expect(g).toMatchObject({ id, of: [first], facing: -70, at: [1, -4], seed: 250000, mirror: true, count: 24 });
    expect(g.name).toMatch(/^Crowd of /);
    undo();
    expect(crowd()).toEqual([]);
    redo();
    expect(crowd()[0]).toEqual(g);
  });

  it('copies the figures chosen in the outline, several at once', () => {
    const first = useCompositionStore.getState().activeId;
    const second = addFigure()!;
    placeFigure(second, { position: [-3, 0, -5], rotation: [0, 0, 0] });
    activateFigure(first);
    useWorkspaceStore.getState().setFigureGroup([first, second]);
    addCrowd();
    expect(crowd()[0]!.of).toEqual([first, second]);
    // Set back behind the farthest figure.
    expect(crowd()[0]!.at[1]).toBeCloseTo(-11, 5);
    expect(crowd()[0]!.name).toBe('Crowd 1');
  });

  it('at most MAX_CROWDS', () => {
    for (let i = 0; i < MAX_CROWDS; i++) expect(addCrowd()).not.toBeNull();
    expect(addCrowd()).toBeNull();
    expect(crowd()).toHaveLength(MAX_CROWDS);
  });

  it('keeps its values to the limits, angles wrapped', () => {
    const id = addCrowd()!;
    updateCrowd(id, { count: 500, width: 0, depth: 99, facing: 270, spread: -5, at: [100, -100], name: '  ' });
    expect(crowd()[0]).toMatchObject({ count: CROWD_MAX, width: 2, depth: 40, facing: -90, spread: 0, at: [60, -60] });
    expect(crowd()[0]!.name).toMatch(/^Crowd of /);
  });

  it('figures copied in and out, never none; Vary a new seed; mirroring and removal each a step', () => {
    const first = useCompositionStore.getState().activeId;
    const second = addFigure()!;
    activateFigure(first);
    const id = addCrowd([first])!;
    toggleCrowdFigure(id, second);
    expect(crowd()[0]!.of).toEqual([first, second]);
    toggleCrowdFigure(id, first);
    toggleCrowdFigure(id, second);
    expect(crowd()[0]!.of).toEqual([second]);
    const seed = crowd()[0]!.seed;
    varyCrowd(id, () => 0.5);
    expect(crowd()[0]!.seed).not.toBe(seed);
    setCrowdMirror(id, false);
    expect(crowd()[0]!.mirror).toBe(false);
    undo();
    expect(crowd()[0]!.mirror).toBe(true);
    removeCrowd(id);
    expect(crowd()).toEqual([]);
    undo();
    expect(crowd()).toHaveLength(1);
  });
});

describe('a scene\'s crowds', () => {
  it('the sortie at Lanka\'s gates: its hosts copy its fighters by id, never Nila or Hanuman, each its own seed', () => {
    const doc = sceneDocument(SCENE_TEMPLATE_MAP.get('deity.lanka-sortie')!);
    const names = new Map(doc.figures.map((f) => [f.id, f.name]));
    expect(doc.scene.crowd.map((g) => g.name)).toEqual(['The vanara host', 'Out of the gate', 'The rakshasa host']);
    for (const g of doc.scene.crowd) {
      for (const id of g.of) expect(names.has(id)).toBe(true);
      expect(g.of.map((id) => names.get(id))).not.toContain('Nila');
      expect(g.of.map((id) => names.get(id))).not.toContain('Hanuman');
      expect(g.mirror).toBe(true);
    }
    expect(new Set(doc.scene.crowd.map((g) => g.seed)).size).toBe(3);
    expect(doc.scene.crowd[0]!.of.map((id) => names.get(id))).toEqual(['Vanara with a boulder', 'Vanara leaping', 'Vanara with a stone', 'Vanara charging']);
    // A valid file as saved.
    expect(() => parseProjectDocument(JSON.parse(JSON.stringify(doc)))).not.toThrow();
  });
});
