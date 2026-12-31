/** Typing vocabulary: checking, letter-by-letter comparison and help stages. */
import { asList } from "./util.js";
import { plainQuotes } from "./english.js";

const tidy = (s) =>
  plainQuotes(s)
    .normalize("NFC")
    .replace(/[‐‑–]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.!?…]+$/, "")
    .trim();

/** Hyphen versus space is rarely what a vocabulary task is about. */
const joined = (s) => s.replace(/-/g, " ");

/** Only the first letter is upper case although the word is lower case: on-screen keyboards often do this. */
const autoCapital = (typed, target) =>
  typed.charAt(0).toLowerCase() === target.charAt(0) && typed.slice(1) === target.slice(1);

/**
 * Compares the typed text with the accepted answers.
 * ok: correct. near "case": right word, wrong capitalisation.
 * target is the accepted answer closest to what was typed.
 */
export function checkWord(it, value) {
  const typed = joined(tidy(value));
  const answers = asList(it.ans).map(tidy);
  const hit = answers.find((a) => joined(a) === typed || autoCapital(typed, joined(a)));
  if (hit) return { ok: true, near: "", target: hit };
  const folded = answers.find((a) => joined(a).toLowerCase() === typed.toLowerCase());
  if (folded) return { ok: false, near: "case", target: folded };
  const target = answers
    .map((a) => ({ a, cost: distance(typed, a) }))
    .reduce((best, x) => (x.cost < best.cost ? x : best)).a;
  return { ok: false, near: "", target };
}

function table(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1].toLowerCase() === b[j - 1].toLowerCase();
      d[i][j] = Math.min(d[i - 1][j - 1] + (same ? 0 : 1), d[i - 1][j] + 1, d[i][j - 1] + 1);
    }
  }
  return d;
}

function distance(typed, target) {
  const a = [...typed];
  const b = [...target];
  return table(a, b)[a.length][b.length];
}

/**
 * One entry per character: "ok", "case" only the capitalisation is wrong, "bad" wrong letter,
 * "extra" one letter too many, "gap" one is missing here. The missing letter is not revealed.
 */
export function diffLetters(value, target) {
  const a = [...tidy(value)];
  const b = [...tidy(target)];
  const d = table(a, b);
  const out = [];
  let i = a.length;
  let j = b.length;
  while (i || j) {
    const same = i && j && a[i - 1].toLowerCase() === b[j - 1].toLowerCase();
    if (same && d[i][j] === d[i - 1][j - 1]) {
      out.push({
        ch: a[i - 1],
        s: a[i - 1] === b[j - 1] || (i === 1 && j === 1 && b[0] === b[0].toLowerCase()) ? "ok" : "case",
      });
      i--;
      j--;
    } else if (i && j && !same && d[i][j] === d[i - 1][j - 1] + 1) {
      out.push({ ch: a[i - 1], s: "bad" });
      i--;
      j--;
    } else if (j && d[i][j] === d[i][j - 1] + 1) {
      out.push({ ch: "", s: "gap" });
      j--;
    } else {
      out.push({ ch: a[i - 1], s: "extra" });
      i--;
    }
  }
  return out.reverse();
}

/** Help: first letter and length. Spaces, apostrophes and hyphens stay visible. */
export function helpMask(target) {
  let shown = false;
  return [...tidy(target)].map((ch) => {
    if (!/[\p{L}\p{N}]/u.test(ch)) return ch;
    if (shown) return "_";
    shown = true;
    return ch;
  });
}

/** Help for the first question after a card: the first letter of every word and the length of each. */
export function startMask(target) {
  let inWord = false;
  return [...tidy(target)].map((ch) => {
    if (!/[\p{L}\p{N}]/u.test(ch)) {
      inWord = false;
      return ch;
    }
    if (inWord) return "_";
    inWord = true;
    return ch;
  });
}

export const STAGE = { FREE: 0, RETRY: 1, HELP: 2, COPY: 3 };

/** Next help stage after a mistake. The last stage stays until the word is typed correctly. */
export const nextStage = (stage) => Math.min(STAGE.COPY, stage + 1);
