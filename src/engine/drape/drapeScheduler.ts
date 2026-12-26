import type { ColliderInput } from './bodyColliders';
import { hasColliders, requestDrape, sendColliders } from './drapeClient';
import type { DrapeItemResult, DrapeRequest } from './drapeSolve';
import type { SoftInstance } from '../scene/figureParts';

/**
 * When to drape (Phase 5.8). Every change of pose, body, items or wind asks
 * for a drape: a coarse one at most every 100 ms while things move (one in
 * flight at a time), and a full one once nothing has changed for 250 ms.
 * Results older than one already shown are dropped.
 */

export interface DrapeSnapshot {
  request: Omit<DrapeRequest, 'seq' | 'full'>;
  /** The soft build each item (or cloth sheet) was draped for (a result for a rebuilt one is dropped). */
  instances: Map<string, SoftInstance | object | string>;
  /** Reads the body's colliders (once per body key). */
  colliders: () => ColliderInput;
}

/** Drapes shown so far (read by the tests and the performance report). */
export const drapeStats = { coarse: 0, full: 0, failed: 0, lastFullMs: 0 };

/** Opened to publish a piece (`?publish`): each full drape is settled finely. */
const PUBLISHING = typeof location !== 'undefined' && new URLSearchParams(location.search).has('publish');

const COARSE_MS = 100;
const IDLE_MS = 250;

export class DrapeScheduler {
  private seq = 0;
  private shown = 0;
  private inFlight = false;
  private pending = false;
  private lastCoarse = 0;
  private coarseTimer: ReturnType<typeof setTimeout> | null = null;
  private fullTimer: ReturnType<typeof setTimeout> | null = null;
  private disposed = false;
  /** Timing of the last full drape (ms, request to result), for the performance report. */
  lastFullMs = 0;

  constructor(
    private readonly snapshot: () => DrapeSnapshot | null,
    private readonly apply: (results: DrapeItemResult[], instances: Map<string, SoftInstance | object | string>) => void,
  ) {}

  /** Something changed: drape soon. */
  request(): void {
    if (this.disposed) return;
    if (this.fullTimer) clearTimeout(this.fullTimer);
    this.fullTimer = setTimeout(() => this.send(true), IDLE_MS);
    this.coarse();
  }

  private coarse(): void {
    if (this.inFlight) {
      this.pending = true;
      return;
    }
    const wait = this.lastCoarse + COARSE_MS - performance.now();
    if (wait > 0) {
      if (!this.coarseTimer)
        this.coarseTimer = setTimeout(() => {
          this.coarseTimer = null;
          this.coarse();
        }, wait);
      return;
    }
    this.lastCoarse = performance.now();
    this.send(false);
  }

  private send(full: boolean): void {
    if (this.disposed) return;
    if (full) {
      // The full drape supersedes any coarse one still waiting.
      this.pending = false;
      if (this.coarseTimer) clearTimeout(this.coarseTimer);
      this.coarseTimer = null;
    }
    const snap = this.snapshot();
    if (!snap) return;
    if (!hasColliders(snap.request.bodyKey)) sendColliders(snap.colliders());
    const seq = ++this.seq;
    const t0 = performance.now();
    if (!full) this.inFlight = true;
    void requestDrape({ ...snap.request, seq, full, fine: full && PUBLISHING }).then((results) => {
      if (!full) {
        this.inFlight = false;
        if (this.pending) {
          this.pending = false;
          this.coarse();
        }
      }
      if (!results) drapeStats.failed++;
      if (this.disposed || !results || seq < this.shown) return;
      this.shown = seq;
      if (full) {
        this.lastFullMs = performance.now() - t0;
        drapeStats.full++;
        drapeStats.lastFullMs = this.lastFullMs;
      } else drapeStats.coarse++;
      this.apply(results, snap.instances);
    });
  }

  dispose(): void {
    this.disposed = true;
    if (this.coarseTimer) clearTimeout(this.coarseTimer);
    if (this.fullTimer) clearTimeout(this.fullTimer);
  }
}
