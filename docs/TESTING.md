# Akriti — Testing

| Command | What |
|---|---|
| `npm test` | Vitest unit + component tests (jsdom; asset tests in node) |
| `npm run test:e2e` | Playwright: builds with `BASE_PATH=/akriti/`, serves via `vite preview`, runs desktop (Chrome) and mobile (Pixel 7) projects |
| `npm run typecheck` | `tsc -b` across app, tests and node configs |

First-time setup for e2e: `npx playwright install chromium`.

Headless Chromium uses SwiftShader (`--use-angle=swiftshader`) for WebGL.

## Phase 0 coverage

**Unit / component (Vitest, 47 tests)**
- `canonicalRig.test.ts`: unique IDs, expected joints, single rooted tree, side consistency, labels, mirroring.
- `bundledModels.test.ts`: reads the **real GLB files**: exist, < 2 MiB, CC0 metadata, every canonical joint mapped, **hierarchy matches the canonical rig**, material names present, no vertex colours.
- `rigBinding.test.ts`: mapping/report, rest-pose capture, offset application, idempotence, reset-to-rest, unmapped bones untouched.
- `framing.test.ts`: fits height and width at landscape/square/portrait, degenerate aspects.
- `stores.test.ts`: model switching, pose copy semantics, reset, errors, theme persistence, camera reset token.
- `bodyModels.test.ts`: URL resolution at `/` and `/akriti/`.
- `webgl.test.ts`: WebGL2/1/none/throwing detection.
- `App.test.tsx`: shell renders and stays usable with no WebGL; theme, inspector, model select, disabled test-pose button while loading.

**E2E (Playwright, 11 specs × 2 projects; mouse tests desktop-only, touch tests mobile-only)**
- Loads under `/akriti/` with no console/page errors; every request stays under the subpath.
- No requests to any other origin (no backend/runtime API).
- Rig inspector reports 65 bones / 53 mapped / none missing.
- State-driven test pose visibly changes the rendered canvas; toggles back.
- Model switching; theme toggle persists across reload.
- **Mouse:** orbit keeps distance/target; wheel zoom reduces distance; right-drag pans target; reset restores the framed view.
- **Touch (real CDP touch events):** one-finger orbit; two-finger pinch zoom.
- Portrait framing / bottom-sheet inspector on mobile.
- WebGL unavailable → fallback, shell still usable.
- Model 404 → readable error → switching model recovers.

## Manual happy path (Phase 0)

1. `npm run dev` → open http://localhost:5173/
2. Figure appears in clay material, framed, on a grid with a soft shadow.
3. Drag to orbit, right-drag to pan, scroll to zoom; reset camera button.
4. Toggle skeleton, grid, material, theme.
5. Open inspector → 65 / 53 / none → "Apply rig test pose" → arms lower, elbows flex, hip and knee flex, head tilts → return to rest.
6. Switch to Feminine.
7. Repeat on a phone (or DevTools device mode): one-finger orbit, pinch zoom.
