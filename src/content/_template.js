/* Template for a new world. Copy this file (for example to en-w2.js), replace the content and register it in index.js.
   Every task format is explained in docs/adding-content.md. This file itself is not part of the app, but a test keeps it valid. */
import { V, B, T, C, clockRead, clockSet, grade, shuffle, withIds, worldWithIds } from "./kit.js";

/* An island. Ids must be unique in the whole app and must never change later, because progress is saved under them. */
const w2s1 = {
  id: "w2s1",
  ico: "abc",
  name: "Am Hafen",
  sub: "Wörter und Sätze",
  intro: "Ein kurzer Satz, der Lust auf die Insel macht.",
  groups: [
    /* n tasks are drawn at random from items in every round. rule is shown after a mistake if the task has no rule of its own. */
    {
      n: 2,
      items: [
        V("Schreibe es auf Englisch.", "Anker", ["anchor", "an anchor"], "Das h hört man nicht: an-ch-or."),
        V("Schreibe es auf Englisch.", "Segel", ["sail", "a sail"], "Mit ai: s-ai-l."),
        V("Hör genau hin.", "Schreibe das Wort, das du hörst.", "harbour", "Am Ende our.", {
          scene: { k: "hear", say: "harbour." },
        }),
      ],
    },
    {
      n: 1,
      rule: "Das Verb steht direkt hinter can.",
      items: [
        B("Sag es auf Englisch:", "Ich kann segeln.", "I|can|sail", "can't|sails"),
        T("can oder can't?", "Can you sail? – Yes, I ___.", "can"),
      ],
    },
    {
      n: 1,
      items: [
        C("Was passt?", "The boats ___ fast.", ["are", "is", "am"], { rule: "boats = they → are" }),
        clockRead(4, 15),
        clockSet(9, 30),
      ],
    },
  ],
};
/* Placeholder islands, so that the structure is complete: 3 levels with 4 islands each. */
const island = (n) => ({
  id: "w2s" + n,
  ico: "bricks",
  name: "Insel " + n,
  sub: "Thema",
  groups: [
    { n: 1, items: [C("Was fehlt?", "Island number " + n + " ___ new.", ["is", "are"], { rule: "island = it → is" })] },
  ],
});

/* Tasks for the daily mix. topic is shown above the task. */
const mix = withIds(
  [T("in, on, at oder to?", "The race is ___ Sunday.", "on", { rule: "on = Tag oder Datum", topic: "in · on · at" })],
  "w2mix",
);

export const world = worldWithIds({
  id: "en-w2",
  name: "Name der Welt",
  sub: "Worum es geht",
  /* Optional look of the world, see docs/adding-content.md. Every field may be left out. */
  theme: { mood: "mix", neon: ["cyan", "gold"], landmark: "pool", emblem: "palm", layout: "wave" },
  levels: [
    { name: "Hafen: …", islands: [w2s1, island(2), island(3), island(4)] },
    { name: "Riff: …", islands: [5, 6, 7, 8].map(island) },
    { name: "Skyline: …", islands: [9, 10, 11, 12].map(island) },
  ],
  finale: {
    id: "w2fin",
    ico: "crown",
    name: "Probearbeit",
    sub: "Alles aus dieser Welt",
    minutes: 45,
    grade,
    /* Called at every start. Returns the sections with their tasks. */
    build: () => [
      { name: "A Words", items: shuffle(w2s1.groups[0].items).slice(0, 2) },
      { name: "B Language", items: mix.slice() },
    ],
  },
});

/* sections: which island to practise when a section of the finale went badly ("mix" = daily mix). */
export const extras = {
  mix,
  sections: [
    { name: "A Words", sid: "w2s1" },
    { name: "B Language", sid: "mix" },
  ],
};
