# Contract between the parts of Kroko Quest

Five parts are built in parallel. Each part changes only its own files. If something from another part is missing, build against this contract with a small stand-in.

## Ground rules

- **Language:** code, identifiers, comments, file names, test names, log messages, docs and commit messages are English. Everything the player sees (UI text, tasks, aria labels) is German with correct umlauts, except the English learning content.
- Audience: 10 to 16 years. Tone: relaxed, brief, not childish. Address the player as "du".
- Look: 80s neon at night. Ground `#0b1030` / `#1b1446`, neon turquoise `#19e3d6`, cyan `#38b6ff`, orange `#ff8a3d`, gold `#ffc83d`, pink `#ff4f9a` in small doses (at most about a sixth of the neon area). Task cards are bright and calm: ground `#fbf8f1`, text `#16142b`.
- No names of people around the developers, no school, no user name, no absolute path, no author note in code, models, images or text. Invented first names in tasks are fine. No mention of tools or assistants used to write the code.
- No requests to other servers at runtime. Fonts, engine and models ship with the build. No Draco, Meshopt or KTX2 (Babylon would fetch their decoders from its CDN); `KHR_mesh_quantization` is allowed.
- No brands or logos.
- Plain JavaScript ES modules, no UI framework. No git commands, no publishing.

## Folders and ownership

- Character: `3d/lib.py`, `3d/build_kroko.py`, `3d/kroko_anim.py`, `3d/check_kroko.mjs`, `3d/models/kroko.glb`
- World: `3d/build_world.py`, `3d/render_stills.py`, `3d/check_world.mjs`, `3d/models/world.glb`, `public/img/` (uses `3d/lib.py`, does not change it)
- App: `package.json`, `vite.config.js`, `index.html`, `src/main.js`, `src/core/`, `src/ui/`, `public/fonts/`, `test/app*`, `README.md`
- Content: `src/content/`, `docs/adding-content.md`, `test/content*`
- Stage: `src/stage/`, `stage-demo.html`, `test/stage*`
- `docs/` is documentation. The build goes to `dist/`.

## Decisions

Architecture decisions live in `docs/adr/`, visual and game design decisions in `docs/design-decisions.md`. Each part reports its own noteworthy decisions (context, decision, consequences) at the end of its work instead of editing these files.

## kroko.glb (at most 1.5 MB, at most 45,000 triangles including gear)

- About 2 units tall, stands on y = 0, faces +Z (glTF). Armature `kroko_rig`, mesh `kroko`.
- The shirt sleeves and sides are the mesh `kroko.sleeves`; the stage hides them under the jacket.
- Gear as separate meshes: `gear.shades`, `gear.headphones`, `gear.cap`, `gear.chain`, `gear.crown`, `gear.jacket2`, plus `gear.board`. All are visible in the file; the stage toggles them.
- Base outfit: surfer (open hawaiian shirt, shorts, necklace). Sunglasses sit on the forehead or eyes through `gear.shades`.
- Clips: `idle`, `wave`, `run`, `surf`, `think`, `correct`, `wrong`, `cheer1`, `cheer2`, `cheer3`, `dance`, `open`. Looping: `idle`, `run`, `surf`, `think`, `dance`. The others start and end in the first pose of `idle`.

The app loads the packed form `public/models/<name>.json`; run `node 3d/pack_models.mjs` after every model build.

## world.glb (at most 2.8 MB)

- One top-level node per template, origin at the bottom centre, y up: `island.a`, `island.b`, `island.c`, `island.d`, `island.finale` (about 6 across, top at y = 0.5, clear standing area for Kroko at the front, +Z), `palm.a`, `palm.b`, `flamingo.a`, `flamingo.b` (standing), `flamingo.float` (pool float), `flamingo.neon` (neon tube sign), `car` (white 80s wedge sports car of our own design, no brand; children `car.wheel.fl`, `car.wheel.fr`, `car.wheel.bl`, `car.wheel.br`, faces +Z, about 4 long), `skyline`, `sun`, `neon.arch`, `neon.palm`, `neon.wave`, `lamp`, `chest` (child `chest.lid`, hinge at the back, x axis), `trophy`, `boat`, `buoy`, `crate`, `coin`, `ramp`.
- Glowing parts use an emissive material whose name starts with `neon.`. Colours come from materials or vertex colours, no textures.
- `public/img/map-1.webp` … `map-3.webp`, `reward.webp`, `kroko.webp` (transparent background): stills for devices without WebGL, at most 250 kB each.

## islands-en-w1.glb and islands-ma-w1.glb (at most 2.2 MB each)

- One top-level node per island: `isle.s1` … `isle.s12`, `isle.en-finale`; `isle.m1` … `isle.m12`, `isle.ma-finale`. Same rules as the islands in `world.glb`: about 6 across, origin at the bottom centre, y up, front towards +Z, open water in front for the surfing character.
- At most 6000 triangles per island, 9000 per finale. Built by `3d/build_islands.py`, checked by `3d/check_islands.mjs`.
- Moving parts are child nodes named `spin.*` (turns around its local y axis), `swing.*` (swings around its local x axis) or `bob.*` (moves up and down).
- The stage falls back to `island.a` … `island.d` when a file or a node is missing.

## Content: `src/content/index.js`

```js
export const subjects = [
  { id: "en", name: "Englisch", worlds: [World] },
  { id: "ma", name: "Mathe",    worlds: [World] },
];
// World
{ id: "en-w1", name, sub, levels: [ { name, islands: [Station, …4] }, …3 ], finale: Finale }
// Station (as in the previous app; ids s1…s12 and m1…m12 stay)
{ id, ico, name, sub, intro?, groups: [{ n, items | skills, rule? }], boss? }
// Finale
{ id, name, sub, minutes, build(): [{ name, items: [Item] }], grade(share): 1…6 }
```

- `Item` and `Skill` keep the format of the previous app (`c`, `b`, `t`, `k`, `m`, `n`, `f`, `r`, `w` and the scenes). New: `t: "v"` for vocabulary, `{ t: "v", hint, q, ans: [String], say?, tip? }`, typed on the keyboard.
- Anything else a world needs (reading texts, daily-mix sentences, writing task with its checker) is exported by `src/content/index.js` as `extras[worldId]`.
- `check(subjects)` in `src/content/check.js` validates structure, duplicate ids and empty answers, and throws readable errors. A new world is a new file plus one entry in `index.js`.

## Stage: `src/stage/index.js`

One canvas fills the window behind the whole interface and is never moved (ADR 18). The camera travels between places in one world; the interface lies on top as HTML.

```js
export async function createStage(canvas, { reducedMotion, baseUrl, islands }): Promise<Stage | null>   // null without WebGL 2 or on load failure

// islands: ids of the worlds that have a file islands-<id>.glb; it is fetched when showMap or showPlay first names that world (subject)

// Places. Each call returns a promise that resolves when the camera has arrived. A new call cancels the running one.
stage.showMap({ subject, bay, theme, islands: [{ id, stars, gold }], current, finale: { id, done } | null, inset: { top, bottom }, onAnchors, arrive })
//   onAnchors([{ id, x, y, width, visible }]): the app hangs the name signs there. inset: space taken by its controls.
//   Another bay of the same subject lies to the side, another subject behind the sky. From the worlds the camera flies into the chosen one.
stage.showPlay({ island, figure, face: "right" | "down" | "left", map, land })
//   Kroko surfs to the water in front of the island, everything in front of it dives. land: he stands on it instead (gear only). figure() returns the rectangle he may fill, face says where the board stands.
//   map: options of showMap for the case that the island lies in another bay.
stage.showTitle({ figure, face, quick, theme }); stage.showWorlds({ worlds: [{ id, theme, done, soon }], current, inset, onAnchors }); stage.turnWorlds(id)
stage.showChest({ figure }); stage.celebrate("level" | "world", { figure })
stage.surf({ seconds: 60, onScore(n), onEnd({ score, coins, reason }), onEvent }): { move(-1|1), jump(), pause(), resume(), stop() }
stage.skip()                         // ends a flight at once
stage.hide(); stage.dispose(); stage.stats()   // { fps, mode, clip, drawCalls, triangles, quality, moving }

// Board and reactions
stage.setBoard(fn | null)            // fn returns the rectangle of the HTML board; neon tube, plate, posts and reflection follow it in every frame
stage.tone("idle" | "good" | "bad" | "boss" | "gold")   // colour of the tube
stage.mood(name, { streak, first }?) // "correct" | "wrong" | "cheer" | "think" | "wave" | "idle"; first: false after a second try
                                     // "idle" ends a running stunt at once
stage.splash(x, y)                   // a ring where the player touches the water
stage.setGear(name | null)           // "headphones" | "cap" | "chain" | "mirror" | "crown" | "jacket2"; the shades are always on
stage.onHead = fn                    // fn({ x, y, height, still }): where the speech bubble belongs
```

- **Kroko surfs all the time inside a level**: map, flight, introduction, tasks, feedback, writing, finale, mix and result. He is on land only for the chest, the celebrations and the gear. `canvas.dataset.kroko` says `surf` or `land`; the browser test watches it.
- Stunts (`src/stage/stunts.js`) move the whole figure with the board: backflip, spin, roll, grab, jump over a neon ring, never the same one twice in a row. Streaks of 3, 5 and 8 raise them. A stunt lasts at most about 1.4 s and never blocks input. With reduced motion there is only light, a smile and a calm ring.
- All rectangles and points are CSS pixels of the window. The stage never captures clicks.
- `theme` comes from `themeOf(world)` in `src/core/themes.js`; see "Look of a world" in `docs/adding-content.md`.
- The app must be fully playable with `stage === null`.
- The stage pauses while the page is hidden, draws about 30 frames per second while the player reads or types, lowers quality by itself at a low frame rate, and shows calm stills without camera moves for `reducedMotion`.
- No light effect flashes more than three times per second and none flashes across a large area.

## Progress and rewards (app)

- A level is cleared once every island has at least 1 star. Each level grants 5 plays once. The daily mix grants 1 play per day. The daily mix never lifts the stock above 5; level gifts may. Nothing is locked.
- Storage: one key, `kroko-quest-v1`. Import reads export files of this app and states of the previous one (`v: 3`, profiles with `st`, `it`, `ma`, `log`).
