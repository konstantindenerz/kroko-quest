# Architecture decision records

One file per decision: context, decision, consequences. A decision is never rewritten; a new record supersedes it.

- [1. Use Babylon.js as the game engine](0001-babylon-js.md)
- [2. Build all 3D assets with Blender scripts](0002-scripted-blender-assets.md)
- [3. Host as a static site on GitHub Pages](0003-static-hosting.md)
- [4. Keep profiles and progress in local storage only](0004-local-profiles.md)
- [5. Keep tasks in HTML above a single 3D canvas](0005-html-ui-over-3d.md)
- [6. No third-party requests at runtime](0006-no-third-party-requests.md)
- [7. Structure content as subjects, worlds, levels and islands](0007-worlds-and-levels.md)
- [8. Vocabulary is typed on the keyboard](0008-typed-vocabulary.md)
- [9. The mini game is a limited reward](0009-limited-mini-game.md)
- [10. English for code and docs, German for players](0010-language.md)
- [11. Task ids are derived from the content](0011-content-derived-task-ids.md)
- [12. Validate content in tests, not at start-up](0012-content-check.md)
- [13. Pronunciation uses local voices only](0013-local-voices-only.md)
- [14. One simulation for the 3D and the 2D mini game](0014-shared-surf-simulation.md)
- [15. Never lose or overwrite progress](0015-safe-state.md)
- [16. Write and read our own GLB subset](0016-own-glb-pipeline.md)
- [17. Fake reflections instead of extra render passes](0017-light-without-extra-passes.md)
- [18. One full-screen world instead of 3D windows in a page](0018-one-full-screen-world.md)
- [19. One island model per topic, one file per world](0019-one-island-model-per-topic.md)
- [20. Learning content comes only from the class material](0020-content-only-from-class-material.md)
- [21. A Raspberry Pi 4 is the weakest supported device](0021-raspberry-pi-4-as-reference-device.md)
- [22. Words are shown before they are asked](0022-words-are-shown-before-they-are-asked.md)
- [23. Safari 15 is the oldest supported browser](0023-safari-15-is-the-oldest-browser.md)

See also the [design decisions](../design-decisions.md) and the [development log](../development-log.md).
