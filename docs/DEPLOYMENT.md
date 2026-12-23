# Akriti — Deployment

Akriti is a fully static build with no runtime backend or third-party requests
(verified by e2e). It is hosted on **GitHub Pages from the `gh-pages` branch**.

## Branch policy

| Branch | Contains | Never contains |
|---|---|---|
| `main` | Source, docs, tests, optimised model GLBs | `dist/` (git-ignored) |
| `gh-pages` | **Only** the built site (`dist/` contents + `.nojekyll`) | Source code, history |

`gh-pages` is **rewritten as a single orphan commit on every deploy** and force-pushed,
so it stays at the size of one build (~3 MB) no matter how many times we deploy.
Sourcemaps are excluded from deploys (opt-in via `SOURCEMAP=true` for local debugging).

## How a deploy happens

`.github/workflows/deploy.yml` runs on every push to `main` (and manually via
*Actions → Deploy to GitHub Pages → Run workflow*):

1. `npm ci` → `npm run typecheck` → `npm test`. A failure stops the deploy.
2. `npm run build` with `BASE_PATH=/<repo-name>/` (taken from the repository
   name, because Pages paths are case-sensitive: this repo serves at `/Akriti/`).
3. In `dist/`: add `.nojekyll`, `git init` a fresh `gh-pages` branch, commit, and
   force-push it using the workflow's `GITHUB_TOKEN`.

Playwright e2e is not run in CI yet (it needs a browser install); run
`npm run test:e2e` locally before pushing significant changes.

## One-time repository setup

After the first successful workflow run creates the `gh-pages` branch:
**Settings → Pages → Build and deployment → Source: "Deploy from a branch" →
Branch: `gh-pages`, folder `/ (root)` → Save.**

The site will then be at `https://<user>.github.io/Akriti/`.

## Local builds

```bash
npm run build                     # base "/"
npm run build:pages               # base "/Akriti/" (matches GitHub Pages)
BASE_PATH=/anything/ npm run build
npx vite preview                  # serve dist/ (honours BASE_PATH if set)
```

- `vite.config.ts` normalises `BASE_PATH` (adds leading/trailing slashes).
- All runtime asset URLs derive from `import.meta.env.BASE_URL`.
- The e2e suite runs against a subpath build, so subpath breakage is caught continuously.
- **Gallery pages** (Roadmap 2): the build writes a real page per piece at
  `gallery/<id>/index.html` (its own title and link-preview tags) and the
  site's `404.html` (the gallery page, which says what is missing; GitHub
  Pages serves it for any unknown address). There is no client-side router.
- `SITE_ORIGIN` (set in the workflow to `https://<owner>.github.io`) makes
  the preview image and page addresses absolute, as link previews need.
  Without it they are relative to the site.
- Published gallery files (`public/gallery/<id>/`) are committed; re-make
  them with `node scripts/publish-gallery.mjs` while `npx vite` runs.
