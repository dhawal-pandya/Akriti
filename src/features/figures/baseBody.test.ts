import { beforeEach, describe, expect, it } from 'vitest';
import { useFigureStore } from '../../store/figureStore';
import { clearHistory, redo, undo } from '../../store/historyStore';
import '../../store/selectionGuard';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { addAttachment, holdInHand } from '../accessories/attachmentActions';
import { setJointAxis } from '../posing/poseActions';
import { searchLibrary } from '../library/librarySearch';
import { applyLibraryResult } from '../library/libraryActions';
import { useCompositionStore } from '../../store/compositionStore';
import { addFigureOf, baseBodyOf, chooseBaseBody } from './baseBodyActions';
import { figureData } from './compositionActions';
import { addArm } from './limbActions';

const initialFigure = useFigureStore.getState();
const initialWorkspace = useWorkspaceStore.getState();
const initialComposition = useCompositionStore.getState();

beforeEach(() => {
  useFigureStore.setState(initialFigure, true);
  useCompositionStore.setState(initialComposition, true);
  useWorkspaceStore.setState(initialWorkspace, true);
  clearHistory();
});

const fig = () => useFigureStore.getState();
const base = () => baseBodyOf(fig());
const worn = () => fig().attachments.map((a) => a.assetId);

describe('the base body row (Phase 14): Man, Woman, Vanara, Deva, Devi, Horse', () => {
  it('a new figure is a man; each choice makes the figure that, and says so', () => {
    expect(base()).toBe('man');
    for (const next of ['woman', 'vanara', 'deva', 'devi', 'horse', 'man'] as const) {
      chooseBaseBody(next);
      expect(base(), next).toBe(next);
    }
  });

  it('a horse leaves the human body behind, and Undo brings it all back', () => {
    addArm('L');
    addAttachment('karanda-mukuta');
    setJointAxis('upperArm.L', 'z', -40);
    useWorkspaceStore.getState().select({ kind: 'joint', jointId: 'upperArm.L' });
    const before = structuredClone({ pose: fig().pose, limbs: fig().limbs, attachments: fig().attachments, skin: fig().skin });
    chooseBaseBody('horse');
    expect(fig().bodyModelId).toBe('horse');
    expect(fig().pose).toEqual({});
    expect(fig().hips).toEqual([0, 0, 0]);
    expect(fig().limbs).toEqual([]);
    expect(fig().attachments).toEqual([]);
    expect(fig().garments).toEqual([]);
    expect(fig().skin).toEqual({ mode: 'coat', coat: 'bay' });
    // A human joint selected before is let go.
    expect(useWorkspaceStore.getState().selection).toBeNull();
    undo();
    expect(fig().bodyModelId).toBe('ubc-male');
    expect({ pose: fig().pose, limbs: fig().limbs, attachments: fig().attachments, skin: fig().skin }).toEqual(before);
    redo();
    expect(base()).toBe('horse');
  });

  it('from a horse, a man stands in the starting pose with hair; a devi takes the canon and the feminine body', () => {
    chooseBaseBody('horse');
    chooseBaseBody('man');
    expect(fig().bodyModelId).toBe('ubc-male');
    expect(Object.keys(fig().pose).length).toBeGreaterThan(0);
    expect(Object.keys(fig().pose).every((id) => !id.startsWith('horse.'))).toBe(true);
    expect(worn()).toContain('hair-short');
    chooseBaseBody('horse');
    chooseBaseBody('devi');
    expect(fig().bodyModelId).toBe('ubc-female');
    expect(base()).toBe('devi');
    expect(worn()).toContain('karanda-mukuta');
  });

  it('from a god or a vanara, Man and Woman are plain again, keeping the pose, extra arms and what the hands hold', () => {
    chooseBaseBody('deva');
    addArm('L');
    holdInHand('trishul', { jointId: 'hand.R' });
    chooseBaseBody('woman');
    expect(base()).toBe('woman');
    expect(fig().shape).toBeNull();
    expect(fig().garments).toEqual([]);
    expect(fig().limbs.filter((l) => l.template === 'arm')).toHaveLength(1);
    expect(worn()).toContain('trishul');
    expect(worn()).not.toContain('karanda-mukuta');
    expect(fig().pose).not.toEqual({});
    chooseBaseBody('vanara');
    expect(worn()).toContain('vanara-head');
    chooseBaseBody('man');
    expect(worn()).not.toContain('vanara-head');
    expect(fig().transform.scale ?? 1).toBe(1);
  });

  it("the search finds only what a horse can use: its poses, scenery, characters and scenes; a character makes it a figure again", () => {
    chooseBaseBody('horse');
    expect(searchLibrary('walk', []).some((r) => r.id === 'horse-walk')).toBe(false);
    const forHorse = searchLibrary('walk', [], 'horse');
    expect(forHorse.some((r) => r.id === 'horse-walk')).toBe(true);
    expect(forHorse.every((r) => r.kind !== 'gesture' && (r.kind !== 'pose' || r.id.startsWith('horse-')))).toBe(true);
    expect(searchLibrary('trishula', [], 'horse')).toEqual([]);
    expect(applyLibraryResult(forHorse.find((r) => r.id === 'horse-walk')!)).toBe(true);
    expect(fig().pose['horse.cannon.L']?.x).toBe(62);
    const indra = searchLibrary('indra', [], 'horse').find((r) => r.kind === 'character')!;
    expect(applyLibraryResult(indra)).toBe(true);
    expect(fig().bodyModelId).toBe('ubc-male');
    expect(Object.keys(fig().pose).every((id) => !id.startsWith('horse.'))).toBe(true);
  });
});

describe('adding a figure of any body (Phase 14)', () => {
  it('adds each of the row beside the others, each as one undo step', () => {
    for (const b of ['woman', 'vanara', 'devi', 'horse'] as const) {
      const before = useCompositionStore.getState().figures.length;
      const id = addFigureOf(b)!;
      expect(id).toBeTruthy();
      expect(useCompositionStore.getState().activeId).toBe(id);
      expect(baseBodyOf(figureData(id)!), b).toBe(b);
      undo();
      expect(useCompositionStore.getState().figures.length, `${b}: one step`).toBe(before);
      redo();
      expect(useCompositionStore.getState().figures.length).toBe(before + 1);
    }
    // The first figure is untouched: still the man it was.
    expect(baseBodyOf(figureData(useCompositionStore.getState().figures[0]!.id)!)).toBe('man');
  });

  it('a composition can be horses only', () => {
    const first = useCompositionStore.getState().figures[0]!.id;
    chooseBaseBody('horse');
    addFigureOf('horse');
    expect(useCompositionStore.getState().figures.every((f) => figureData(f.id)!.bodyModelId === 'horse')).toBe(true);
    expect(useCompositionStore.getState().figures.map((f) => f.id)).toContain(first);
  });
});
