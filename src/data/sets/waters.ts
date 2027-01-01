/**
 * Water in a set (Phase 15.5): a river, a lake, the sea or an ocean, as data; a
 * fortress's moat (Phase 15.9). The ground is
 * carved to a bed under it, its banks sloping down to it, and its surface drawn at its level.
 */

export type WaterKind = 'river' | 'lake' | 'sea' | 'ocean' | 'moat';

/** How each water looks: its colour shallow and deep, its foam, how glossy it is. */
export interface WaterLook {
  label: string;
  shallow: string;
  deep: string;
  foam: string;
  roughness: number;
  /** How much of the sky it shows, 0–1: a glassy pool most, milk least. */
  reflect: number;
}

export const WATER_LOOKS = {
  /** An Indian river in the dry months: green-brown, clear at its edges. */
  river: { label: 'River', shallow: '#82906c', deep: '#35555a', foam: '#e9e6da', roughness: 0.1, reflect: 0.75 },
  /** A still lake among hills, its lotuses in the shallows. */
  lake: { label: 'Lake', shallow: '#6f8a68', deep: '#24463f', foam: '#e6e8dc', roughness: 0.07, reflect: 0.8 },
  /** The sea off the south coast: green over the sand, blue beyond. */
  sea: { label: 'Sea', shallow: '#4fa39b', deep: '#17506f', foam: '#f4f3ec', roughness: 0.09, reflect: 0.6 },
  /** The Yamuna, Kalindi, dark as the Sun's daughter is dark; black where Kaliya's poison lies. */
  kalindi: { label: 'Yamuna', shallow: '#34495a', deep: '#0c1522', foam: '#c9d0d4', roughness: 0.08, reflect: 0.45 },
  /** A high glacial lake (Manasarovara): deep blue, clear at its edge. */
  glacial: { label: 'Glacial lake', shallow: '#4f9bbd', deep: '#0f3f73', foam: '#eef3f6', roughness: 0.06, reflect: 0.4 },
  /** A moat before a rampart: still, deep, dark green. */
  moat: { label: 'Moat', shallow: '#4c5a42', deep: '#142019', foam: '#d9dccf', roughness: 0.07, reflect: 0.5 },
  /** The ocean of milk, Kshira Sagara: cream-white, its swells foaming. */
  milk: { label: 'Ocean of milk', shallow: '#f8f3e8', deep: '#ece4d4', foam: '#ffffff', roughness: 0.45, reflect: 0.18 },
} as const satisfies Record<string, WaterLook>;

export type WaterLookId = keyof typeof WATER_LOOKS;

export interface WaterDef {
  kind: WaterKind;
  look: WaterLookId;
  /**
   * Which way it lies from the stage's middle (degrees about the vertical: 0 towards the default
   * camera, 90 to +X), turned with the backdrop.
   */
  at: number;
  /** How far its near shore is from the stage's middle (m); an ocean at 0 is everywhere. */
  distance: number;
  /** A river's or a moat's width, a lake's breadth (m). */
  width?: number;
  /** A moat's length, along its rampart (m): straight, its ends squared off. */
  length?: number;
  /** Its surface (m; the stage stands at 0). */
  level: number;
  /** How rough its surface: 0 still, 1 swells with foaming crests. */
  waves: number;
  /** Lotus pads and flowers in its shallows, in colonies. */
  lotus?: number;
  /** Clumps of reeds along its banks. */
  reeds?: number;
}
