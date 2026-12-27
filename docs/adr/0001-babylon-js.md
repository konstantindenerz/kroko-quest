# 1. Use Babylon.js as the game engine

Date: 2026-12-27
Status: Accepted

## Context

The app needs skinned characters with blended animations, neon glow, an animated map, celebrations and a small 3D mini game, all in the browser. Candidates were three.js, PlayCanvas and Babylon.js.

## Decision

Use Babylon.js 9 through its ES module packages, importing single modules so the bundler can drop the rest.

## Consequences

- Animation groups, glow layer and glTF loading come with the engine instead of being written by hand.
- The bundle is larger than with a bare renderer, so the stage is loaded with a dynamic import after the UI is usable.
- Some Babylon features fetch decoders or textures from its CDN. Those features are not used (see ADR 6).
