# ADR 0014: Multi-figure composition

- **Status:** Accepted (Phase 6)
- **Date:** 2026-12-22

## Context

Phase 6 brings compositions of up to three figures on a laptop and one on a
phone (user decision, 2026-12-22). Each figure is posed on its own, has its
own body, sculpt, skin, arms and items, and is placed in the scene as a
whole. Before Phase 6, every editor, pose action, contact solver, body probe
and the undo history worked on one figure held in the figure store
(`useFigureStore`). Rewriting all of them to address "figure *n*" would have
touched almost every module and put the working single-figure tools at risk
(spec §15: do not rebuild working systems).

## Decision

**One figure is active; the others are parked as plain data.**

- **Stores.** The figure being edited keeps living in the figure store, so
  every existing tool works unchanged. The composition store
  (`src/store/compositionStore.ts`) holds:
  - the list of figures (`{ id, name }`, in display order);
  - which figure is active;
  - `parked`: a plain `FigureData` record for every other figure (body, pose,
    hips, placement, arms, items, skin, shape).

  Scene-wide state is not per figure: scene objects and wind stay in the
  figure store and never swap.
- **Switching** (`activateFigure`) parks the active figure's data and loads
  the chosen one into the figure store, in one batch. It changes nothing in
  the work, so it is neither an undo step nor a save. Tapping another figure
  in the viewport, or its row in the outline, switches to it.
- **Rendering** (`Viewport.tsx`) draws one `FigureModel` per figure, keyed by
  figure id. Each reads its data live (active) or from its parked record. A
  switch re-creates nothing: models, fits, colliders and drapes stay. Only the
  active figure has:
  - gizmos and the angle guide;
  - the geometry runtime that pose actions use (`registerFigureRuntime`);
  - the e2e test hooks.

  Every figure has its own drape scheduler; the drape client gives requests
  unique ids on the wire. Every figure also measures its own fits when it is
  reshaped.
- **Undo** (`historyStore.ts`) snapshots the whole composition: the active
  figure's fields plus the figure list, the active id and the parked records
  (all references, as before). Both stores feed the recorder, which compares
  each change against the last recorded snapshot. Undo can therefore cover
  adding, removing, duplicating and renaming figures, and edits made to any
  figure. Restoring a snapshot also restores which figure was active, so an
  undone edit is shown on the figure it was made on.
- **Placement.** `FigureTransform` gains an optional uniform `scale`, applied
  on the figure's group above the rig; joint data, contacts and grounding are
  measured in the rig's own space and are unaffected. A multi-figure
  selection (`workspaceStore.figureGroup`) moves with the active figure:
  - the change in the active figure's placement (as a matrix) is applied to
    each figure in the group;
  - a size change applies to each figure in place;
  - Euler angles are read back with small tilts preferred, so a half turn
    reads as Y = 180.
- **Limits.** Three figures (`MAX_FIGURES`), one on a phone (`isPhone()`:
  coarse pointer and a screen under 600 px on its short side; tablets count
  as large). Files hold up to three. A phone opens a three-figure project
  whole: it can switch between the figures and edit them, but cannot add
  more. The figures not being edited draw fewer hair strands and cast no
  shadow on a phone.
- **File format v7:**
  - figures get names;
  - the scene gets lighting (preset and strength), a background colour and a
    floor style;
  - the camera may be orthographic, with a zoom.

  Migration from v6 keeps the old look.

## Consequences

- No existing editor changed. Posing, mudras, arms, items, sculpting, hair
  and contacts work on whichever figure is active.
- Only the active figure answers geometry queries: contacts, "drop to floor"
  and the camera's keep-outside check apply to it. Other figures can still
  pass through each other, and the camera can enter a figure that is not
  being edited.
- Contacts between figures (a blade on a shield) are not solved. They are
  Phase 6.5 work and will need a runtime per figure.
- Switching figures clears the selection (it pointed into the other figure).
- A project opens on its first figure. Which figure was active is not saved.

## Update (Roadmap 2, Phase 13.7, 27 Dec 2026)

Preset scenes are no longer held to three figures (your decision: "we will
add as many as needed"). A laptop lists every preset whatever its count; a
phone still lists only one-figure presets. Adding figures by hand stays at
three on a laptop and one on a phone. Files hold up to 24 figures, a bound
against corrupt files rather than a design limit.
