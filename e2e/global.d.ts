// Mirrors src/engine/scene/TestHooks.tsx (installed when the URL has ?e2e).
interface AkritiE2EHooks {
  jointWorld: (id: string) => [number, number, number] | null;
  attachmentWorld: (id: string) => [number, number, number] | null;
  projectAttachment: (id: string) => { x: number; y: number } | null;
  limbRigs: () => { id: string; visible: boolean; kind: 'arm' | 'head'; face: number }[];
  skin: () => { hex: string; material: string; armsMatch: boolean } | null;
  face: () => { body: Record<string, number>; brows: Record<string, number> } | null;
  bodyColours: () => { parts: Record<string, string | null>; eyes: string | null; regions: boolean } | null;
  projectJoint: (id: string) => { x: number; y: number } | null;
  projectBetween: (a: string, b: string, t: number) => { x: number; y: number } | null;
  /** Fits the displayed body in the browser (Web Worker) and compares with the stored fits: worst differences in metres, and timings. */
  fitInBrowser: () => Promise<{ skull: number; garlands: number; hair: number; grip: number; palm: number; tip: number; timings: Record<string, number>; ms: number }>;
  /** Milliseconds the last contact solve took on the main thread. */
  lastSolveMs: () => number;
  /** Items being built off the main thread (Phase 13.7: the ape head, the mask). */
  itemBuilds: () => number;
  drapeStats: () => { coarse: number; full: number; failed: number; lastFullMs: number };
  garmentClipping: (where?: boolean) => { name: string; material: string; kind: 'fitted' | 'sheet'; points: number; inside: number; unpressed: number; buried: number; where?: [number, number, number, number][] }[];
  garments: (sample?: number[]) => { name: string; kind: 'fitted' | 'sheet'; vertices: number; min: [number, number, number]; max: [number, number, number]; centre: [number, number, number]; material: string; samples: [number, number, number][]; woven: { motif: number; border: number; end: number } }[];
  lookAtJoint: (id: string, offset: [number, number, number]) => boolean;
  attachmentWorldScale: (id: string) => number | null;
  body: () => { key: string; measured: boolean } | null;
  projectWorld: (p: [number, number, number]) => { x: number; y: number } | null;
  cameraInfo: () => { orthographic: boolean; zoom: number };
  renderStats: () => { frames: number; triangles: number; calls: number };
  renderSettings: () => { pixelRatio: number; shadowLights: number; shadowMeshes: number };
  sceneCost: () => Record<string, { meshes: number; triangles: number }>;
  setParts: () => string[];
  crowdCopies: () => { copies: number; meshes: number };
}

interface Window {
  __akritiE2E?: AkritiE2EHooks;
}
