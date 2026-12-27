# ADR 0021: An ape's head generated in code, and characters as data

- **Status:** Accepted (Roadmap 2, Phase 13.5)
- **Date:** 2026-12-27

## Context

The Ramayana pieces need vanaras, rakshasas and devas, many times over and
in crowds. The vanaras were first made by bending the human face with
sliders (a muzzle, a brow ridge, a jaw). However far the sliders go, a human
face keeps human lips, a human nose and a chin, and the result looked like
a man in make-up. An open-source ape model was considered. It was dropped
for two reasons: no suitable model came with a clear licence and a direct
download, and the project builds its assets itself by default.

A figure's look has many parts: the body and build, sliders, skin and face
colours, hair, facial hair, jewellery, garments, extra heads, size, and for
Ravana eighteen extra arms with weapons. Building Ravana or Hanuman part by
part every time is slow, and every scene repeated the same list.

## Decision

1. **The ape's head is generated in code and worn in place of the body's.**
   - `engine/attachments/apeHead.ts` sculpts it as a signed distance field
     in the head joint's frame, built on the body's own skull and eye fits.
     The field has a cranium, a heavy brow, deep-set orbits round the
     body's eyeballs, a flat nose with open nostrils, a long upper lip, a
     wide mouth, no chin and round ears.
   - `engine/geometry/sdfMesh.ts` meshes the field by surface nets, finely
     (a 3 mm cell).
   - The body's own head is hidden above the neck by a per-vertex hide
     weight (`addHideWeights`) and a fragment discard in the skin material.
2. **A collar closes the head on the neck, measured, not guessed.** The fit
   step measures the neck as level rings: radius by angle, every centimetre
   down from the jaw. It also measures the line where the head bone's
   weight crosses one half (`measureNeck`, stored in the skull fits). The
   collar follows those rings just outside the skin and tucks under where
   the body's head is hidden.
3. **The head is skinned to the neck and head bones.** Each vertex carries a
   neck share (1 on the collar, 0 above the jaw). Bind positions are solved
   so that at rest the skinned head sits exactly where the rigid one did.
   When the head turns, the collar bends with the neck and the crown turns
   with the head. A rigid head swung its collar out of the neck.
4. **Fur is strands grown over the head,** about 12,000 of them:
   - they are kept off the bare face and the ears;
   - they flow out from the face, back over the crown, round the cheeks as
     a ruff and down the neck;
   - each figure's fur follows its own skinned head.
   The fur data is kept in a WeakMap keyed by geometry, because
   `Object3D.clone` copies `userData` as JSON.
5. **Tails and masks are soft items and fitted items.**
   - The tail hangs on a chain from the base of the spine and swings in the
     drape worker; its radius narrows and ends in a teardrop tuft.
   - The mask is built over each face's measured fit, so it fits any face.
6. **A character is data** (`data/characters/characters.ts`): a `FigureLook`
   (a scene figure without its pose and place) plus, optionally, extra arms
   with their items. Characters are grouped in classes. Where Valmiki
   describes a character, the look follows him and names the source.
7. **Applying a character keeps the pose.** `applyCharacter` is one undo
   step.
   - It **keeps** the figure's pose, place, turn, held items and extra arms.
   - It **replaces** the body, shape, hair, skin, colours, worn items,
     garments, extra heads and size. It replaces the expression only if the
     character has one.
   - A character with arms of its own (Ravana) brings them, and takes them
     away when another character is picked.
   - Contacts are carried to the new body, as for a change of body or
     shape.
8. **Scenes name characters.** A scene figure may say
   `character: 'hanuman'` and override any field. The look is built by the
   same `lookDocument` for scenes and for the picker, so the two cannot
   drift apart.

## Consequences

- Every vanara with a monkey's face shares one build, so the ape head is
  built once per page for all of them (about 1.7 s on the main thread on a
  laptop). Each new sculpted build costs another build of the head. Moving
  it to a worker is planned.
- The head follows the skull fit, so crowns, earrings and garlands still fit
  a vanara.
- Characters cost nothing to add: a new one is a few lines of data and
  needs no new code. The picker, the scenes and the tests pick it up.
- A character does not change the pose, so a crowd is made by posing
  figures, then picking characters.
- The seam where the collar enters the body is a shallow-angle
  intersection. It is mostly hidden by the fur, but can show in raised-arm
  poses.
