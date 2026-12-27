/* Toolbox for content: short builders for the task types, clock helpers, grading scale, stable ids. No DOM.
   Player texts are German, code is English. */

/* ================= Task types ================= */
/* Vocabulary, always typed. ans: every valid spelling, the first one is shown as the solution. o.say: text to listen to before answering. */
export const V = (hint, q, ans, tip, o) =>
  Object.assign({ t: "v", hint, q, ans: [].concat(ans) }, tip ? { tip } : {}, o || {});
/* Sentence built from tiles. ans: tiles separated by |, several solutions as a list. x: additional wrong tiles. */
export const B = (hint, q, ans, x, o) => Object.assign({ t: "b", hint, q, ans: [].concat(ans), x: x || "" }, o || {});
/* Grammar gap or whole sentence, typed. */
export const T = (hint, q, ans, o) => Object.assign({ t: "t", hint, q, ans: [].concat(ans) }, o || {});
/* Choice. opts[0] is right, the app shuffles. With fix the order is fixed and fix names the right answer. */
export const C = (hint, q, opts, o) => Object.assign({ t: "c", hint, q, opts }, o || {});

/* ================= Clock ================= */
export const NUM = {
  1: "one",
  2: "two",
  3: "three",
  4: "four",
  5: "five",
  6: "six",
  7: "seven",
  8: "eight",
  9: "nine",
  10: "ten",
  11: "eleven",
  12: "twelve",
  20: "twenty",
  25: "twenty-five",
};
const nextHour = (h) => (h % 12) + 1,
  prevHour = (h) => (h === 1 ? 12 : h - 1);
export const digital = (h, m) => h + ":" + String(m).padStart(2, "0");
/* phrase(3, 45) → "quarter to four". Hours 1 to 12, minutes in steps of five. */
export function phrase(h, m) {
  if (m === 0) return NUM[h] + " o'clock";
  if (m === 15) return "quarter past " + NUM[h];
  if (m === 30) return "half past " + NUM[h];
  if (m === 45) return "quarter to " + NUM[nextHour(h)];
  return m < 30 ? NUM[m] + " past " + NUM[h] : NUM[60 - m] + " to " + NUM[nextHour(h)];
}
/* Three answers for a time, the first one is right. */
export function clockOpts(h, m) {
  const p = prevHour(h),
    n = nextHour(h);
  if (m === 0) return [phrase(h, 0), "half past " + NUM[h], NUM[n] + " o'clock"];
  if (m === 30) return [phrase(h, 30), "half past " + NUM[n], "half past " + NUM[p]];
  if (m === 15) return [phrase(h, 15), "quarter to " + NUM[h], "quarter past " + NUM[n]];
  if (m === 45) return [phrase(h, 45), "quarter past " + NUM[h], "quarter to " + NUM[h]];
  return m < 30
    ? [phrase(h, m), NUM[m] + " to " + NUM[h], NUM[m] + " past " + NUM[n]]
    : [phrase(h, m), NUM[60 - m] + " past " + NUM[h], NUM[60 - m] + " to " + NUM[h]];
}
/* The way to the time in three steps, as rule text. */
export function clockSteps(h, m) {
  const W = { 5: "five", 10: "ten", 15: "quarter", 20: "twenty", 25: "twenty-five", 30: "half" };
  if (m === 0) return "① langer Zeiger auf der 12 → o'clock · ② Stunde → " + NUM[h];
  if (m <= 30)
    return (
      "① " +
      m +
      " Minuten → " +
      W[m] +
      " · ② " +
      (m === 30 ? "genau unten" : "rechte Seite") +
      " → past · ③ Stunde, die gerade läuft → " +
      NUM[h]
    );
  return (
    "① noch " + (60 - m) + " Minuten → " + W[60 - m] + " · ② linke Seite → to · ③ nächste Stunde → " + NUM[nextHour(h)]
  );
}
/* Read a clock, set a clock, hear a time */
export const clockRead = (h, m) =>
  C("Wie spät ist es?", "It's …", clockOpts(h, m), { scene: { k: "clock", h, m }, rule: clockSteps(h, m) });
export const clockSet = (h, m) => ({
  t: "k",
  hint: "Stelle die Uhr. Ziehe den langen Zeiger.",
  q: "It's " + phrase(h, m) + ".",
  h,
  m,
  rule: clockSteps(h, m),
});
export function clockHear(h, m) {
  const opts =
    m === 30
      ? [digital(h, 30), digital(nextHour(h), 30), digital(prevHour(h), 30)]
      : [digital(h, m), m < 30 ? digital(prevHour(h), 60 - m) : digital(nextHour(h), 60 - m), digital(nextHour(h), m)];
  return C("Hör genau hin.", "Wie spät ist es?", opts, {
    scene: { k: "hear", say: "It's " + phrase(h, m) + "." },
    rule: clockSteps(h, m),
  });
}

/* ================= Other helpers ================= */
/* Share of right answers (0 to 1) → estimated German school grade */
export const grade = (share) =>
  share >= 0.87 ? 1 : share >= 0.74 ? 2 : share >= 0.62 ? 3 : share >= 0.5 ? 4 : share >= 0.3 ? 5 : 6;
export function shuffle(a) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
/* Tiles to a sentence: spaces except before 's, 're, 'm and n't, capital at the start, full stop or it.end at the end. */
export function joinTiles(tiles, it) {
  const s = tiles.reduce((a, t, i) => a + (i && !/^('|n't)/.test(t) ? " " : "") + t, "");
  return s.charAt(0).toUpperCase() + s.slice(1) + (it.end || ".");
}
/* The right answer of a fixed task (every type except the ones produced by generators) */
export const rightOf = (it) =>
  it.t === "c"
    ? it.fix || it.opts[0]
    : it.t === "k"
      ? "It's " + phrase(it.h, it.m) + "."
      : it.t === "b"
        ? joinTiles(it.ans[0].split("|"), it)
        : it.ans[0];

/* Stable id derived from the content: as long as question and solution stay the same, learning progress survives, even when tasks are added or moved within an island. */
const hash = (s) => {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
};
/* options.plain(text): text used for the id, for example without names. options.saved: { derived id: id to use instead }, keeps older progress valid. */
export function withIds(items, prefix, { plain = (x) => x, saved = {} } = {}, used = new Set()) {
  items.forEach((it) => {
    if (!it.id) {
      const own =
        prefix +
        "." +
        hash(plain(it.t + "|" + it.q + "|" + rightOf(it) + "|" + (it.say || (it.scene && it.scene.say) || "")));
      it.id = saved[own] || own;
      while (used.has(it.id)) it.id += "x";
    }
    used.add(it.id);
  });
  return items;
}
/* Gives every fixed task of a world an id. Generators (skills) have their key. */
export function worldWithIds(world, options) {
  world.levels.forEach((l) =>
    l.islands.forEach((s) => {
      const used = new Set();
      s.groups.forEach((g) => {
        if (g.items) withIds(g.items, s.id, options, used);
      });
    }),
  );
  return world;
}
