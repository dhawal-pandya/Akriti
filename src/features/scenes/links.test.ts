import { beforeEach, describe, expect, it } from 'vitest';
import { SCENE_TEMPLATE_MAP } from '../../data/scenes/sceneTemplates';
import { parseJsonText, parseProjectDocument } from '../../persistence/migrations';
import { useCompositionStore } from '../../store/compositionStore';
import { useFigureStore } from '../../store/figureStore';
import { clearHistory, redo, undo } from '../../store/historyStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { removeFigure } from '../figures/compositionActions';
import { captureProject, loadIntoStores } from '../projects/projectDocument';
import { linkState, removeLink } from './linkActions';
import { sceneDocument } from './sceneDocument';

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
const open = (id: string) => {
  const doc = sceneDocument(SCENE_TEMPLATE_MAP.get(id)!);
  loadIntoStores(doc, { persisted: false, restoreCamera: false });
  clearHistory();
  return doc;
};

describe('contacts between figures (Phase 6.5)', () => {
  it('are saved with the project and read back unchanged', () => {
    const doc = open('gentle.hug');
    expect(comp().links).toHaveLength(4);
    const saved = captureProject();
    expect(saved.scene.links).toEqual(doc.scene.links);
    expect(parseProjectDocument(parseJsonText(JSON.stringify(saved))).scene.links).toEqual(doc.scene.links);
  });

  it('are rejected when they name a figure that is not in the file', () => {
    const doc = sceneDocument(SCENE_TEMPLATE_MAP.get('duel.swords')!);
    const broken = { ...doc, scene: { ...doc.scene, links: [{ ...doc.scene.links[0]!, to: 'nobody' }] } };
    expect(() => parseProjectDocument(parseJsonText(JSON.stringify(broken)))).toThrow(/contact names a figure/);
  });

  it('go with a figure that is removed, and come back on undo', () => {
    open('battle.three-way');
    const kicker = comp().figures[0]!.id;
    const before = comp().links.length;
    expect(before).toBeGreaterThan(0);
    expect(removeFigure(kicker)).toBe(true);
    expect(comp().links.some((l) => l.from === kicker || l.to === kicker)).toBe(false);
    undo();
    expect(comp().links).toHaveLength(before);
  });

  it('can be forgotten as one undo step, leaving both figures as they are', () => {
    open('duel.swords');
    const link = comp().links[0]!;
    const pose = structuredClone(useFigureStore.getState().pose);
    removeLink(link.id);
    expect(comp().links).toEqual([]);
    expect(useFigureStore.getState().pose).toEqual(pose);
    undo();
    expect(comp().links).toEqual([link]);
    redo();
    expect(comp().links).toEqual([]);
  });

  it('wait for both figures to be on screen before they are judged', () => {
    open('duel.swords');
    expect(linkState(comp().links[0]!)).toEqual({ kind: 'waiting' });
  });
});
