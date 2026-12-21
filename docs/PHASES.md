# Akriti — Phase Roadmap & Status

At-a-glance status of the implementation phases defined in `Claude.md` §14.
Update this file at the end of every phase. Detailed per-phase reports live in
[`docs/phase-reports/`](phase-reports/).

**Legend:** ✅ complete · 🟡 in progress · ⏸ not started · ⛔ blocked

| # | Phase | Status | Win condition | Report |
|---|-------|--------|---------------|--------|
| 0 | Foundation & technical validation | ✅ complete | PASS — live at [dhawal-pandya.github.io/Akriti](https://dhawal-pandya.github.io/Akriti/) | [phase-0](phase-reports/phase-0.md) |
| 1 | Core posing engine | ✅ complete | PASS — live | [phase-1](phase-reports/phase-1.md) |
| 2 | Pose library & project persistence | ✅ complete | PASS — live | [phase-2](phase-reports/phase-2.md) |
| 3 | Modular deity figure system (multi-arm, hair, crowns) | 🟡 next | — | — |
| 4 | Hands, fingers & mudras | ⏸ | — | — |
| 5 | Accessory & object studio | ⏸ | — | — |
| 6 | Advanced figure & scene composition | ⏸ | — | — |
| 7 | Export & finishing | ⏸ | — | — |

---

## Phase 0 — Foundation & technical validation ✅

**Happy path:** open the app → see a human model in a 3D viewport → rotate the camera.

| Task | Status |
|------|--------|
| React + Vite + TypeScript scaffold | ✅ |
| Tailwind CSS v4 with light/dark theme tokens | ✅ |
| Three.js + React Three Fiber + Drei viewport | ✅ |
| Zustand stores (figure, workspace) — state is source of truth | ✅ |
| Base human model research & selection (Quaternius UBC, CC0) | ✅ |
| Asset pipeline script (glTF → optimised GLB, WebP textures) | ✅ |
| Canonical rig + UE-mannequin bone mapping | ✅ |
| Skeleton exposed, inspected (rig inspector) & controlled programmatically (rig test pose) | ✅ |
| Orbit / pan / zoom camera (mouse + touch), aspect-aware framing, reset | ✅ |
| WebGL-unavailable fallback, context-loss and model-load error handling | ✅ |
| Vitest + React Testing Library unit tests | ✅ |
| Playwright e2e (desktop + mobile, under `/akriti/` subpath) | ✅ |
| Subpath-ready build (`BASE_PATH`) | ✅ |
| GitHub Pages workflow → `gh-pages` branch (build files only, single orphan commit) | ✅ live, verified in a real browser |
| Docs: PRODUCT, ARCHITECTURE, DATA_MODEL, ASSET_PIPELINE, MOBILE_UX, TESTING, DEPLOYMENT, ADRs | ✅ |
| Phase report + Git commit | ✅ |

**Live:** https://dhawal-pandya.github.io/Akriti/ (deploys on every push to `main`).

**Open items carried forward:** test on a physical phone and in Safari/Firefox;
anatomical joint frames (Phase 1); hair assets (Phase 3/5).

---

## Phase 1 — Core posing engine ✅

**Happy path:** select a shoulder, rotate the arm, adjust an elbow, change the torso posture, inspect from another angle.

| Task | Status |
|------|--------|
| Joint frames: anatomical axes + limits per canonical joint (relaxable) | ✅ |
| Joint selection (tap/click on figure + joint list) | ✅ |
| Rotation gizmo (direct manipulation) | ✅ |
| Inspector sliders (X/Y/Z), same pose state as gizmo | ✅ |
| Reset joint | ✅ |
| Whole-body position / rotation | ✅ |
| Camera view presets (front/back/left/right/top/bottom/¾, free) | ✅ |
| Camera / Edit mode switch (touch-safe) | ✅ |
| Tests + phase report + commit | ✅ |

**Open items:** fingers selectable (Phase 4); gimbal flip on gizmo near ±90°; focus-selected camera action; physical-device testing.

---

## Phase 2 — Pose library & project persistence ✅

**Happy path:** load a standing preset, modify the arm, save the project, refresh, reopen and recover the exact pose.

| Task | Status |
|------|--------|
| Versioned pose & project schema (Zod) | ✅ |
| Pose presets by category (Basic, Everyday, Athletic, Yoga, Dance, Martial arts) | ✅ |
| Apply preset (editable afterwards) | ✅ |
| Undo / redo | ✅ |
| Reset pose, mirror pose | ✅ |
| IndexedDB projects: named, list, rename, duplicate, delete, autosave, recovery | ✅ |
| JSON import / export (project + pose-only) with validation | ✅ |
| Tests + phase report + commit | ✅ |

**Also delivered:** hips offset in pose data (kneel, sit, crouch), grounded presets and "Drop to floor", copy limb to the other side.
**Open items:** multi-tab editing of the same project is last-write-wins; finger poses in presets are rough until Phase 4.
