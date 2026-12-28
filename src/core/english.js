/** English tasks: solution text, tiles and checking of typed sentences. */
import { asList } from "./util.js";

const NUM = {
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
const nextHour = (h) => (h % 12) + 1;

/** Time in words, for example "quarter to two". */
export function phrase(h, m) {
  if (m === 0) return `${NUM[h]} o'clock`;
  if (m === 15) return `quarter past ${NUM[h]}`;
  if (m === 30) return `half past ${NUM[h]}`;
  if (m === 45) return `quarter to ${NUM[nextHour(h)]}`;
  return m < 30 ? `${NUM[m]} past ${NUM[h]}` : `${NUM[60 - m]} to ${NUM[nextHour(h)]}`;
}

const extraTiles = (it) => (it.x || it.extra ? String(it.x || it.extra).split("|") : []);

/** All tiles of a building task: solution, distractors and tiles of other accepted solutions. */
export function tilesOf(it) {
  const [first, ...others] = asList(it.ans).map((a) => a.split("|"));
  return first.concat(
    extraTiles(it),
    others.flatMap((a) => a.filter((t) => !first.includes(t))),
  );
}

/** Joins tiles into a sentence or word. */
function joinWords(tiles, it) {
  let text = it.letters
    ? tiles.join("")
    : tiles.reduce((all, t, i) => all + (i && !/^('|n't)/.test(t) ? " " : "") + t, "");
  const capital = it.letters ? it.cap : it.cap !== false;
  if (capital) text = text.charAt(0).toUpperCase() + text.slice(1);
  return text + (it.letters ? "" : it.end || ".");
}

/** The solution as text. */
export function rightOf(it) {
  if (it.t === "c") return it.fix || it.opts[0];
  if (it.t === "k") return `It's ${phrase(it.h, it.m)}.`;
  if (it.t === "t" || it.t === "v") return asList(it.ans)[0];
  return joinWords(asList(it.ans)[0].split("|"), it);
}

const bare = (s) =>
  String(s)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

/**
 * A listening task whose transcript contains the solution. Without a voice the transcript is shown, so it must not be
 * asked.
 */
export const givesAway = (it) => it.scene?.k === "hear" && bare(it.scene.say).includes(bare(rightOf(it)));

export const plainQuotes = (s) =>
  String(s)
    .replace(/[‘’‚‛´`′ʼ]/g, "'")
    .replace(/[“”„]/g, '"');
const norm = (s) =>
  plainQuotes(s)
    .replace(/[-‐‑–]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
const loose = (s) => norm(s).replace(/[.!?]+$/, "");

const SWAP = [
  ["isn't", "is not"],
  ["aren't", "are not"],
  ["can't", "cannot"],
  ["can't", "can not"],
  ["I'm", "I am"],
  ["Don't", "Do not"],
  ["don't", "do not"],
  ["doesn't", "does not"],
  ["We're", "We are"],
  ["we're", "we are"],
  ["colours", "colors"],
  ["favourite", "favorite"],
  ["There is", "There's"],
];

/** Equivalent spellings such as long and short form. */
function variants(list) {
  const out = new Set(list);
  for (const a of list) {
    for (const [x, y] of SWAP) {
      if (a.includes(x)) out.add(a.replace(x, y));
      if (a.includes(y) && y !== "There's") out.add(a.replace(y, x));
    }
  }
  return [...out];
}

/**
 * Checks a typed answer (type t).
 * near names a near miss: "mark" (end punctuation), "case" or "short" (short form wanted).
 * exam: punctuation and the capital at the sentence start do not count in the finale.
 */
export function checkTyped(it, value, { exam = false } = {}) {
  const typed = norm(value);
  const bare = loose(typed);
  const gap = it.q.includes("___");
  const answers = it.strict ? asList(it.ans) : variants(asList(it.ans));
  const same = (list, fold) =>
    list.some((a) => (fold ? loose(a).toLowerCase() === bare.toLowerCase() : loose(a) === bare));
  const exact = same(answers, false);
  const folded = same(answers, true);
  const needsMark = !gap && bare === typed && answers.some((a) => loose(a) !== norm(a));

  if (exact && !needsMark) return { ok: true, near: "" };
  if (folded && it.was === "c") return { ok: true, near: "" };
  if (exam && (exact || (folded && /^\s*___/.test(it.q)))) return { ok: true, near: "" };
  if (exact) return { ok: false, near: "mark" };
  if (folded) return { ok: false, near: "case" };
  if (it.strict && same(variants(asList(it.ans)), true)) return { ok: false, near: "short" };
  return { ok: false, near: "" };
}

/** Islands whose gaps are typed instead of chosen in the daily mix and the finale. */
const TYPABLE = new Set(["s1", "s6", "s7", "s8"]);

export function asTyped(it) {
  const gapChoice = it.t === "c" && it.q.includes("___") && !(it.scene && it.scene.k === "hear");
  if (!gapChoice || !(it.typable || TYPABLE.has(it.sid))) return it;
  return { ...it, t: "t", ans: [rightOf(it)], was: "c" };
}
