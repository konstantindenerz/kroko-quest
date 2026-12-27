/** Pictures and texts above a task. */
import { esc } from "../dom.js";
import { icon } from "../icons.js";
import { picture } from "../pictures.js";
import { maths, steps } from "../markup.js";
import { T } from "../text.de.js";
import { asList } from "../../core/util.js";
import { columnCalc, treeLayout, treeText } from "../../core/maths.js";

/* Clock */

/** t: minutes since twelve. */
export function clock(t) {
  const m = t % 60;
  const hour = (t / 60) % 12;
  let digits = "";
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    digits += `<text x="${100 + Math.sin(a) * 74}" y="${106 - Math.cos(a) * 74}" class="clock-digit">${i || 12}</text>`;
  }
  return `<svg class="clock" viewBox="0 0 200 200" aria-hidden="true">
    <circle cx="100" cy="100" r="95" class="clock-face"/>
    <path d="M100 100V10A90 90 0 0 1 100 190z" class="clock-past"/><path d="M100 100V190A90 90 0 0 1 100 10z" class="clock-to"/>${digits}
    <text x="136" y="140" class="clock-word past">past</text><text x="64" y="140" class="clock-word to">to</text>
    <line class="hand hour" x1="100" y1="100" x2="100" y2="54" transform="rotate(${hour * 30} 100 100)"/>
    <line class="hand minute" x1="100" y1="100" x2="100" y2="26" transform="rotate(${m * 6} 100 100)"/>
    <circle cx="100" cy="100" r="7" class="clock-hub"/></svg>`;
}

/* Calculation tree */

const ROW = 84;
const BOX = 38;
const top = (row) => row * ROW + 4;
const fontSize = (s) => (s.length > 6 ? 12 : s.length > 4 ? 15 : 20);

/**
 * All numbers in one row; lines lead down to the operator, the result stands below it.
 * show: print every result. vals, cur, marks: input state per box. term: print the term instead of number boxes.
 */
export function tree(L, { show = false, vals = null, cur = -1, marks = [], term = false } = {}) {
  let lines = "";
  let body = "";
  L.nodes.forEach((n, i) => {
    const cy = top(n.row) - (ROW - BOX) / 2;
    for (const c of [n.L, n.R])
      lines += `<path d="M${c.x} ${top(c.row) + BOX - (term && !c.op ? 7 : 0)}V${cy}H${n.x}"/>`;
    lines += `<path d="M${n.x} ${cy}V${top(n.row)}"/>`;
    const value = show ? String(n.v) : String(vals?.[i] ?? "");
    const cls = show ? "show" : i === cur ? "cur" : marks[i] || (value ? "set" : "");
    body +=
      `<circle cx="${n.x}" cy="${cy}" r="15" class="tree-op"/>` +
      (n.op === "·"
        ? `<circle cx="${n.x}" cy="${cy}" r="3.6" fill="#fff"/>`
        : `<text x="${n.x}" y="${cy + 7}" class="tree-sign">${esc(n.op)}</text>`) +
      `<rect x="${n.x - 36}" y="${top(n.row)}" width="72" height="${BOX}" rx="10" class="tree-box ${cls}"/>` +
      `<text x="${n.x}" y="${top(n.row) + 26}" font-size="${fontSize(value)}" class="tree-value ${cls}">${esc(value)}</text>`;
  });
  for (const leaf of L.leaves) {
    const s = String(leaf.v);
    if (!term)
      body += `<rect x="${leaf.x - 32}" y="${top(0) + 1}" width="64" height="${BOX - 2}" rx="10" class="tree-leaf"/>`;
    body += `<text x="${leaf.x}" y="${top(0) + 26}" font-size="${term ? 20 : fontSize(s)}" class="tree-number">${s}</text>`;
  }
  if (term) body += termSigns(L);
  const height = top(L.rows) + BOX + 6;
  const label = term ? T.treeOf(L.toks.join(" ")) : T.tree;
  return `<svg class="tree" viewBox="0 0 ${L.w} ${height}" style="--w:${Math.round(L.w * 1.15)}px" role="img" aria-label="${esc(label)}"><g class="tree-lines">${lines}</g>${body}</svg>`;
}

/** Operators and brackets between the numbers of the top row. */
function termSigns(L) {
  const half = (leaf) => String(leaf.v).length * 6.3 + 3;
  const glue = [""];
  for (const t of L.toks) {
    if (typeof t === "number") glue.push("");
    else glue[glue.length - 1] += t;
  }
  const sign = (x, s, anchor) =>
    `<text x="${x}" y="${top(0) + (s === "·" ? 31 : 26)}" font-size="${s === "·" ? 32 : 20}" class="tree-term" style="text-anchor:${anchor}">${esc(s)}</text>`;
  return glue
    .map((g, i) => {
      if (!g) return "";
      const a = L.leaves[i - 1];
      const b = L.leaves[i];
      const [, close, op, open] = /^([)\]]*)([^()[\]]?)([([]*)$/.exec(g) || ["", "", g, ""];
      return (
        (close && a ? sign(a.x + half(a), close, "start") : "") +
        (open && b ? sign(b.x - half(b), open, "end") : "") +
        (op && a && b
          ? sign((a.x + half(a) + close.length * 7 + b.x - half(b) - open.length * 7) / 2, op, "middle")
          : "")
      );
    })
    .join("");
}

/* Column arithmetic */

/** given: result as a character wrote it. input: { res, car, cur } while the player fills it in. */
export function column(op, a, b, { given = "", input = null } = {}) {
  const c = columnCalc(op, a, b);
  const n = Math.max(c.n, given.length);
  const digits = (v) => String(v).padStart(n, " ").split("");
  const carry = Array(n - c.n)
    .fill(0)
    .concat(c.carry);
  const row = (cls, sign, list) =>
    `<span class="cell sign">${esc(sign)}</span>${list.map((d) => `<span class="cell ${cls}">${d.trim()}</span>`).join("")}`;
  let out = row("", "", digits(a)) + row("", op, digits(b));
  if (input) {
    out += `<span class="cell sign carry-row"></span>${input.car
      .map((v, i) =>
        i < n - 1
          ? `<button type="button" class="cell carry${v ? " on" : ""}" data-i="${i}" aria-pressed="${!!v}" aria-label="${esc(T.carry(i + 1))}">${v ? "1" : ""}</button>`
          : '<span class="cell carry-row"></span>',
      )
      .join("")}`;
  } else if (!given) {
    out += `<span class="cell sign carry-row"></span>${carry.map((v) => `<span class="cell carry-row${v ? " on" : ""}">${v ? "1" : ""}</span>`).join("")}`;
  }
  out += '<span class="column-line"></span>';
  if (input) {
    out += `<span class="cell sign"></span>${input.res.map((v, i) => `<button type="button" class="cell digit${i === input.cur ? " cur" : ""}" data-i="${i}" aria-label="${esc(T.resultDigit(i + 1))}">${v}</button>`).join("")}`;
  } else out += row("result", "", digits(given || c.res));
  return `<div class="column${input ? " input" : ""}" style="--n:${n + 1}">${out}</div>`;
}

/* Scenes */

const note = (who, body) =>
  `<div class="scene-box note"><span class="by">${who ? T.calculates(esc(who)) : T.calculation}</span>${body}</div>`;

/** The term above a finished tree would give the answer away when the task asks for it. */
function asksForTerm(it, t) {
  const plain = (s) => String(s).replace(/[\s()[\]]/g, "");
  const want = plain(treeText(t));
  return it.t === "b" || asList(it.opts).some((o) => plain(o) === want);
}

export function scene(sc, it) {
  if (!sc) return "";
  switch (sc.k) {
    case "sign":
      return `<div class="scene-box"><div class="sign${sc.no ? " no" : ""}">${picture(sc.e)}</div></div>`;
    case "card":
      return `<div class="scene-box"><div class="object">${picture(sc.e)}</div></div>`;
    case "box":
      return `<div class="scene-box"><div class="crate">${sc.n ? picture(sc.e).repeat(sc.n) : `<span class="none">${picture(sc.e)}</span>`}</div></div>`;
    case "log":
      return `<div class="scene-box"><div class="word-plate" lang="en">${esc(sc.w)}</div></div>`;
    case "echo":
      return `<div class="scene-box"><span class="echo ${sc.y ? "yes" : "no"}">${icon(sc.y ? "check" : "close")}${sc.y ? T.echoYes : T.echoNo}</span></div>`;
    case "hear":
      return `<div class="scene-box"><button type="button" class="btn listen" id="hear">${icon("sound")}<span>${T.hearAgain}</span></button></div>`;
    case "clock":
      return `<div class="scene-box">${clock(sc.h * 60 + sc.m)}</div>`;
    case "read":
      return it.ma
        ? `<div class="scene-box paper" tabindex="0"><div class="paper-head"><b>${esc(sc.paper)}</b><span>${esc(sc.date)}</span></div><h3>${maths(sc.head)}</h3>${String(
            sc.text || "",
          )
            .split(/\n\s*\n/)
            .map((p) => `<p>${maths(p)}</p>`)
            .join("")}</div>`
        : `<div class="scene-box paper" lang="en" tabindex="0"><h3>${esc(sc.title)}</h3><p class="lines">${esc(sc.text)}</p></div>`;
    case "calc":
      return note(sc.who, steps(sc.lines || []));
    case "col":
      return note(sc.who, sc.text ? steps([sc.text]) : column(sc.op, sc.a, sc.b, { given: String(sc.res) }));
    case "tree":
      return `<div class="scene-box tree-scroll">${tree(treeLayout(sc.tree), { show: !sc.hide, term: !sc.hide && !asksForTerm(it, sc.tree) })}</div>`;
    case "law":
      return `<div class="scene-box law"><span class="by">${esc(sc.title)}</span><b>${maths(sc.formula)}</b></div>`;
    default:
      return "";
  }
}
