/** Maths tasks: calculation tree, column arithmetic, checking and solution texts. */
import { asList } from "./util.js";

/* Calculation tree */

const isLeaf = (t) => typeof t === "number";

function calc(op, a, b) {
  if (op === "+") return a + b;
  if (op === "−" || op === "-") return a - b;
  if (op === "·" || op === "*") return a * b;
  return a / b;
}

const treeHeight = (t) => (isLeaf(t) ? 0 : 1 + Math.max(treeHeight(t.l), treeHeight(t.r)));

const PRECEDENCE = { "+": 1, "−": 1, "·": 2, ":": 2 };

/** The term in pieces; numbers stay numbers. Brackets only where they are needed. */
function treeTokens(t, outer, right) {
  if (isLeaf(t)) return [t];
  const p = PRECEDENCE[t.op] || 1;
  const inner = treeTokens(t.l, p, false).concat([t.op], treeTokens(t.r, p, true));
  if (!(outer > p || (outer === p && right))) return inner;
  const square = inner.includes("(");
  return [square ? "[" : "(", ...inner, square ? "]" : ")"];
}

export const treeText = (t) =>
  treeTokens(t).reduce((text, k, i, all) => {
    const glue = i && !/^[([]$/.test(String(all[i - 1])) && !/^[)\]]$/.test(String(k)) ? " " : "";
    return text + glue + k;
  }, "");

/**
 * Drawing layout: all numbers in one row at the top, each result as many rows below as it needs steps.
 * nodes is also the order in which the results are filled in.
 */
export function treeLayout(tree) {
  const toks = treeTokens(tree);
  const longest = Math.max(...toks.filter(isLeaf).map((v) => String(v).length));
  const colWidth = Math.max(80, 44 + 12 * longest);
  const leaves = [];
  const nodes = [];
  const walk = (t) => {
    if (isLeaf(t)) {
      const leaf = { v: t, x: leaves.length * colWidth + colWidth / 2, row: 0 };
      leaves.push(leaf);
      return leaf;
    }
    const L = walk(t.l);
    const R = walk(t.r);
    const node = { op: t.op, v: calc(t.op, L.v, R.v), x: (L.x + R.x) / 2, row: treeHeight(t), L, R };
    nodes.push(node);
    return node;
  };
  walk(tree);
  nodes.sort((a, b) => a.row - b.row || a.x - b.x);
  return { leaves, nodes, toks, w: Math.max(1, leaves.length) * colWidth, rows: treeHeight(tree) };
}

/* Column arithmetic */

/** carry[i] is the carry written below column i (column 0 is the leftmost). */
export function columnCalc(op, a, b) {
  const res = op === "+" ? a + b : a - b;
  const n = Math.max(String(a).length, String(b).length, String(res).length);
  const digits = (v) => String(v).padStart(n, "0").split("").map(Number);
  const A = digits(a);
  const B = digits(b);
  const carry = Array(n).fill(0);
  let c = 0;
  for (let i = n - 1; i >= 0; i--) {
    c = op === "+" ? (A[i] + B[i] + c >= 10 ? 1 : 0) : A[i] < B[i] + c ? 1 : 0;
    if (i > 0) carry[i - 1] = c;
  }
  return { res, n, carry };
}

/* Tiles */

export function mathTiles(it) {
  const need = {};
  for (const answer of asList(it.ans)) {
    const count = {};
    for (const t of answer.split("|")) count[t] = (count[t] || 0) + 1;
    for (const t of Object.keys(count)) need[t] = Math.max(need[t] || 0, count[t]);
  }
  const tiles = Object.keys(need).flatMap((t) => Array(need[t]).fill(t));
  return tiles.concat(it.extra ? String(it.extra).split("|") : []);
}

const joinTiles = (tiles) =>
  tiles
    .join(" ")
    .replace(/([([]) /g, "$1")
    .replace(/ ([)\]])/g, "$1")
    .replace(/ ([²³⁴⁵⁶⁷⁸⁹])/g, "$1");

/* Checking */

const digitsOnly = (v) => String(v == null ? "" : v).replace(/\s+/g, "");
const isNumber = (v, want) => /^\d+$/.test(digitsOnly(v)) && Number(digitsOnly(v)) === want;

export function checkMath(it, given) {
  switch (it.t) {
    case "c":
      return given === it.right;
    case "m": {
      const want = new Set(asList(it.right));
      const got = new Set(given);
      return want.size === got.size && [...want].every((v) => got.has(v));
    }
    case "n":
      return isNumber(given, it.ans);
    case "b":
      return asList(it.ans).includes(given.join("|"));
    case "f":
      return asList(it.right).includes(given);
    case "r": {
      const want = treeLayout(it.tree).nodes.map((n) => n.v);
      return want.length === given.length && want.every((v, i) => isNumber(given[i], v));
    }
    case "w":
      return isNumber(given, columnCalc(it.op, it.a, it.b).res);
    default:
      return false;
  }
}

/** The model answer in the shape checkMath expects. */
export function rightAnswer(it) {
  switch (it.t) {
    case "c":
      return it.right;
    case "m":
      return asList(it.right);
    case "n":
      return String(it.ans);
    case "b":
      return asList(it.ans)[0].split("|");
    case "f":
      return asList(it.right)[0];
    case "r":
      return treeLayout(it.tree).nodes.map((n) => String(n.v));
    case "w":
      return String(columnCalc(it.op, it.a, it.b).res);
    default:
      return null;
  }
}

export function solutionText(it) {
  const right = asList(it.right);
  switch (it.t) {
    case "c":
      return it.opts[it.right];
    case "m":
      return right.map((i) => it.opts[i]).join(", ");
    case "n":
      return it.ans + (it.unit ? ` ${it.unit}` : "");
    case "b":
      return joinTiles(asList(it.ans)[0].split("|"));
    case "f":
      return it.toks[right[0]];
    case "r":
      return `${treeText(it.tree)} = ${treeLayout(it.tree).nodes.at(-1).v}`;
    case "w":
      return `${it.a} ${it.op} ${it.b} = ${columnCalc(it.op, it.a, it.b).res}`;
    default:
      return "";
  }
}
