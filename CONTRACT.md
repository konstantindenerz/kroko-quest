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

- Character: `3d/lib.py`, `3d/build_kroko.py`, `3d/kroko_anim.py`, `3d/check_kroko.mjs`, `public/models/kroko.glb`
- World: `3d/build_world.py`, `3d/render_stills.py`, `3d/check_world.mjs`, `public/models/world.glb`, `public/img/` (uses `3d/lib.py`, does not change it)
- App: `package.json`, `vite.config.js`, `index.html`, `src/main.js`, `src/core/`, `src/ui/`, `public/fonts/`, `test/app*`, `README.md`
- Content: `src/content/`, `docs/adding-content.md`, `test/content*`
- Stage: `src/stage/`, `stage-demo.html`, `test/stage*`
- `docs/` is documentation. The build goes to `dist/`.

## Decisions

Architecture decisions live in `docs/adr/`, visual and game design decisions in `docs/design-decisions.md`. Each part reports its own noteworthy decisions (context, decision, consequences) at the end of its work instead of editing these files.

## kroko.glb (at most 1.5 MB, at most 45,000 triangles including gear)

- About 2 units tall, stands on y = 0, faces +Z (glTF). Armature `kroko_rig`, mesh `kroko`.
- Gear as separate meshes: `gear.shades`, `gear.headphones`, `gear.cap`, `gear.chain`, `gear.crown`, `gear.jacket2`, plus `gear.board`. All are visible in the file; the stage toggles them.
- Base outfit: surfer (open hawaiian shirt, shorts, necklace). Sunglasses sit on the forehead or eyes through `gear.shades`.
- Clips: `idle`, `wave`, `run`, `surf`, `think`, `correct`, `wrong`, `cheer1`, `cheer2`, `cheer3`, `dance`, `open`. Looping: `idle`, `run`, `surf`, `think`, `dance`. The others start and end in the first pose of `idle`.

## world.glb (at most 2.8 MB)

- One top-level node per template, origin at the bottom centre, y up: `island.a`, `island.b`, `island.c`, `island.d`, `island.finale` (about 6 across, top at y = 0.5, clear standing area for Kroko at the front, +Z), `palm.a`, `palm.b`, `flamingo.a`, `flamingo.b` (standing), `flamingo.float` (pool float), `flamingo.neon` (neon tube sign), `car` (white 80s wedge sports car of our own design, no brand; children `car.wheel.fl`, `car.wheel.fr`, `car.wheel.bl`, `car.wheel.br`, faces +Z, about 4 long), `skyline`, `sun`, `neon.arch`, `neon.palm`, `neon.wave`, `lamp`, `chest` (child `chest.lid`, hinge at the back, x axis), `trophy`, `boat`, `buoy`, `crate`, `coin`, `ramp`.
- Glowing parts use an emissive material whose name starts with `neon.`. Colours come from materials or vertex colours, no textures.
- `public/img/map-1.webp` … `map-3.webp`, `reward.webp`, `kroko.webp` (transparent background): stills for devices without WebGL, at most 250 kB each.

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

```js
export async function createStage(canvas, { reducedMotion, baseUrl }): Promise<Stage | null>   // null without WebGL 2 or on load failure
stage.showMap({ subject, islands: [{ id, stars, gold }], current, finale: { id, done }, onAnchors })
//   onAnchors([{ id, x, y, visible }]) in CSS pixels: the app places HTML buttons there. The stage itself never captures clicks.
stage.travel(id): Promise            // Kroko surfs to the island, at most 1.6 s, cancelled by the next call
stage.showPlay({ rect })             // Kroko in the task view, rect = slot in CSS pixels; setRect(rect) on resize
stage.mood(name, { streak }?)        // "correct" | "wrong" | "cheer" | "think" | "wave" | "idle"
stage.setGear(name | null)           // "shades" | "headphones" | "cap" | "chain" | "crown" | "jacket2"
stage.celebrate("level" | "world"): Promise
stage.surf({ seconds: 60, onScore(n), onEnd({ score, coins, reason }) }): { move(-1|1), jump(), pause(), resume(), stop() }
stage.hide(); stage.dispose(); stage.stats()   // { fps, mode, clip, drawCalls, triangles }
```

- The app must be fully playable with `stage === null`.
- The stage pauses while the page is hidden, lowers quality by itself at a low frame rate, and shows calm stills without camera moves for `reducedMotion`.
- No light effect flashes more than three times per second and none flashes across a large area.

## Progress and rewards (app)

- A level is cleared once every island has at least 1 star. Each level grants 5 plays once. The daily mix grants 1 play per day. The daily mix never lifts the stock above 5; level gifts may. Nothing is locked.
- Storage: one key, `kroko-quest-v1`. Import reads export files of this app and states of the previous one (`v: 3`, profiles with `st`, `it`, `ma`, `log`).
