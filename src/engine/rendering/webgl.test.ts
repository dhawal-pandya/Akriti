import { describe, expect, it } from 'vitest';
import { detectWebGL } from './webgl';

function fakeDocument(contexts: Record<string, unknown>, throws = false): Document {
  return {
    createElement: () => ({
      getContext: (type: string) => {
        if (throws) throw new Error('blocked');
        return contexts[type] ?? null;
      },
    }),
  } as unknown as Document;
}

describe('detectWebGL', () => {
  it('prefers WebGL2', () => {
    expect(detectWebGL(fakeDocument({ webgl2: {}, webgl: {} }))).toBe('webgl2');
  });
  it('falls back to WebGL1', () => {
    expect(detectWebGL(fakeDocument({ webgl: {} }))).toBe('webgl1');
  });
  it('reports none when no context can be created', () => {
    expect(detectWebGL(fakeDocument({}))).toBe('none');
  });
  it('reports none when context creation throws', () => {
    expect(detectWebGL(fakeDocument({}, true))).toBe('none');
  });
});
