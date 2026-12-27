# Kroko Quest

A browser game for practising English and maths. Players clear islands on a neon map, type vocabulary on the keyboard, beat bosses and spend their reward plays on Kroko-Surf.

The interface is German, code and documentation are English. All progress stays in the browser (`localStorage`); the page makes no requests to other servers.

## Develop

Node 24 or newer.

```sh
npm install
npm run dev            # development server
npm test               # unit and content tests
npm run build          # static page in dist/
npm run test:browser   # builds, then plays the app in a headless Chromium
```

The browser test needs a Playwright Chromium (`npx playwright install chromium-headless-shell`) or `CHROME_BIN`. On machines without a graphics card set `KROKO_WEBGL=swiftshader`. Screenshots end up in `shots/app/`.

## Structure

| Path | Content |
|---|---|
| `src/content/` | Tasks and worlds, see `docs/adding-content.md` |
| `src/core/` | Learning logic, rewards and saved state, without any interface |
| `src/ui/` | Interface. All texts: `text.de.js`. All colours, fonts and glow: `theme.css` |
| `src/stage/` | 3D stage (Babylon.js), loaded after the interface |
| `3d/`, `public/models/`, `public/img/` | Model sources, models and still images |
| `docs/` | Decisions and guides |

Without WebGL the game stays complete: still images replace the 3D scenes and Kroko-Surf runs in 2D.

## Publish

A push to `main` runs the tests, builds and deploys `dist/` to GitHub Pages (`.github/workflows/pages.yml`). The repository setting *Pages → Source* must be *GitHub Actions*. All paths are relative, so any sub path works.

## Fonts

Yellowtail (Apache 2.0), Tilt Neon, Atkinson Hyperlegible Next and Mono (SIL OFL 1.1). Licence texts are in `public/fonts/`.
