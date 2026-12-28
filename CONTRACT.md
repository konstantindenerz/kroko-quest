# Interfaces

What one part of the game relies on in another. Decisions and their reasons are in `docs/adr/`, how to add tasks and worlds is in `docs/adding-content.md`.

## Rules that hold everywhere

- Code, comments and docs are English. Everything the player reads is German, except the English learning content.
- No requests to other servers at runtime. Models use no Draco, Meshopt or KTX2, because Babylon loads those decoders from a CDN.
- The game is fully playable without WebGL (`stage === null`).
- No light flashes more than three times per second, and none across a large area.

## Models

Blender scripts in `3d/` write `3d/models/*.glb`; `node 3d/pack_models.mjs` packs them into the `public/models/*.json` that the game loads. The `3d/check_*.mjs` scripts check the limits below. All models: y up, front towards +Z, origin at the bottom centre, no textures. Materials that glow are called `neon.*`.

| File | Limit | Built by |
| --- | --- | --- |
| `kroko.glb` | 1.7 MB, 45,000 triangles with all gear | `build_kroko.py` |
| `kroko-lite.glb` | 12,500 triangles without gear | `build_kroko.py` |
| `world.glb` | 2.8 MB | `build_world.py` |
| `rescue.glb` | 2,500 triangles for boat and figure | `build_rescue.py` |
| `islands-<world>.glb` | 1.5 MB, 2,700 triangles per island or finale | `build_islands.py`, `islands_en_w2.py` |

- `kroko`: armature `kroko_rig`, about 2 units tall. Gear is one mesh each (`gear.shades`, `gear.cap`, …), all visible in the file. `kroko.sleeves` is hidden under the jacket.
- Clips `idle`, `run`, `surf`, `think` and `dance` loop; the others start and end in the first pose of `idle`. Gestures (`shaka`, `wink`, …) drive only the upper body and start and end in the first pose of `surf`.
- `world`: one top-level node per template; the names are in `src/stage/extras.js`. Islands are about 6 units wide with free space for Kroko at the front.
- `islands-<world>`: nodes `isle.<island id>` and `isle.<subject>-finale`. Children called `spin.*`, `swing.*` and `bob.*` move by themselves. An island without a model of its own gets one of the shared ones.
- `rescue`: `rescue.boat`, and for each figure `rescue.<figure>` and `rescue.<figure>.hair`; bow towards +Z, waterline at y = 0.

`3d/render_stills.py` renders the pictures in `public/img/` for devices without WebGL and for the gear.

## Content

`src/content/index.js` exports `subjects` and `extras[worldId]`; `check(subjects)` in `src/content/check.js` throws on structural errors.

```js
World   { id, name, sub, theme, levels: [{ name, islands: [Station × 4] } × 3], finale }
Station { id, ico, name, sub, intro?, groups: [{ n, items | skills, rule? }], boss? }
Finale  { id, name, sub, minutes, build(): [{ name, items }], grade(share): 1…6 }
```

Saved games refer to the ids of worlds, islands and tasks, so these never change.

## Stage

One canvas behind the whole interface. Rectangles and points are CSS pixels of the window.

```js
const stage = await createStage(canvas, { reducedMotion, baseUrl, islands, first, quality }); // null without WebGL 2

// Places. The promise resolves when the camera has arrived; a new call cancels the running one.
stage.showMap({ subject, bay, theme, islands: [{ id, stars, gold }], current, finale, inset, onAnchors })
stage.showPlay({ island, figure, face, map, land })   // figure() returns the rectangle Kroko may fill
stage.showTitle({ figure, face, quick, map })
stage.showWorlds({ worlds: [{ id, theme, done, soon }], current, inset, onAnchors })
stage.turnWorlds(id)
stage.showChest({ figure })
stage.celebrate("level" | "world", { figure })
await stage.loadSurf()                                // needed once before the first ride
stage.rescue.speaker = speaker | null                  // draws the bubble of the rescue boat: src/ui/rescue-bubble.js
stage.rescue.pass({ side: 1 | -1 })                   // the boat comes by once during a ride
stage.surf({ stage: 1 | 2 | 3, onScore, onTime, onEnd, onEvent })   // { move(-1 | 1), jump(), pause(), resume(), stop() }
stage.skip()                                          // ends a flight at once
stage.hide()
stage.dispose()

// Reactions
stage.setBoard(fn | null)                             // fn returns the rectangle of the HTML board
stage.tone("idle" | "good" | "bad" | "boss" | "gold")
stage.mood("correct" | "wrong" | "cheer" | "think" | "wave" | "idle", { streak, first })
stage.setGear("headphones" | "cap" | "chain" | "mirror" | "crown" | "jacket2" | null)
stage.splash(x, y)
stage.onHead = ({ x, y, height, still }) => {}        // where the speech bubble belongs
```

Kroko surfs all the time inside a level and stands on land only for chests, celebrations and the changing room. `canvas.dataset.kroko` says `surf` or `land`.

`src/stage/quality.js` picks one of the levels high, medium and low from the graphics chip and the measured frame rate; `quality` fixes it. The low level is for a Raspberry Pi 4: `src/stage/cheap*.js` redraws the scene with cheap materials. A new mesh gets them only if its material comes from `core.material` or `core.props`, and one added after the start needs `core.dress()`. `document.body.dataset.tier` and `stage.stats().tier` name the level.

## Saved games

One key in `localStorage`: `kroko-quest-v1`. `src/core/storage.js` also reads export files and the states of the previous app (`v: 3`).
