# ADR 0015 — Contacts between figures and starter scenes

**Status:** accepted (Phase 6.5, 2026-12-22)

## Context

Starter scenes need figures that touch each other. A blade meets a shield,
a blessing palm rests on a bowed head, a foot stands on a fallen foe, arms
go round a back. Scenes must keep working when the user changes a body type,
moves a figure or swaps a weapon. Opening a scene must never change the
template it came from.

## Decision

1. **Contacts are data** (`scene.links`). Each one names what reaches (a
   palm, a sole, a named point of a held item) and where it goes (the skin
   over a joint in a direction, a palm, or a named item point) on another
   figure. Only the reaching figure's limb moves.
2. **Measured on the real meshes.** The goal is measured on the reached
   figure, then the reaching arm or leg is solved until it touches, with the
   5.3 minimiser. Every figure registers a probe, so this works between any
   two figures, whether or not they are being edited.
3. **Kept, not enforced.** A contact is re-made only when it does not hold
   after a deliberate change: body or shape, placement, held items, opening
   a project, or the Re-make button. Posing by hand is never fought. The
   re-solve joins the undo step of the change that caused it.
4. **Weapons share a `strike` point**, so a duel survives swapping a sword
   for a mace.
5. **Templates name things** (pose presets, catalogue items, body types).
   They are turned into a fresh document with new ids on every open. No
   finished project is stored, so templates adapt as bodies and items
   improve. From the library a scene loads into the open project as one
   undo step (amended after Phase 7: users expected the figures to swap, not
   a new project to appear); a `?scene=` link opens it as a new project.
6. **Iconographic scenes say what they are inspired by** and name their
   sources. They are never presented as canonical.

## Consequences

- A contact may stop holding while the user poses by hand. The Scene tab
  shows each contact's state and offers Re-make and Remove.
- Templates depend on preset ids and catalogue ids. Tests check that every
  template builds a valid project and that every contact solves on the real
  meshes.
- The solver can reach any point within the limb's range. A placement that
  is too far for a natural reach is a template bug, and the tests catch it.
