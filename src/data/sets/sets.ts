import type { GroundKind, SceneSet, SetHour } from '../../types/set';

/**
 * The sets (Roadmap 2, Phase 15): data, drawn in code by engine/sets. A set is
 * built in layers, near to far: a level stage where the figures stand, ground
 * rolling away beyond it, things scattered near the figures, painted panels
 * standing round the scene like a theatre's flats, and the sky.
 */

/** A painted panel: a ring (or an arc) of scenery at `radius` metres, `height` tall at its highest. */
export interface PanelDef {
  kind: 'hills' | 'ridge' | 'trees' | 'city';
  radius: number;
  height: number;
  /** An arc: its middle, degrees round the scene (0: in front, +Z; 180: behind), and its width. A ring without. */
  arc?: { at: number; width: number };
  /** Its own colour before distance pales it (a mountain's: its rock). */
  colour: string;
  /** A mountain's green growth on its lower slopes. */
  green?: string;
  /** How far it is, 0 (near) … 1 (far): how much of the sky's colour it takes. */
  distance: number;
  /** How jagged its outline is (hills and ridges), 0–1. */
  rough?: number;
  /** A city (Lanka): where its walls stand on the panel, as a share of its width, and smoke rising from it. */
  city?: { from: number; to: number; smoke: number; gold: string };
  /** Peaks to raise on it (Trikuta's three): where along it (0–1), how wide and how high (share of `height`). */
  peaks?: { at: number; width: number; height: number }[];
}

export interface ScatterDef {
  pebbles: number;
  grass: number;
  arrows: number;
  /** Rocks a quarter to half a metre across: where a battle's rocks fell (Phase 15.3). */
  rocks: number;
  /** Broken boughs lying about (Phase 15.3). */
  branches: number;
}

export interface SetDef {
  id: string;
  name: string;
  description: string;
  hour: SetHour;
  sunFrom: number;
  ground: GroundKind;
  haze: number;
  seed: number;
  /** The level stage round the figures (m): poses and feet stand on it exactly as on the studio floor. */
  stage: number;
  /** How high the ground rolls beyond the stage (m). */
  relief: number;
  /** Near to far. */
  panels: PanelDef[];
  scatter: ScatterDef;
  /** Dust hanging low over the ground, 0–1. */
  dust: number;
  /** A note on the set's sources. */
  note?: string;
}

export const SETS: readonly SetDef[] = [
  {
    id: 'lanka-field',
    name: 'The field before Lanka',
    description:
      'The plain below Trikuta where the vanaras and rakshasas met: trampled earth, spent arrows and stones, Lanka’s golden walls and towers on the mountain behind, smoke rising from it.',
    hour: 'afternoon',
    sunFrom: 55,
    ground: 'trampled',
    haze: 0.45,
    seed: 17,
    stage: 9,
    relief: 2.4,
    panels: [
      // Woods at the plain's edges, open towards Lanka.
      { kind: 'trees', radius: 32, height: 4.6, arc: { at: 0, width: 250 }, colour: '#44532c', distance: 0.2 },
      {
        kind: 'city',
        radius: 58,
        height: 13,
        arc: { at: 180, width: 96 },
        colour: '#7a6a55',
        green: '#56633a',
        distance: 0.2,
        rough: 0.5,
        // Trikuta: three peaks, Lanka on the middle one.
        peaks: [
          { at: 0.27, width: 0.3, height: 0.82 },
          { at: 0.5, width: 0.42, height: 1 },
          { at: 0.74, width: 0.28, height: 0.74 },
        ],
        city: { from: 0.4, to: 0.6, smoke: 0.7, gold: '#d9a443' },
      },
      { kind: 'hills', radius: 76, height: 9, colour: '#66708a', green: '#5e6f6a', distance: 0.55, rough: 0.35 },
    ],
    scatter: { pebbles: 1400, grass: 220, arrows: 46, rocks: 22, branches: 14 },
    dust: 0.5,
    note: 'Lanka on Trikuta’s lofty summit, ringed with ramparts of gold, its gates and mansions like white clouds: Valmiki, Sundara Kanda 2–3. The vanaras storm it with trees and rocks: Yuddha Kanda 42.',
  },
];

export const SET_MAP: ReadonlyMap<string, SetDef> = new Map(SETS.map((s) => [s.id, s]));

/** A set as its definition makes it (its own hour, ground, haze and seed). */
export function defaultSceneSet(def: SetDef): SceneSet {
  return { id: def.id, seed: def.seed, hour: def.hour, sunFrom: def.sunFrom, ground: def.ground, haze: def.haze, detail: 'full', turn: 0 };
}
