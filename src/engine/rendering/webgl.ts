/**
 * Detects whether the browser can create a WebGL2 (preferred) or WebGL1
 * context. Run before mounting the 3D canvas so a missing GPU path produces a
 * readable message instead of a blank screen.
 */
export type WebGLSupport = 'webgl2' | 'webgl1' | 'none';

export function detectWebGL(doc: Document = document): WebGLSupport {
  try {
    const canvas = doc.createElement('canvas');
    if (canvas.getContext('webgl2')) return 'webgl2';
    if (canvas.getContext('webgl') ?? canvas.getContext('experimental-webgl')) return 'webgl1';
  } catch {
    /* fall through */
  }
  return 'none';
}
