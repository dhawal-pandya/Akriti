# Akriti · आकृति

A browser-based 3D posing and composition studio for human figures and Hindu
deity representations. Runs entirely in the browser: no backend, no account.

> **Status:** Phase 3 complete (posing, presets, projects, multi-arm figures, hair/headwear/held objects). Live: https://dhawal-pandya.github.io/Akriti/ · See [docs/PHASES.md](docs/PHASES.md).

## Quick start

```bash
npm install
npm run dev            # http://localhost:5173/
npm test               # unit + component tests
npx playwright install chromium   # once
npm run test:e2e       # end-to-end (desktop + mobile, under /akriti/ subpath)
npm run build          # static production build → dist/
```

## Documentation

- [Product](docs/PRODUCT.md) · [Architecture](docs/ARCHITECTURE.md) · [Data model](docs/DATA_MODEL.md)
- [Asset pipeline](docs/ASSET_PIPELINE.md) · [Mobile UX](docs/MOBILE_UX.md) · [Testing](docs/TESTING.md) · [Deployment](docs/DEPLOYMENT.md)
- [Roadmap & status](docs/PHASES.md) · [Decisions (ADRs)](docs/decisions/)
- Full specification: [Claude.md](Claude.md)

## Credits

Base human models: **Universal Base Characters** by
[Quaternius](https://quaternius.com/packs/universalbasecharacters.html), CC0 1.0.
