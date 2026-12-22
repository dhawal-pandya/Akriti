// Mirrors src/engine/scene/TestHooks.tsx (installed when the URL has ?e2e).
interface AkritiE2EHooks {
  jointWorld: (id: string) => [number, number, number] | null;
  attachmentWorld: (id: string) => [number, number, number] | null;
  projectAttachment: (id: string) => { x: number; y: number } | null;
  limbRigs: () => { id: string; visible: boolean }[];
  skin: () => { hex: string; material: string; armsMatch: boolean } | null;
  projectJoint: (id: string) => { x: number; y: number } | null;
  projectBetween: (a: string, b: string, t: number) => { x: number; y: number } | null;
  lookAtJoint: (id: string, offset: [number, number, number]) => boolean;
}

interface Window {
  __akritiE2E?: AkritiE2EHooks;
}
