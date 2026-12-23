# ADR 0006: Project format, persistence and portability

- **Status:** Accepted (Phase 2)
- **Date:** 2026-12-21

## Context

Users must be able to leave, refresh or switch devices without losing work,
with no server. Work must be exportable and importable, and older or damaged
files must never crash the app or silently overwrite anything.

## Decision

1. **One versioned JSON document per project** (`format: "akriti.project"`,
   `version: 1`), validated by Zod (`src/persistence/schemas.ts`). It is
   plain data: no three.js or React objects. It holds metadata, `figures[]`
   (body model id, placement, pose `{ joints, hips }`), scene settings and
   the camera. The figures array allows exactly one entry until Phase 6. A
   file with more figures is rejected rather than truncated.
2. **Pose-only files** (`format: "akriti.pose"`) name the rig vocabulary they
   use: `rig: "akriti.canonical.v1"`, meaning canonical joint IDs plus the
   ADR 0005 axis semantics. A pose therefore applies to any body mapped onto
   the canonical rig. `sourceBodyModelId` is informational only.
3. **Reading pipeline** (`src/persistence/migrations`): JSON parse → format
   check → version check (a newer version is refused with an explanation) →
   step-wise migrations (none yet) → schema validation (errors show their
   JSON paths) → asset check (unknown body models are refused). Every failure
   is a `DocumentError` with a user-facing message.
4. **IndexedDB** (`akriti` DB, `projects` store keyed by id) holds full
   documents. Every write is validated first, so the store never holds
   something unreadable. Damaged records are listed as damaged and are not
   deleted. **LocalStorage** holds only preferences: theme, and the last open
   project id used for recovery.
5. **Autosave:** every composition change marks the project dirty and is
   written after 600 ms, and immediately when the page is hidden. Camera moves
   are saved but don't change "last modified". A new, untouched project is
   not stored, so opening the app doesn't litter the project list.
6. **Import never overwrites:** importing a project whose id already exists
   creates a copy. Duplicates are deep copies with new project and figure ids.
7. **Assets** are referenced by stable bundled ids (`ubc-male`), never by URL.
   Every asset is bundled and built in-house, so a project file is complete
   on its own. An asset id this version does not have is kept in the project
   and shown as a placeholder, with a notice (ADR 0008). Akriti does not
   import user meshes, so nothing needs packaging with a project. Since
   Phase 7, importing repairs broken references instead of refusing the file
   (ADR 0016, `migrations/repair.ts`).

## Consequences

- Projects survive refresh and can move between browsers via files.
- If storage is blocked (private modes, quota), the app keeps working, shows
  "Not saving", and the user can still export.
- Two tabs editing the same project overwrite each other's saves (last write
  wins). This is acceptable for now; a BroadcastChannel guard can come later.
- Each new format version must add one migration step and a test.
