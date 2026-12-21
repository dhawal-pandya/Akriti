# ADR 0007: Undo history by observation; hips offset as part of the pose

- **Status:** Accepted (Phase 2)
- **Date:** 2026-12-21

## Undo / redo

**Decision.** History is recorded by subscribing to the figure store. It
snapshots `{ pose, hips, transform, bodyModelId }` on each change, so every
edit path is undoable without per-call-site code. Snapshots are references,
which is safe because store updates are immutable. Steps are grouped as follows:

- **Gizmo drag:** explicit `beginHistoryGesture` / `endHistoryGesture` makes it
  one step, however slow the drag.
- **Bursts:** changes less than 500 ms apart, such as a slider drag or held
  ± buttons, form one step.
- **Discrete actions:** presets, mirror, resets, imports and drop-to-floor run
  through `asHistoryStep`, so each is always its own step.
- **Loading or switching a project:** doesn't record a step, and clears history.

At most 200 steps are kept. Ctrl/⌘+Z, Shift+Ctrl/⌘+Z and Ctrl+Y work
everywhere except inside text fields.

## Hips offset

**Context.** Poses such as kneeling, sitting and crouching need the body
lower. Joint rotations alone would leave the feet floating. Moving the
figure's placement (`transform`) instead would mix "where the figure stands"
with "what the body is doing", which the spec forbids.

**Decision.** A pose is `{ joints, hips }`. `hips` is the pelvis offset from
rest, in metres, in figure space. Presets marked `ground` re-measure the
hips height on the current body: the lowest point of the skinned mesh is
computed on the CPU, so different leg lengths are handled. A measured
fallback is stored in the preset data. "Drop to floor" in the hips inspector
applies the same measurement to any pose. The measurement is a read-only
geometry query (`engine/scene/figureRuntime.ts`); its result is written to
state, and the scene is never the source of truth.

Mirroring negates `hips[0]`.
