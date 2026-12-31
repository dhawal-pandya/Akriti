import { useFrame } from '@react-three/fiber';
import { useRef, type ReactNode, type RefObject } from 'react';
import { MathUtils, Vector3, type Bone, type Group } from 'three';
import type { FigureTransform } from '../../types/figure';
import type { Vec3 } from '../../types/pose';
import { seatMatrix } from './seats';

/** How far the hip joints sit above the seat's skin: the seat bones and the flesh under them. */
export const SEAT_CLEARANCE = 0.1;

const _hip = new Vector3();

/**
 * A rider on a creature's seat (Phase 14, task 9). The seat group follows the
 * creature's seat every frame; inside it the rider's own placement (position,
 * rotation and size, stored relative to the seat) turns about its pelvis; and
 * the figure inside that is shifted so its pelvis rests on the seat. Zero
 * placement: sitting square in the saddle. The figure's gizmo goes inside too,
 * so moving it moves the rider on the seat.
 */
export function RiderSeat({
  creatureId,
  transform,
  figure,
  pelvis,
  hips,
  children,
  gizmo,
}: {
  creatureId: string;
  transform: FigureTransform;
  figure: RefObject<Group | null>;
  pelvis: Bone | undefined;
  hips: Readonly<Vec3>;
  children: ReactNode;
  gizmo?: ReactNode;
}) {
  const seatRef = useRef<Group>(null);
  useFrame(() => {
    const seat = seatRef.current;
    if (!seat) return;
    // Until the creature is built the rider waits at the scene's origin, square.
    if (!seatMatrix(creatureId, seat.matrix)) seat.matrix.identity();
    seat.matrixWorldNeedsUpdate = true;
    const g = figure.current;
    if (!g || !pelvis) return;
    g.updateWorldMatrix(true, false);
    // The pelvis at rest in the figure's own space (its pose's hips offset taken off), put on the seat.
    const p = g.worldToLocal(pelvis.getWorldPosition(_hip));
    g.position.set(-(p.x - hips[0]), SEAT_CLEARANCE - (p.y - hips[1]), -(p.z - hips[2]));
  });
  const [rx, ry, rz] = transform.rotation;
  return (
    <group ref={seatRef} matrixAutoUpdate={false} name={`seat:${creatureId}`}>
      <group position={transform.position} rotation={[MathUtils.degToRad(rx), MathUtils.degToRad(ry), MathUtils.degToRad(rz)]} scale={transform.scale ?? 1}>
        {children}
      </group>
      {gizmo}
    </group>
  );
}
