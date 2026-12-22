import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_SKIN,
  hexToRgb,
  lightness,
  naturalSkinHex,
  nearestNaturalTone,
  nearestSkinStop,
  normaliseHex,
  normaliseSkin,
  rgbToHex,
  SKIN_STOPS,
  skinHex,
} from '../../data/defaults/skinTones';
import { parseJsonText, parseProjectDocument } from '../../persistence/migrations';
import { PROJECT_VERSION } from '../../persistence/schemas';
import { useFigureStore } from '../../store/figureStore';
import { asHistoryStep, clearHistory, redo, undo } from '../../store/historyStore';
import { useProjectStore } from '../../store/projectStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { captureProject, loadIntoStores } from '../projects/projectDocument';

const initialFigure = useFigureStore.getState();
const initialWorkspace = useWorkspaceStore.getState();

beforeEach(() => {
  useFigureStore.setState(initialFigure, true);
  useWorkspaceStore.setState(initialWorkspace, true);
  clearHistory();
});

const fig = () => useFigureStore.getState();

describe('natural skin scale', () => {
  it('passes exactly through its named stops, ebony to porcelain', () => {
    expect(SKIN_STOPS[0]!.name).toBe('Ebony');
    expect(SKIN_STOPS.at(-1)!.name).toBe('Porcelain');
    for (const s of SKIN_STOPS) {
      const [r, g, b] = hexToRgb(naturalSkinHex(s.tone));
      const [r0, g0, b0] = hexToRgb(s.hex);
      expect(Math.max(Math.abs(r - r0), Math.abs(g - g0), Math.abs(b - b0))).toBeLessThanOrEqual(1);
    }
  });

  it('gets steadily lighter from 0 to 1, in fairly even steps', () => {
    let prev = -1;
    const steps: number[] = [];
    for (let i = 0; i <= 100; i++) {
      const l = lightness(naturalSkinHex(i / 100));
      expect(l).toBeGreaterThan(prev);
      if (prev >= 0) steps.push(l - prev);
      prev = l;
    }
    expect(Math.max(...steps) / Math.min(...steps)).toBeLessThan(4);
  });

  it('stays warm (red ≥ green ≥ blue) everywhere, never grey or green', () => {
    for (let i = 0; i <= 100; i++) {
      const [r, g, b] = hexToRgb(naturalSkinHex(i / 100));
      expect(r).toBeGreaterThan(g);
      expect(g).toBeGreaterThan(b);
    }
  });

  it('clamps out-of-range tones and names the nearest stop', () => {
    expect(naturalSkinHex(-3)).toBe(naturalSkinHex(0));
    expect(naturalSkinHex(7)).toBe(naturalSkinHex(1));
    expect(nearestSkinStop(0.66).name).toBe('Honey');
  });

  it('finds the natural tone nearest a colour (switching back from custom)', () => {
    for (const s of SKIN_STOPS) expect(Math.abs(nearestNaturalTone(s.hex) - s.tone)).toBeLessThan(0.01);
  });
});

describe('custom colours', () => {
  it('accepts #rrggbb or rrggbb in any case, and rejects anything else', () => {
    expect(normaliseHex('#3A5FCD')).toBe('#3a5fcd');
    expect(normaliseHex(' 3a5fcd ')).toBe('#3a5fcd');
    expect(normaliseHex('#3a5fc')).toBeNull();
    expect(normaliseHex('blue')).toBeNull();
    expect(rgbToHex([58, 95, 205])).toBe('#3a5fcd');
    expect(rgbToHex([300, -4, 12.4])).toBe('#ff000c');
  });

  it('normalises values going into the store', () => {
    expect(normaliseSkin({ mode: 'natural', tone: 0.12345 })).toEqual({ mode: 'natural', tone: 0.123 });
    expect(normaliseSkin({ mode: 'custom', rgb: '3A5FCD' })).toEqual({ mode: 'custom', rgb: '#3a5fcd' });
    expect(() => normaliseSkin({ mode: 'custom', rgb: 'nope' })).toThrow();
    expect(skinHex(null)).toBeNull();
    expect(skinHex({ mode: 'custom', rgb: '#123456' })).toBe('#123456');
  });
});

describe('skin colour in the composition', () => {
  it('starts with Sand on the natural scale, and every change is undoable', () => {
    expect(fig().skin).toEqual(DEFAULT_SKIN);
    expect(nearestSkinStop(DEFAULT_SKIN.tone).name).toBe('Sand');
    asHistoryStep(() => fig().setSkin({ mode: 'natural', tone: 0.2 }));
    asHistoryStep(() => fig().setSkin({ mode: 'custom', rgb: '#3a5fcd' }));
    expect(fig().skin).toEqual({ mode: 'custom', rgb: '#3a5fcd' });
    undo();
    expect(fig().skin).toEqual({ mode: 'natural', tone: 0.2 });
    undo();
    expect(fig().skin).toEqual(DEFAULT_SKIN);
    redo();
    expect(fig().skin).toEqual({ mode: 'natural', tone: 0.2 });
  });

  it('setting the same colour again changes nothing (no empty undo step)', () => {
    asHistoryStep(() => fig().setSkin({ mode: 'natural', tone: 0.5 }));
    const before = fig().skin;
    asHistoryStep(() => fig().setSkin({ mode: 'natural', tone: 0.5 }));
    expect(fig().skin).toBe(before);
    undo();
    expect(fig().skin).toEqual(DEFAULT_SKIN);
  });

  it('is saved in the project and restored on load', () => {
    fig().setSkin({ mode: 'custom', rgb: '#1f3c88' });
    const t = '2026-01-01T00:00:00.000Z';
    useProjectStore.setState({ id: 'p1', name: 'Blue', createdAt: t, updatedAt: t });
    const doc = captureProject();
    expect(doc.version).toBe(PROJECT_VERSION);
    expect(doc.figures[0]!.skin).toEqual({ mode: 'custom', rgb: '#1f3c88' });
    const parsed = parseProjectDocument(parseJsonText(JSON.stringify(doc)));
    useFigureStore.setState(initialFigure, true);
    loadIntoStores(parsed, { persisted: true, restoreCamera: false });
    expect(fig().skin).toEqual({ mode: 'custom', rgb: '#1f3c88' });
  });

  it('opens version-3 files with no colour chosen, and rejects invalid colours', () => {
    const doc = captureProject() as unknown as { version: number; figures: Record<string, unknown>[] };
    doc.version = 3;
    delete doc.figures[0]!.skin;
    expect(parseProjectDocument(parseJsonText(JSON.stringify(doc))).figures[0]!.skin).toBeNull();

    const bad = captureProject() as unknown as { figures: Record<string, unknown>[] };
    bad.figures[0]!.skin = { mode: 'custom', rgb: 'red' };
    expect(() => parseProjectDocument(parseJsonText(JSON.stringify(bad)))).toThrow(/rrggbb/);
    bad.figures[0]!.skin = { mode: 'natural', tone: 2 };
    expect(() => parseProjectDocument(parseJsonText(JSON.stringify(bad)))).toThrow(/Skin tone/);
  });
});
