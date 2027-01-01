/** Turns task texts into markup: exponents, gaps, rules and worked steps. */
import { esc } from "./dom.js";

const SUPER = "⁰¹²³⁴⁵⁶⁷⁸⁹";

/** Maths text: exponents become <sup> so that all digits look alike. */
export const maths = (s) =>
  esc(s).replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (m) => `<sup>${[...m].map((c) => SUPER.indexOf(c)).join("")}</sup>`);

/** A lone multiplication dot is drawn larger, otherwise it is easy to miss. */
export const token = (t) => (t === "·" ? '<span class="dot">·</span>' : maths(t));

const equation = (line) => {
  const m = /^\s*=\s*(.*)$/.exec(line);
  return `<span class="eq">${m ? "=" : ""}</span><span>${maths(m ? m[1] : line)}</span>`;
};
export const equationRow = equation;
export const steps = (lines) => `<div class="steps">${lines.map(equation).join("")}</div>`;

/** A gap is a field one can see, also where a sentence just breaks off. */
export const withGap = (q) => esc(q).replace(/___|…$/, '<span class="gap"></span>');

/** Splits a text into its sentences; quotes stay with their sentence. */
export const sentences = (text) =>
  String(text ?? "")
    .replace(/([^\s.]{2}[.!?][“"]?)\s+(?=[„"A-ZÄÖÜ])/g, "$1\u0000")
    .split("\u0000")
    .filter(Boolean);
export const filled = (q, word) => esc(q).replace("___", `<mark>${esc(word)}</mark>`);

/** Rules use " · " between statements and " → " between steps. */
export const rule = (text) =>
  text
    .split(" · ")
    .map((part) => {
      const bits = part.split(" → ");
      return `<div class="rule-line${bits.length > 1 ? " leads" : ""}">${bits.map((x, i) => (i && i === bits.length - 1 ? `<b>${esc(x)}</b>` : `<span>${esc(x)}</span>`)).join("<i>→</i>")}</div>`;
    })
    .join("");
