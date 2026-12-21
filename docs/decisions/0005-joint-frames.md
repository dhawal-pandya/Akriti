# ADR 0005 — Joint frames: anatomical, side-symmetric rotations in figure space

- **Status:** Accepted (Phase 1)
- **Date:** 2026-12-21
- **Supersedes:** the bone-local rotation semantics of ADR 0002

## Context

Phase 0 applied pose values about each source bone's *local* axes. Those axes
are arbitrary (UE/Blender bones point along +Y; inspection showed elbow flexion
on local X, hip flexion on −X, arm lowering on −Z for the left side only),
so sliders could not be labelled meaningfully, left/right values differed, and
limits were unreadable.

## Decision

1. **Rotations are about the figure's rest-pose axes**, carried by the parent's
   current motion: +X = the figure's left, +Y = up, +Z = the figure's front.
   For a joint with parent rest rotation `P` (in figure space) and pose
   rotation `q`:

   ```
   bone.local = P⁻¹ · q · P · restLocal
   ```

   so the world result is independent of how the source file orients bone axes
   (unit-tested by moving a twist between parent and child).

2. **Stored values are anatomical and side-symmetric.** Each joint has a frame
   definition (`jointFrames.ts`): per axis a label ("Raise / lower"), limits,
   and a sign so that `+` is the primary anatomical direction. Right-side joints
   mirror Y and Z (reflection across the mid-plane). `{ z: 30 }` on either
   shoulder means "raised 30°".

3. **Per-joint Euler order** applies twist about the bone's own axis first (e.g.
   `YZX` for arms lying along ±X, `XZY` for legs/spine along ±Y, `YXZ` for feet
   along +Z), then the swing axes.

4. **Limits** are per axis, applied by the posing actions (one path for gizmo,
   sliders and numeric input), and can be switched off for stylised poses.
   Switching them back on re-clamps the stored pose.

## Consequences

- Mirroring a pose (Phase 2) is a pure L↔R key swap; centre joints negate Y/Z.
- The gizmo works on a proxy whose world rotation is
  `parentWorld · P⁻¹ · q`; its changes are converted back with the inverse.
- Anatomical behaviour is verified on both real rigs: raise/lower, swing
  forward, elbow and knee flexion direction, abduction, spine bend, head turn,
  child bends preserved under parent motion, exact L/R mirror symmetry.
- Euler extraction near ±90° on the middle axis can flip representation while
  dragging the gizmo (gimbal); the resulting pose is identical, only slider
  values jump. Acceptable for Phase 1; revisit if users report confusion.
- Limits are artistic approximations, not clinical ranges.

## Amendment (Phase 3.5)

Two limits were widened after solving presets on the real meshes:

- **Shoulder swing back −45° → −90°.** With the arm lowered, swing is the
  azimuth of the arm, so a pure backward swing (running, walking) needs −90°;
  −45° only suited the raised T-pose arm.
- **Hip external rotation 45° → 60°** (internal stays 45°). A flexed hip turns
  out that far; cross-legged and lotus-type seats need it.
