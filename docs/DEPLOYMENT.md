# Akriti — Deployment

**Status:** hosting is **deferred by product decision** (2026-12-21) until a
few phases are complete. No CI or deploy workflow exists yet.

## What is already in place

The app is a fully static build with no runtime backend or third-party
requests (verified by e2e). It is subpath-ready for GitHub Pages:

```bash
npm run build                     # base "/"
BASE_PATH=/akriti/ npm run build  # base "/akriti/" (GitHub Pages project site)
npm run build:pages               # shorthand for the above
npx vite preview                  # serve dist/ (honours BASE_PATH if set)
```

- `vite.config.ts` normalises `BASE_PATH` (adds leading/trailing slashes).
- All runtime asset URLs derive from `import.meta.env.BASE_URL`.
- The e2e suite always runs against a `/akriti/` subpath build, so subpath
  breakage is caught continuously.
- No client-side router yet, so no SPA 404 fallback is needed.

## When hosting is enabled (to do)

1. Push the repository to GitHub.
2. Add a workflow that runs `npm ci`, `npm test`, `BASE_PATH=/<repo>/ npm run build`,
   then `actions/upload-pages-artifact` (path `dist`) and `actions/deploy-pages`.
3. Repository settings → Pages → Source: GitHub Actions.
4. If a router is added, use hash routing or copy `index.html` to `404.html`.
