import { describe, expect, it } from 'vitest';
import { BODY_MODELS, bodyModelUrl } from './bodyModels';

describe('bodyModelUrl', () => {
  const model = BODY_MODELS[0]!;

  it('resolves against the root base', () => {
    expect(bodyModelUrl(model, '/')).toBe(`/${model.path}`);
  });

  it('resolves against a GitHub Pages repository subpath', () => {
    expect(bodyModelUrl(model, '/akriti/')).toBe(`/akriti/${model.path}`);
    expect(bodyModelUrl(model, '/akriti')).toBe(`/akriti/${model.path}`);
  });
});
