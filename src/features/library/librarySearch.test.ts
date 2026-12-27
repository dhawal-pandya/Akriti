import { describe, expect, it } from 'vitest';
import { PRESET_SCENES } from '../../data/scenes/sceneTemplates';
import { LIBRARY_GROUPS, searchLibrary } from './librarySearch';

const ids = (q: string) => searchLibrary(q, PRESET_SCENES).map((r) => `${r.kind}:${r.id}`);

describe('one search across the library (post-roadmap review #10)', () => {
  it('finds poses, hand gestures, items, hair, characters and scenes from one query', () => {
    const trishul = ids('trishul');
    expect(trishul).toContain('item:trishul');
    expect(trishul).toContain('scene:single.trishul');
    expect(trishul).toContain('gesture:trishula');
    const ravana = ids('ravana');
    expect(ravana).toContain('character:ravana');
    expect(ravana.some((id) => id.startsWith('scene:'))).toBe(true);
    expect(ravana.some((id) => id.startsWith('pose:'))).toBe(true);
    expect(ids('jata')[0]).toBe('body:hair-jata');
  });

  it('matches descriptions and Sanskrit names too, ignoring accents and case', () => {
    // Añjali's description calls it namaste.
    expect(ids('namaste')).toContain('gesture:anjali');
    expect(ids('ANJALI')).toEqual(ids('añjali'));
  });

  it('names that start with the query come first; every word must match', () => {
    expect(ids('abhaya')[0]).toBe('gesture:abhaya');
    expect(ids('tree pose')).not.toContain('item:bush');
    expect(ids('yoga tree')).toContain('pose:yoga.tree');
  });

  it('an empty query or one that matches nothing finds nothing', () => {
    expect(ids('   ')).toEqual([]);
    expect(ids('xyzzy')).toEqual([]);
  });

  it('a phone (one figure) is offered only its own scenes', () => {
    const one = PRESET_SCENES.filter((s) => s.figures.length === 1);
    const results = searchLibrary('scene', one).filter((r) => r.kind === 'scene');
    expect(results.every((r) => one.some((s) => s.id === r.id))).toBe(true);
  });

  it('every kind has a group to show it in', () => {
    const kinds = new Set(searchLibrary('a', PRESET_SCENES).map((r) => r.kind));
    for (const k of kinds) expect(LIBRARY_GROUPS.some((g) => g.kind === k)).toBe(true);
    expect(kinds.size).toBe(LIBRARY_GROUPS.length);
  });
});
