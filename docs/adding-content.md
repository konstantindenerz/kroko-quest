# Adding content

All learning content lives in `src/content/`. A world is one file; the app needs no other change.

| File | Purpose |
| --- | --- |
| `index.js` | List of subjects and worlds, plus the `extras` per world |
| `en-w1.js`, `en-w2.js`, `ma-w1.js` | The existing worlds |
| `en-w2-words.js`, `en-w2-texts.js` | Vocabulary with its printed example sentences, reading texts |
| `text-check.js` | `textCheck({ caps, fix, wanted })`, makes the check of a writing task |
| `kit.js` | Short builders for tasks, clock helpers, stable ids, grading scale |
| `check.js` | `check(subjects, { extras, samples })`, lists every problem in one readable error |
| `_template.js` | Small complete world to copy |

Code, comments and file names are English. Everything the player reads is German, except the English being learned.

## A new world in four steps

1. Copy `_template.js`, for example to `en-w3.js`. For a world with a word list `en-w2.js` is the better model.
2. Replace the content. A world has 3 levels with 4 islands each and a finale.
3. Register it in `index.js`:

   ```js
   import * as enW3 from "./en-w3.js";
   // subjects: { id: "en", name: "Englisch", worlds: [enW1.world, enW2.world, enW3.world] }
   // extras:   [enW1, enW2, enW3, maW1].map(…)
   ```

4. Check it:

   ```sh
   node --test test/content.test.mjs
   ```

   The structure test covers every registered world. The tests about wording, solutions and known words read the pools of `en-w1` and `en-w2`; add the new world to `pools` at the top of `test/content.test.mjs` and give it its own word list.

## Rules

- **Only words, rules and task types of the class material** ([ADR 0020](adr/0020-content-only-from-class-material.md)). Start with the word list, see "Known words" below.
- **Ids never change.** Island ids and maths skill keys are the keys of saved progress. They must be unique in the whole app: `s1`…`s12`, `en2s1`…`en2s12`, `m1`…`m12`, `fin`, `en2fin` and `mfin` are taken. Name new ones after subject and world (`en3s1`). Never use `s13` or `s14`: the import of old saves redirects them.
- Task ids are derived from type, question and solution by `worldWithIds()`. Correcting one of these resets the progress of that single task. Changing a tip, a rule or an additional answer does not. `worldWithIds(world, { plain, saved })` can take names out of the text before the id is made (`plain`) and map derived ids to older ones (`saved`); `en-w1.js` uses both, so progress from the previous app stays valid.
- **Printed example sentences count as much as the words.** Every one appears word for word, see "Word list" below.
- **Vocabulary is typed** (type `v`). Tiles (type `b`) are for building sentences only.
- List every valid answer. A right answer marked as wrong is the worst bug a learning app can have.
- Take names and sentences from the class material as they are (ADR 20). No private people. Export the names as `NAMES`, the test takes them out before it looks for unknown words.
- Never ask for facts about a character from memory. Show them in the task, for example with the scene `read`.
- British spelling. List the American spelling as an additional answer if it is common (`colours`, `colors`).

## Known words

`test/fixtures/en-w1-words.json` lists every English word the class knows, in lower case, one entry per form (`shop` and `shops`). The test "every English word is known to the class" fails for any other word in a question, option, wrong tile, first answer, reading text or listening text. Names from `NAMES` are the only exception. `en-w2` may use these words and those in `test/fixtures/en-w2-words.json`. Additional answers are tolerated spellings and are not checked.

If the test fails, reword the task. Add a word to the list only if it appears in the class material. The list holds words only: no titles, publishers or page numbers. `test/known-words.mjs` knows by the `hint` which questions and options are German; a new German prompt has to be added there.

## Word list

`en-w2-words.js` holds one row per word: `["to visit", "besuchen", "tip", "Can we [visit] Grandma on Sunday?"]`. The row becomes a typed word and, for every sentence, a typed gap. `test/fixtures/en-w2-vocabulary.json` is the printed list; a test fails if a word or a sentence of it is missing.

### Cards

A word is never asked before it was shown ([ADR 0022](adr/0022-words-are-shown-before-they-are-asked.md)). On a vocabulary island every typed word carries its card, and every printed sentence names the word it belongs to:

```js
V("Schreibe es auf Englisch.", "in einen Club eintreten", ["join a club", "to join a club"], "tip", {
  card: { en: "to join a club", ex: ["You like basketball? [Join] our basketball club!"] },
})
V("Welches Wort fehlt? „eintreten“", "You like basketball? ___ our basketball club!", "Join", "tip", { printed: true, of: "to join a club" })
```

- `card.en`: the word as the list prints it, a verb with `to`, a noun without its article. It must be one of the answers.
- `card.ex`: the printed sentences, each with the word in `[ ]`.
- `of`: the `card.en` of the word a sentence belongs to.

`words()` and `sentences()` in `en-w2.js` make both from one row of the word list. The app does the rest: a round introduces five new words in the order of the list (card, a first question with the first letters, a second one without help), learned words return in later rounds and in the daily mix, and the full round with dictation starts when every word of the island is learned. Typed tasks without `card` or `of` on such an island, a plural for example, appear only in the full round. `check()` reports a card that does not fit its task and a sentence without a card.

Words at the top of a word list that still belong to the previous unit go into the vocabulary island of that earlier world, with their sentences. Example: `lastWords` in `en-w1.js`, checked against `test/fixtures/en-w1-vocabulary.json`. Append them as new groups so that the ids of the existing tasks stay.

## World, island, finale

```js
export const world = worldWithIds({
  id: "en-w3", name: "…", sub: "…",
  levels: [{ name: "Hafen: …", islands: [island, island, island, island] }, /* … 3 levels */],
  finale: { id: "en3fin", ico: "crown", name: "Probearbeit", sub: "…", minutes: 45, build, grade }
});
```

### Look of a world (optional)

Every world has its own sky, light and landmark. `theme` sets it; missing fields, or a missing `theme`, get a default that depends on the position of the world in its subject.

```js
theme: { mood: "sunset", neon: ["cyan", "orange"], landmark: "lighthouse", emblem: "mast", layout: "wave" }
```

| Field | Values | Meaning |
| --- | --- | --- |
| `mood` | `sunset`, `evening`, `night`, `mix` | Sky, sun or moon, water and light |
| `neon` | two of `turquoise`, `cyan`, `orange`, `gold`, `pink` | First: frames and water. Second: emblem and name signs |
| `landmark` | `lighthouse`, `hotel`, `pool`, `bar` | Prominent island on every map, centre of the world in the selection |
| `emblem` | `mast`, `shapes`, `arch`, `palm`, `wave` | Large neon figure beside the landmark |
| `layout` | `wave`, `arc` | How the islands are spread |

`check()` reports unknown fields and values. The lists live in `src/core/themes.js`, the colours of a mood in `src/stage/palette.js`. Give neighbouring worlds different landmarks and emblems, they are what the player recognises in the world selection.

While a subject has only one world, the selection shows a dark silhouette with "Bald" beside it. It disappears when a second world is registered.

Island: `{ id, ico, name, sub, intro?, groups, boss?, write? }`

- `groups`: `[{ n, items, rule? }]`. In every round `n` tasks are drawn from `items`. `rule` applies to all tasks of the group without a rule of their own.
- `intro`: one or two sentences shown before the island starts.
- `boss`: skills for the boss round (maths).
- `write`: a writing task, see below. With `groups` as well, the player chooses between a round and the text.
- `learn: true`: a vocabulary island. Its words are shown on a card before they are asked, see "Cards" below. The player sees how many words are new, learned and sure, and gold needs every typed task right at the first try, not only one round without mistakes.

Finale: `build()` returns `[{ name, items }]` and is called at every start, `grade(share)` turns 0…1 into a grade from 1 to 6 (`grade` from `kit.js` fits).

In rule texts ` · ` starts a new line and ` → ` is shown as an arrow.

## Task types

Every task has `hint` (what to do) and `q` (the question). `___` marks one gap in `q`. `rule` is the explanation after a mistake.

### `v` Vocabulary, typed

```js
V("Schreibe es auf Englisch.", "Arbeitsheft", ["workbook", "a workbook"], "work + book, zusammengeschrieben.")
// { t: "v", hint, q, ans: [String], tip }
```

- `ans`: all valid answers, the first one is shown as the solution.
- `tip`: required. Shown as help after the second mistake. Say where the spelling is tricky.
- Not needed in `ans`: variants with a capital first letter, without the final punctuation, or with a space instead of a hyphen. The app accepts them.
- `say` (optional): text for the button that reads the word aloud *after* it is solved. Default is `ans[0]`.
- To read something aloud *before* the answer (dictation), use the scene `hear`:

```js
V("Hör genau hin.", "Schreibe das Wort, das du hörst.", "favourite", "In der Mitte steckt our.", { scene: { k: "hear", say: "favourite." } })
```

### `b` Sentence from tiles

```js
B("Sag es auf Englisch:", "Kai kann nicht schwimmen.", "Kai|can't|swim", "can|swims")
// { t: "b", hint, q, ans: ["Kai|can't|swim"], x: "can|swims", end? }
```

- `|` separates tiles. Several solutions: a list, all with the same number of tiles (the app checks as soon as that many are placed).
- `x`: wrong tiles. None of them may occur in a solution.
- The first letter is capitalised automatically. `end: "?"` replaces the full stop.

### `t` Grammar, typed

```js
T("am, is oder are?", "The trainers ___ cool.", "are", { rule: "trainers = they → are" })
```

- Without `___` a whole sentence is expected, including its final punctuation (not in the finale).
- Common long and short forms are treated as equal (`isn't`, `is not`). `strict: true` switches that off.

### `c` Choice

```js
C("Was passt?", "___ two shops.", ["There are", "There is"], { rule: "Mehrzahl → There are" })
C("a oder an?", "___ apple", ["a", "an"], { fix: "an" })
```

`opts[0]` is right and the app shuffles. With `fix` the order stays and `fix` names the right option.

### `k` Set the clock

```js
clockSet(6, 30)    // { t: "k", hint, q: "It's half past six.", h: 6, m: 30, rule }
clockRead(1, 45)   // choice with a clock picture
clockHear(2, 15)   // choice after listening
```

Hours 1 to 12, minutes in steps of five.

### Scenes

A `scene` is shown above any task:

| Scene | Meaning |
| --- | --- |
| `{ k: "hear", say }` | Read aloud when the task opens |
| `{ k: "read", title, text }` | Reading text, `\n` starts a new line |
| `{ k: "sign", e, no? }`, `{ k: "card", e }` | Sign or card with a picture, `no: 1` crosses it out |
| `{ k: "box", e, n }` | Box with `n` things |
| `{ k: "clock", h, m }`, `{ k: "log", w }`, `{ k: "echo", y }` | Clock, word, yes/no |

The pictures for `e` are listed in `src/ui/pictures.js`.

## Maths: skills instead of tasks

A maths group has `skills` instead of `items`. A skill makes a new task on every call:

```js
{ key: "m13.runden", tag: "Runden", gen: () => ({ t: "n", hint: "Runde auf Zehner.", q: "47", ans: 50, why: "Ab 5 wird aufgerundet.", steps: ["47", "= 50"] }) }
```

`key` starts with the island id. `gen()` returns one task or a list of tasks that belong together. `why` is the explanation, `steps` the calculation line by line.

| Type | Task | Fields |
| --- | --- | --- |
| `c` | Choice | `opts`, `right`: index |
| `m` | Several right options | `opts`, `right`: list of indexes |
| `n` | Type a number | `ans`: natural number, `unit?` |
| `b` | Build a term from tiles | `ans`: list, `extra`: wrong tiles |
| `f` | Tap the place | `toks`, `right`: list of indexes, `rows?` |
| `r` | Fill in a calculation tree | `tree` |
| `w` | Written calculation | `op`, `a`, `b` |

Note the difference: in fixed tasks the first option is right, in generated ones `right` is an index. Compute solutions, never type them. `test/content-math.test.mjs` recalculates every generator of `ma-w1` with its own parser; a new maths world needs the same.

## Writing task

```js
write: { min: 5, hint: "…", template: "…", placeholder: "…", checks: ["…"], check: (text, min) => [{ k: "Satzanfang", msg: "…" }] }
```

`check` returns one entry per kind of slip; an empty list means nothing was found. Put it on an island or on the finale. `textCheck` from `text-check.js` covers the usual slips.

## Extras

`extras` is the second export of a world file. All parts are optional.

- `mix`: tasks for the daily mix. Use `withIds(list, prefix)` and give each task a `topic`, a German label.
- `sections`: `[{ name, sid }]`, which island to practise when a section of the finale went badly. `name` must equal the section name from `build()`.
- `reading`, `language`: pools for the finale of `en-w1`. The app also registers them for the daily mix, so mistakes from the finale come back there.

## Proofreading

```sh
node test/content.test.mjs --list s9          # an island, mix, language or reading as text
node test/content-math.test.mjs --sample 3 m4 # three samples per maths skill
node test/content-math.test.mjs --exam        # one maths exam
```
