import type { LightingPresetId } from '../../store/workspaceStore';

/**
 * Lighting presets (Phase 6) as data. Each is an ambient sky/ground light,
 * a key light that casts the shadow, and optional fill and rim lights.
 * Positions are in metres around the scene origin, figure height ≈ 1.8 m.
 */

export interface LightDef {
  position: [number, number, number];
  intensity: number;
  colour: string;
}

export interface LightingPreset {
  id: LightingPresetId;
  label: string;
  description: string;
  hemisphere: { sky: string; ground: string; intensity: number };
  key: LightDef & { shadowRadius: number };
  fill?: LightDef;
  rim?: LightDef;
}

export const LIGHTING_PRESETS: readonly LightingPreset[] = [
  {
    id: 'studio',
    label: 'Studio',
    description: 'Even three-quarter key with a cool fill: the default reference light.',
    hemisphere: { sky: '#fffaf2', ground: '#5a534c', intensity: 0.9 },
    key: { position: [2.2, 4.2, 3.0], intensity: 2.2, colour: '#ffffff', shadowRadius: 3 },
    fill: { position: [-3, 2.5, -2.5], intensity: 0.7, colour: '#dfe8ff' },
  },
  {
    id: 'soft',
    label: 'Soft',
    description: 'Overcast, low contrast: forms read without hard shadows.',
    hemisphere: { sky: '#f4f2ee', ground: '#8a847c', intensity: 1.5 },
    key: { position: [1.5, 5, 2.5], intensity: 1.1, colour: '#ffffff', shadowRadius: 8 },
    fill: { position: [-2.5, 2, 2], intensity: 0.6, colour: '#f0f0f0' },
  },
  {
    id: 'dramatic',
    label: 'Dramatic',
    description: 'A single strong side light and deep shadow (chiaroscuro).',
    hemisphere: { sky: '#d8d4cc', ground: '#1e1c1a', intensity: 0.25 },
    key: { position: [3.6, 2.8, 0.8], intensity: 3.2, colour: '#fff3e2', shadowRadius: 1.5 },
  },
  {
    id: 'rim',
    label: 'Rim',
    description: 'Backlit outline with a soft front: shows the silhouette.',
    hemisphere: { sky: '#e9edf5', ground: '#3a3734', intensity: 0.5 },
    key: { position: [1.8, 3.4, 3.2], intensity: 1.0, colour: '#ffffff', shadowRadius: 4 },
    rim: { position: [-1.5, 3.2, -3.5], intensity: 3.0, colour: '#e8f0ff' },
    fill: { position: [2.5, 3.0, -3.0], intensity: 1.6, colour: '#fff1dc' },
  },
  {
    id: 'warm',
    label: 'Lamp-lit',
    description: 'Warm, low light from the front, as from oil lamps before an image.',
    hemisphere: { sky: '#ffcf96', ground: '#2a1c12', intensity: 0.45 },
    key: { position: [0.6, 0.9, 2.6], intensity: 2.6, colour: '#ffb060', shadowRadius: 3 },
    fill: { position: [-1.2, 0.8, 2.2], intensity: 0.9, colour: '#ff9a40' },
  },
  {
    id: 'pandal',
    label: 'Pandal',
    description: 'Staged as in a pandal: softly warm floods from the front and above, a glow behind the head and shoulders, the surroundings dim.',
    hemisphere: { sky: '#f7ebdc', ground: '#26201a', intensity: 0.4 },
    key: { position: [1.4, 3.6, 3.4], intensity: 2.5, colour: '#ffeedc', shadowRadius: 3 },
    fill: { position: [-2.6, 1.5, 2.8], intensity: 0.75, colour: '#f4efe7' },
    rim: { position: [0.4, 3.8, -3.6], intensity: 2.6, colour: '#ffdcb0' },
  },
  {
    id: 'sun',
    label: 'Daylight',
    description: 'A clear day in the open: a high sun to one side casting crisp shadows, the blue sky filling the shade, and warm light thrown up from the ground.',
    hemisphere: { sky: '#b9d0ec', ground: '#8a6c4a', intensity: 0.85 },
    key: { position: [4.2, 7.2, 4.4], intensity: 3.1, colour: '#fff1da', shadowRadius: 1.5 },
    fill: { position: [-2.4, 0.6, 2.6], intensity: 0.4, colour: '#e9c79c' },
  },
  {
    id: 'top',
    label: 'Top light',
    description: 'Light from straight above: strong form shadows under brows and limbs.',
    hemisphere: { sky: '#f2efe8', ground: '#2c2a27', intensity: 0.35 },
    key: { position: [0.2, 6, 0.4], intensity: 2.8, colour: '#ffffff', shadowRadius: 2 },
  },
  {
    id: 'flat',
    label: 'Flat',
    description: 'Ambient only, no shadows: clean silhouettes for tracing.',
    hemisphere: { sky: '#ffffff', ground: '#bdb8b0', intensity: 2.4 },
    key: { position: [0, 4, 3], intensity: 0, colour: '#ffffff', shadowRadius: 1 },
  },
];

export const LIGHTING_MAP = new Map(LIGHTING_PRESETS.map((p) => [p.id, p]));

export function lightingPreset(id: LightingPresetId): LightingPreset {
  return LIGHTING_MAP.get(id) ?? LIGHTING_PRESETS[0]!;
}

/** Background swatches (null = the theme's own). */
export const BACKGROUND_SWATCHES: readonly { colour: string; label: string }[] = [
  { colour: '#ffffff', label: 'White' },
  { colour: '#d9d6d0', label: 'Light grey' },
  { colour: '#8c8984', label: 'Mid grey' },
  { colour: '#2b2a28', label: 'Charcoal' },
  { colour: '#000000', label: 'Black' },
  { colour: '#efe3cc', label: 'Paper' },
  { colour: '#23324a', label: 'Night blue' },
  { colour: '#5a2320', label: 'Kumkum' },
];
