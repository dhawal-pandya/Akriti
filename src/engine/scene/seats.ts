import type { Matrix4 } from 'three';

/**
 * Where each creature figure's seat is (Phase 14, task 9): its creature figure
 * publishes a function giving the seat's world matrix as it is now posed and
 * placed (no scale), and its riders read it every frame. Read only by the
 * renderer: the rider's stored placement is relative to it.
 */
type Seat = (out: Matrix4) => boolean;

const seats = new Map<string, Seat>();

export function registerSeat(figureId: string, seat: Seat): () => void {
  seats.set(figureId, seat);
  return () => {
    if (seats.get(figureId) === seat) seats.delete(figureId);
  };
}

/** The seat of a creature figure in the world, into `out`; false while it is not built. */
export function seatMatrix(figureId: string, out: Matrix4): boolean {
  return seats.get(figureId)?.(out) ?? false;
}
