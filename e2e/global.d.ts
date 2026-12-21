// Mirrors src/engine/scene/TestHooks.tsx (installed when the URL has ?e2e).
interface AkritiE2EHooks {
  projectJoint: (id: string) => { x: number; y: number } | null;
  projectBetween: (a: string, b: string, t: number) => { x: number; y: number } | null;
}

interface Window {
  __akritiE2E?: AkritiE2EHooks;
}
