import { POSE_PRESET_MAP, presetPoseData } from '../../data/presets/poses';
import { isCreatureBody } from '../../engine/creatures/creatureJoints';
import { useCompositionStore } from '../../store/compositionStore';
import { useFigureStore } from '../../store/figureStore';
import { asHistoryStep } from '../../store/historyStore';
import type { FigureTransform } from '../../types/figure';
import type { JointRotation, Pose, Vec3 } from '../../types/pose';
import { allFigures, dismountRidersOf, figureData } from './compositionActions';

/**
 * Riders (Roadmap 2, Phase 14, task 9): a person seated on a creature figure,
 * moving with it. The rider's placement is stored on the creature's seat
 * (`transform.rides`); the renderer follows the seat (engine/scene/RiderSeat).
 */

export type RidingStyle = 'astride' | 'side';

/**
 * Each way of sitting: its pose, and where it puts the rider on the seat. Side-saddle faces
 * the creature's left, the pelvis a hand towards that side so the legs clear its back.
 */
export const RIDING_STYLES: Record<RidingStyle, { label: string; pose: (species: string) => string; seat: { position: Vec3; rotation: Vec3 } }> = {
  astride: { label: 'Astride', pose: (species) => (species === 'elephant' ? 'riding.neck' : 'riding.astride'), seat: { position: [0, 0, 0], rotation: [0, 0, 0] } },
  side: { label: 'Side-saddle', pose: () => 'riding.side', seat: { position: [0.1, 0, 0], rotation: [0, 90, 0] } },
};

/**
 * Astride, a broad back spreads the thighs wider: the bull's barrel and the buffalo's more
 * than a horse's (measured on the creatures' skin with both bodies, riders.test.ts).
 */
const BROAD_BACKS: Partial<Record<string, JointRotation>> = {
  bull: { x: 34, y: 8, z: 38 },
  buffalo: { x: 36, y: 8, z: 46 },
};

/** A way of sitting's pose on a creature, for a body: its preset, its thighs fitted to the creature's back. */
export function ridingPose(style: RidingStyle, species: string, bodyModelId: string): Pose {
  const preset = POSE_PRESET_MAP.get(RIDING_STYLES[style].pose(species));
  const joints = preset ? { ...presetPoseData(preset, bodyModelId).joints } : {};
  const thigh = style === 'astride' ? BROAD_BACKS[species] : undefined;
  if (thigh) for (const s of ['L', 'R']) joints[`thigh.${s}`] = { ...thigh };
  return joints;
}

/** The creature figures the active figure could ride: every creature in the composition. */
export function mountableCreatures(): { id: string; name: string; bodyModelId: string }[] {
  const active = useCompositionStore.getState().activeId;
  return allFigures()
    .filter((f) => f.id !== active && isCreatureBody(f.data.bodyModelId))
    .map((f) => ({ id: f.id, name: f.name, bodyModelId: f.data.bodyModelId }));
}

/** The way the active figure sits, from its pose's seat rotation (side-saddle turns it). */
export function ridingStyleOf(transform: FigureTransform): RidingStyle {
  return Math.abs(transform.rotation[1] - RIDING_STYLES.side.seat.rotation[1]) < 45 ? 'side' : 'astride';
}

/**
 * Seats the active figure (a person) on a creature figure, in a way of sitting: its placement
 * goes onto the seat and it takes that way's pose. One undo step. Returns false when it can't ride.
 */
export function rideCreature(creatureId: string, style: RidingStyle = 'astride'): boolean {
  const store = useFigureStore.getState();
  const creature = figureData(creatureId);
  if (isCreatureBody(store.bodyModelId) || !creature || !isCreatureBody(creature.bodyModelId) || creature.transform.rides) return false;
  const way = RIDING_STYLES[style];
  const joints = ridingPose(style, creature.bodyModelId, store.bodyModelId);
  asHistoryStep(() => {
    // A creature that was itself carrying riders is not this figure: nothing else changes.
    const { scale } = store.transform;
    useFigureStore.setState({
      transform: { position: [...way.seat.position] as Vec3, rotation: [...way.seat.rotation] as Vec3, ...(scale !== undefined ? { scale } : {}), rides: creatureId },
    });
    useFigureStore.getState().setPoseData({ joints, hips: [0, 0, 0] });
  });
  return true;
}

/** The active figure gets down from its creature and stands beside it (its pose kept). One undo step. */
export function dismount(): void {
  const { transform } = useFigureStore.getState();
  const creatureId = transform.rides;
  if (!creatureId) return;
  asHistoryStep(() => {
    if (figureData(creatureId)) dismountRidersOf(creatureId);
    // Its creature is gone (never, normally): it just stands where it is.
    if (useFigureStore.getState().transform.rides) {
      const { rides: _gone, ...placement } = useFigureStore.getState().transform;
      useFigureStore.setState({ transform: placement });
    }
  });
}
