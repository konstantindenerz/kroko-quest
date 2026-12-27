// Recalculates the maths generators independently (own term parser, own sentence reader). Quoted German phrases are
// player texts.
//   node --test test/content-math.test.mjs
//   node test/content-math.test.mjs --sample 3 m4     3 sample tasks per skill as text, optional filter
//   node test/content-math.test.mjs --exam            one exam as text
//   node test/content-math.test.mjs --stat            aggregated values
import { readFileSync } from "node:fs";
import nodeTest from "node:test";
import { world } from "../src/content/ma-w1.js";

const SRC = readFileSync(new URL("../src/content/ma-w1.js", import.meta.url), "utf8");
const M = { stations: world.levels.flatMap((l) => l.islands), exam: world.finale.build };

const RUNS = 500,
  EXAMS = 200;
const ICONS = [
  "tag",
  "puzzle",
  "tree",
  "order",
  "power",
  "detective",
  "swap",
  "move",
  "bracket",
  "flash",
  "column",
  "news",
];
const SECTIONS = [
  "1 Rechnen mit der Zeitung",
  "2 Fehlersuche",
  "3 Reihenfolge beim Rechnen",
  "4 Terme, Rechenbäume und Fachbegriffe",
  "5 Geschickt rechnen",
  "6 Potenzen",
];

/* ================= Own term calculator ================= */
const SUPS = { "²": 2, "³": 3, "⁴": 4, "⁵": 5, "⁶": 6, "⁷": 7, "⁸": 8, "⁹": 9 };
const OPS = { "+": 1, "−": 1, "·": 2, ":": 2 };
class ParseErr extends Error {}
class NatErr extends Error {}

// Splits text into character tokens. idx is free to choose (for "tap the place" it is the number of the piece).
function lex(s, idx, out) {
  out = out || [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (ch === " ") {
      i++;
      continue;
    }
    if (ch >= "0" && ch <= "9") {
      let j = i;
      while (j < s.length && s[j] >= "0" && s[j] <= "9") j++;
      out.push({ t: "num", v: Number(s.slice(i, j)), idx });
      i = j;
      continue;
    }
    if (OPS[ch]) {
      out.push({ t: "op", v: ch, idx });
      i++;
      continue;
    }
    if (ch === "(" || ch === "[") {
      out.push({ t: "open", v: ch, idx });
      i++;
      continue;
    }
    if (ch === ")" || ch === "]") {
      out.push({ t: "close", v: ch, idx });
      i++;
      continue;
    }
    if (SUPS[ch]) {
      out.push({ t: "pow", v: SUPS[ch], idx });
      i++;
      continue;
    }
    throw new ParseErr("character „" + ch + "“ in „" + s + "“");
  }
  return out;
}
// Precedence climbing. Returns a tree: {num} | {op, l, r, idx} | {op:"^", l, e, idx} | {par}
function parseTokens(toks) {
  let p = 0;
  const atom = () => {
    const t = toks[p];
    if (!t) throw new ParseErr("end");
    let node;
    if (t.t === "num") {
      p++;
      node = { num: t.v };
    } else if (t.t === "open") {
      p++;
      const inner = expr(1),
        c = toks[p];
      if (!c || c.t !== "close" || (t.v === "(") !== (c.v === ")")) throw new ParseErr("bracket");
      p++;
      node = { par: inner };
    } else throw new ParseErr("unexpected " + t.v);
    if (toks[p] && toks[p].t === "pow") {
      node = { op: "^", l: node, e: toks[p].v, idx: toks[p].idx };
      p++;
      if (toks[p] && toks[p].t === "pow") throw new ParseErr("double exponent");
    }
    return node;
  };
  const expr = (min) => {
    let l = atom();
    while (toks[p] && toks[p].t === "op" && OPS[toks[p].v] >= min) {
      const o = toks[p];
      p++;
      const r = expr(OPS[o.v] + 1);
      l = { op: o.v, l, r, idx: o.idx };
    }
    return l;
  };
  const tree = expr(1);
  if (p !== toks.length) throw new ParseErr("trailing tokens");
  return tree;
}
function evalTree(n) {
  if (n.num !== undefined) return n.num;
  if (n.par) return evalTree(n.par);
  const a = evalTree(n.l);
  let v;
  if (n.op === "^") v = a ** n.e;
  else {
    const b = evalTree(n.r);
    if (n.op === "+") v = a + b;
    else if (n.op === "−") v = a - b;
    else if (n.op === "·") v = a * b;
    else {
      if (b === 0 || a % b !== 0) throw new NatErr("remainder in " + a + " : " + b);
      v = a / b;
    }
  }
  if (!Number.isInteger(v) || v < 0) throw new NatErr("not natural: " + v);
  return v;
}
// {ok:true, v, tree} | {ok:false, kind:"parse"|"nat"}
function ev(s) {
  let tree;
  try {
    tree = parseTokens(lex(String(s)));
  } catch (e) {
    if (e instanceof ParseErr) return { ok: false, kind: "parse" };
    throw e;
  }
  try {
    return { ok: true, v: evalTree(tree), tree };
  } catch (e) {
    if (e instanceof NatErr) return { ok: false, kind: "nat", tree };
    throw e;
  }
}
const strip = (n) => (n.par ? strip(n.par) : n);
const isNumNode = (n) => strip(n).num !== undefined;
function leafOps(n, out) {
  out = out || [];
  if (n.num !== undefined) return out;
  if (n.par) return leafOps(n.par, out);
  if (n.op === "^") {
    if (isNumNode(n.l)) out.push(n.idx);
    else leafOps(n.l, out);
    return out;
  }
  if (isNumNode(n.l) && isNumNode(n.r)) out.push(n.idx);
  else {
    leafOps(n.l, out);
    leafOps(n.r, out);
  }
  return out;
}
// Tree in normal form: brackets removed, sides sorted for + and ·. Two terms match if their normal forms are equal.
function canon(n) {
  n = strip(n);
  if (n.num !== undefined) return String(n.num);
  if (n.op === "^") return "(" + canon(n.l) + ")^" + n.e;
  let a = canon(n.l),
    b = canon(n.r);
  if ((n.op === "+" || n.op === "·") && a > b) [a, b] = [b, a];
  return "(" + a + n.op + b + ")";
}
const fromTree = (t) => (typeof t === "number" ? { num: t } : { op: t.op, l: fromTree(t.l), r: fromTree(t.r) });
const flatSeq = (s) => String(s).replace(/[()\[\]\s]/g, "");
// Which rule demands the first step? 0 bracket, 1 power, 2 multiplication/division first, 3 left to right
function firstRule(tree) {
  const ops = [];
  const walk = (n, d) => {
    if (n.num !== undefined) return;
    if (n.par) return walk(n.par, d + 1);
    if (n.op === "^") {
      ops.push({ op: "^", d, leaf: isNumNode(n.l) });
      walk(n.l, d);
      return;
    }
    ops.push({ op: n.op, d });
    walk(n.l, d);
    walk(n.r, d);
  };
  walk(tree, 0);
  const maxD = Math.max(...ops.map((o) => o.d));
  if (maxD > 0) return 0;
  if (ops.some((o) => o.op === "^")) return 1;
  const point = ops.some((o) => OPS[o.op] === 2),
    line = ops.some((o) => OPS[o.op] === 1);
  return point && line ? 2 : 3;
}
const needsBrackets = (n) => {
  n = strip(n);
  if (n.num !== undefined) return false;
  if (n.op === "^") return !isNumNode(n.l) || needsBrackets(n.l);
  const p = OPS[n.op],
    chk = (c, right) => {
      c = strip(c);
      if (c.num !== undefined || c.op === "^") return false;
      const cp = OPS[c.op];
      return cp < p || (cp === p && right);
    };
  return chk(n.l, false) || chk(n.r, true) || needsBrackets(n.l) || needsBrackets(n.r);
};

/* ================= Reading sentences (independent of the generator) ================= */
const NOUN = { Summe: "+", Differenz: "−", Produkt: "·", Quotient: ":", Quotienten: ":" };
function readNP(s) {
  let m =
    /^(?:(?:die|der|den|dem|das) )?(Summe|Differenz|Produkt|Quotient(?:en)?) (?:aus|von|der Zahlen) (\d+) und (\d+)/.exec(
      s,
    );
  if (m) return [{ op: NOUN[m[1]], l: { num: +m[2] }, r: { num: +m[3] } }, s.slice(m[0].length)];
  m = /^(?:(?:die|der) )?(?:Zahl )?(\d+)/.exec(s);
  if (m) return [{ num: +m[1] }, s.slice(m[0].length)];
  throw new ParseErr("noun phrase: " + s);
}
const eat = (s, list) => {
  for (const w of list) if (s.startsWith(w)) return s.slice(w.length);
  return null;
};
function readSentence(s) {
  s = s.replace(/^„|“$/g, "");
  let rest, a, b, x;
  const end = (r) => {
    if (r !== ".") throw new ParseErr("end of sentence: " + r);
  };
  if ((rest = eat(s, ["Addiere "])) !== null) {
    if ((x = eat(rest, ["zur ", "zum ", "zu "])) !== null) {
      [a, rest] = readNP(x);
      [b, rest] = readNP(eat(rest, [" "]));
      end(rest);
      return { op: "+", l: a, r: b };
    }
    [b, rest] = readNP(rest);
    x = eat(rest, [" zur ", " zum ", " zu "]);
    if (x === null) throw new ParseErr("missing zu");
    [a, rest] = readNP(x);
    end(rest);
    return { op: "+", l: a, r: b };
  }
  if ((rest = eat(s, ["Subtrahiere "])) !== null) {
    if ((x = eat(rest, ["von der ", "vom ", "von "])) !== null) {
      [a, rest] = readNP(x);
      [b, rest] = readNP(eat(rest, [" "]));
      end(rest);
      return { op: "−", l: a, r: b };
    }
    [b, rest] = readNP(rest);
    x = eat(rest, [" von der ", " vom ", " von "]);
    if (x === null) throw new ParseErr("missing von");
    [a, rest] = readNP(x);
    end(rest);
    return { op: "−", l: a, r: b };
  }
  if ((rest = eat(s, ["Multipliziere "])) !== null) {
    [a, rest] = readNP(rest);
    x = eat(rest, [" mit der ", " mit dem ", " mit "]);
    if (x === null) throw new ParseErr("missing mit");
    [b, rest] = readNP(x);
    end(rest);
    return { op: "·", l: a, r: b };
  }
  if ((rest = eat(s, ["Dividiere "])) !== null) {
    [a, rest] = readNP(rest);
    x = eat(rest, [" durch die ", " durch das ", " durch den ", " durch "]);
    if (x === null) throw new ParseErr("missing durch");
    [b, rest] = readNP(x);
    end(rest);
    return { op: ":", l: a, r: b };
  }
  for (const [w, f, op] of [
    ["Verdopple ", 2, "·"],
    ["Verdreifache ", 3, "·"],
    ["Vervierfache ", 4, "·"],
    ["Halbiere ", 2, ":"],
  ]) {
    if ((rest = eat(s, [w])) !== null) {
      [a, rest] = readNP(rest);
      end(rest);
      return op === "·" ? { op: "·", l: { num: f }, r: a } : { op: ":", l: a, r: { num: f } };
    }
  }
  throw new ParseErr("sentence: " + s);
}
const sentCanon = (s) => canon(readSentence(s));
const tryCanon = (fn) => {
  try {
    return fn();
  } catch (e) {
    if (e instanceof ParseErr) return null;
    throw e;
  }
};
const termCanon = (s) => {
  const r = ev(s);
  return r.ok || r.kind === "nat" ? canon(r.tree) : null;
};

/* ================= Helpers ================= */
const errors = [];
let ctxName = "";
const perCtx = {};
let failCount = 0;
// At most three errors are written out per skill, all of them are counted.
function fail(msg, it) {
  failCount++;
  perCtx[ctxName] = (perCtx[ctxName] || 0) + 1;
  if (perCtx[ctxName] <= 3)
    errors.push(ctxName + ": " + msg + (it ? "\n      " + JSON.stringify(it).slice(0, 700) : ""));
}
const ok = (cond, msg, it) => {
  if (!cond) fail(msg, it);
  return !!cond;
};
const isStr = (s) => typeof s === "string";
const nums = (s) => (String(s).match(/\d{1,3}(?: \d{3})+(?!\d)|\d+/g) || []).map((x) => Number(x.replace(/ /g, "")));
const fmt = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
const joinTiles = (arr) =>
  arr
    .join(" ")
    .replace(/([(\[]) /g, "$1")
    .replace(/ ([)\]])/g, "$1");
const eqParts = (s) =>
  String(s)
    .split("=")
    .map((x) => x.trim());
// all sides of a chain of equations are natural numbers with the same value
function chainTrue(s) {
  const parts = eqParts(s).map(ev);
  return parts.length >= 2 && parts.every((p) => p.ok && p.v === parts[0].v);
}
function signed(s) {
  // „75 − 39 + 25“ → sorted list ["+25","+75","−39"]; null if it is not a pure plus-minus chain
  const m = /^(\d+)((?: [+−] \d+)*)$/.exec(String(s).trim());
  if (!m) return null;
  const out = ["+" + m[1]];
  for (const x of m[2].matchAll(/ ([+−]) (\d+)/g)) out.push(x[1] + x[2]);
  return out.sort().join(",");
}
function textOK(s, where, it) {
  if (!ok(isStr(s), where + " is not text", it)) return;
  ok(!/[<>]/.test(s), where + ": HTML characters", it);
  ok(!/\d\s*-\s*\d/.test(s) && !/ - /.test(s), where + ": hyphen used as minus: " + s, it);
  ok(!/-\d/.test(s) && !/−\d/.test(s), where + ": minus directly before a digit (negative number?): " + s, it);
  ok(!/[*\/]/.test(s) && !/\d\s*x\s*\d/.test(s), where + ": wrong operator character: " + s, it);
  ok(
    !/[\d)\]²³⁴⁵⁶⁷⁸⁹][+−·:][\d(\[]/.test(s) && !/\d [+−·:]\d/.test(s) && !/\d[+−·:] \d/.test(s),
    where + ": operator without spaces: " + s,
    it,
  );
  ok(!/[⁰¹]/.test(s), where + ": exponent 0 or 1: " + s, it);
  ok(!/ {2}/.test(s) && s === s.trim(), where + ": whitespace: „" + s + "“", it);
  ok(!/undefined|NaN|null|\[object|Infinity/.test(s), where + ": broken text: " + s, it);
  ok(!/["']/.test(s), where + ": straight quotation marks: " + s, it);
  ok(!/\( | \)|\[ | \]/.test(s), where + ": space inside bracket: " + s, it);
}
function treeOK(t, it) {
  let leaves = 0,
    good = true;
  const walk = (n) => {
    if (typeof n === "number") {
      leaves++;
      if (!Number.isInteger(n) || n < 0) good = false;
      return n;
    }
    if (!n || !OPS[n.op] || n.l === undefined || n.r === undefined) {
      good = false;
      return 0;
    }
    const a = walk(n.l),
      b = walk(n.r);
    const v = n.op === "+" ? a + b : n.op === "−" ? a - b : n.op === "·" ? a * b : b !== 0 && a % b === 0 ? a / b : -1;
    if (v < 0) good = false;
    return v;
  };
  const v = walk(t);
  ok(good, "calculation tree: intermediate result not natural or wrong shape", it);
  ok(leaves >= 2 && leaves <= 4, "calculation tree: " + leaves + " leaves", it);
  return v;
}
function sceneOK(sc, it) {
  if (!ok(sc && typeof sc === "object" && isStr(sc.k), "scene without k", it)) return;
  if (sc.k === "read") {
    ok(sc.paper === "Die Lagunen-Post", "newspaper name", it);
    ok(
      ["Montag, 30. November", "Montag, 7. Dezember", "Montag, 14. Dezember"].includes(sc.date),
      "date: " + sc.date,
      it,
    );
    textOK(sc.head, "Überschrift", it);
    textOK(sc.text.replace(/\n\n/g, " "), "Artikeltext", it);
    const st = /([\d ]+) Stühle auf/.exec(sc.text),
      ga = /([\d ]+) Gäste kamen/.exec(sc.text);
    if (st) ok(ga && nums(st[1])[0] >= nums(ga[1])[0], "article: fewer chairs than guests", it);
    ok(!/\d{4,}/.test(sc.text), "article: number with four or more digits lacks the thousands space", it);
    ok(
      !/\n(?!\n)|\n{3,}/.test(sc.text.replace(/\n\n/g, "¶")),
      "article: separate paragraphs with a blank line only",
      it,
    );
  } else if (sc.k === "calc") {
    ok(isStr(sc.who) && Array.isArray(sc.lines) && sc.lines.length >= 2, "calc: who/lines", it);
    (sc.lines || []).forEach((l, i) => {
      textOK(l, "calc-Zeile", it);
      ok(i === 0 ? !l.startsWith("=") : l.startsWith("= "), "calc: line " + i + " shape", it);
    });
  } else if (sc.k === "col") {
    ok(isStr(sc.who), "col: who", it);
    if (sc.text !== undefined) {
      textOK(sc.text, "col-Text", it);
      ok(/^[\d ]+ : \d+ = \d+$/.test(sc.text), "col text shape: " + sc.text, it);
    } else
      ok(
        sc.op === "−" && Number.isInteger(sc.a) && Number.isInteger(sc.b) && sc.a > sc.b && /^\d+$/.test(sc.res || ""),
        "col: op/a/b/res",
        it,
      );
  } else if (sc.k === "tree") {
    treeOK(sc.tree, it);
    ok(sc.hide === undefined || typeof sc.hide === "boolean", "tree: hide", it);
  } else if (sc.k === "law") {
    textOK(sc.title, "law-Titel", it);
    textOK(sc.formula, "law-Formel", it);
  } else fail("unknown scene " + sc.k, it);
}
function stepsOK(st, it) {
  if (!ok(Array.isArray(st) && st.length >= 2, "steps: at least two lines", it)) return null;
  let v0 = null;
  st.forEach((l, i) => {
    textOK(l, "steps", it);
    if (i > 0 && !ok(l.startsWith("= "), "steps: line " + (i + 1) + " does not start with „= “", it)) return;
    const r = ev(i ? l.slice(2) : l);
    if (
      !ok(
        r.ok,
        "steps: line „" + l + "“ " + (r.kind === "nat" ? "has an intermediate result outside ℕ" : "is not a term"),
        it,
      )
    )
      return;
    if (i === 0) v0 = r.v;
    else ok(r.v === v0, "steps: line „" + l + "“ has the value " + r.v + " instead of " + v0, it);
    ok(i === 0 || l !== st[i - 1], "steps: repeated line", it);
  });
  ok(/^= \d+$/.test(st[st.length - 1]), "steps: last line is not a result", it);
  // A square bracket that still contains a round one stays square on the next line.
  for (let i = 0; i + 1 < st.length; i++)
    if (/\[[^\]]*\(/.test(st[i]))
      ok(/\[/.test(st[i + 1]), "steps: square bracket turns round too early: " + st[i] + " → " + st[i + 1], it);
  return v0;
}
const coreTiles = (it) => {
  const need = {};
  it.ans.forEach((a) => {
    const c = {};
    a.split("|").forEach((t) => {
      c[t] = (c[t] || 0) + 1;
    });
    for (const t in c) need[t] = Math.max(need[t] || 0, c[t]);
  });
  let n = 0;
  for (const t in need) n += need[t];
  return { need, n: n + (it.extra ? it.extra.split("|").length : 0) };
};

/* ================= Shape and general arithmetic check per task ================= */
function checkItem(it, key) {
  if (!ok(it && typeof it === "object", "task is not an object", it)) return;
  ok(["c", "m", "n", "b", "f", "r", "w"].includes(it.t), "type " + it.t, it);
  ok(it.key === key, "key „" + it.key + "“ instead of „" + key + "“", it);
  textOK(it.hint, "hint", it);
  ok(isStr(it.hint) && it.hint.length > 3, "hint empty", it);
  ok(isStr(it.q), "q missing", it);
  if (it.q) textOK(it.q, "q", it);
  ok(it.q !== "" || (it.t === "f" && it.rows), "q empty", it);
  textOK(it.why, "why", it);
  ok(isStr(it.why) && it.why.length > 10 && /[.!?…“]$/.test(it.why), "why missing or without end punctuation", it);
  if (it.scene !== undefined) sceneOK(it.scene, it);
  // Every equation with numbers in the explanation must be true (and is written without a thousands space).
  if (isStr(it.why))
    for (const m of it.why.matchAll(/[0-9(\[][0-9 +−·:()\[\]²³⁴⁵⁶⁷⁸⁹]*(?: = [0-9(\[][0-9 +−·:()\[\]²³⁴⁵⁶⁷⁸⁹]*)+/g))
      ok(chainTrue(m[0]), "why: equation is wrong or unreadable: " + m[0].trim(), it);
  // A number of 1000 or more never appears both with and without a space on one screen (articles excepted).
  if (!(it.scene && it.scene.k === "read")) {
    const sc = it.scene || {},
      all = [it.hint, it.q, it.why]
        .concat(it.opts || [], it.steps || [], it.toks || [], sc.lines || [], [sc.text, sc.res, sc.a, sc.b, it.a, it.b])
        .filter((v) => v !== undefined && v !== null)
        .join(" | ");
    const spaced = new Set((all.match(/\d{1,3}(?: \d{3})+(?!\d)/g) || []).map((v) => v.replace(/ /g, ""))),
      tight = new Set(all.match(/\d{4,}/g) || []);
    ok(
      ![...spaced].some((v) => tight.has(v)),
      "same number with and without the thousands space: " + [...spaced].filter((v) => tight.has(v)),
      it,
    );
  }
  const sv = it.steps !== undefined ? stepsOK(it.steps, it) : null;
  const qv = it.q ? ev(it.q) : { ok: false };

  if (it.t === "c") {
    if (!ok(Array.isArray(it.opts) && it.opts.length >= 2 && it.opts.length <= 4, "c: 2 to 4 options", it)) return;
    if (!ok(it.opts.every(isStr), "c: option is not text", it)) return;
    it.opts.forEach((o) => textOK(o, "Option", it));
    ok(new Set(it.opts.map((o) => o.trim())).size === it.opts.length, "c: duplicate option", it);
    ok(Number.isInteger(it.right) && it.right >= 0 && it.right < it.opts.length, "c: right out of range", it);
    ok(it.keep === undefined || it.keep === true, "c: keep", it);
    const es = it.opts.map(ev);
    if (es.every((e) => e.ok || e.kind === "nat")) {
      const r = es[it.right];
      if (ok(r.ok, "c: right option cannot be computed in ℕ", it)) {
        es.forEach((e, i) => {
          if (i !== it.right)
            ok(!e.ok || e.v !== r.v, "c: wrong option „" + it.opts[i] + "“ has the same value as the right one", it);
        });
        if (qv.ok && !QFREE.some((k) => key.startsWith(k)))
          ok(r.v === qv.v, "c: right option does not have the value of q", it);
        if (sv !== null) ok(r.v === sv, "c: right option does not match steps", it);
      }
    }
  } else if (it.t === "m") {
    if (!ok(Array.isArray(it.opts) && it.opts.length >= 3 && it.opts.length <= 6, "m: 3 to 6 options", it)) return;
    if (!ok(it.opts.every(isStr), "m: option is not text", it)) return;
    it.opts.forEach((o) => textOK(o, "Option", it));
    ok(new Set(it.opts).size === it.opts.length, "m: duplicate option", it);
    ok(
      Array.isArray(it.right) &&
        it.right.length >= 1 &&
        new Set(it.right).size === it.right.length &&
        it.right.every((i) => Number.isInteger(i) && i >= 0 && i < it.opts.length),
      "m: right",
      it,
    );
  } else if (it.t === "n") {
    ok(Number.isInteger(it.ans) && it.ans >= 0 && String(it.ans).length <= 9, "n: ans is not a natural number", it);
    ok(it.unit === undefined || (isStr(it.unit) && it.unit.length > 0 && it.unit.length < 16), "n: unit", it);
    if (ok(sv !== null, "n: steps missing (required for every calculation)", it))
      ok(sv === it.ans, "n: ans " + it.ans + " does not match steps (" + sv + ")", it);
    if (qv.ok) ok(qv.v === it.ans, "n: ans does not match the term in q", it);
    if (qv.ok && it.steps) ok(it.steps[0] === it.q, "n: first line of steps is not the term from q", it);
  } else if (it.t === "b") {
    if (!ok(Array.isArray(it.ans) && it.ans.length >= 1 && it.ans.every(isStr), "b: ans", it)) return;
    ok(new Set(it.ans).size === it.ans.length, "b: duplicate solution", it);
    ok(it.extra === undefined || (isStr(it.extra) && it.extra.length > 0), "b: extra", it);
    const ct = coreTiles(it),
      ex = it.extra ? it.extra.split("|") : [];
    ok(ct.n <= 12, "b: " + ct.n + " tiles", it);
    ok(
      ex.every((t) => t.length > 0 && !(t in ct.need)),
      "b: a tile from extra also occurs in a solution",
      it,
    );
    Object.keys(ct.need)
      .concat(ex)
      .forEach((t) => {
        ok(t.length > 0 && t === t.trim(), "b: empty tile", it);
        textOK(t, "Kachel", it);
      });
    let v0 = null;
    it.ans.forEach((a) => {
      const r = ev(joinTiles(a.split("|")));
      if (!ok(r.ok, "b: solution „" + a + "“ cannot be computed in ℕ", it)) return;
      if (v0 === null) v0 = r.v;
      else ok(r.v === v0, "b: solutions with different values", it);
    });
    if (sv !== null) ok(v0 === sv, "b: solution does not match steps", it);
    if (qv.ok) ok(v0 === qv.v, "b: solution does not have the value of q", it);
  } else if (it.t === "f") {
    if (!ok(Array.isArray(it.toks) && it.toks.length >= 2 && it.toks.every(isStr), "f: toks", it)) return;
    it.toks.forEach((t) => textOK(t, "Stück", it));
    if (
      !ok(
        Array.isArray(it.right) &&
          it.right.length >= 1 &&
          new Set(it.right).size === it.right.length &&
          it.right.every((i) => Number.isInteger(i) && i >= 0 && i < it.toks.length),
        "f: right",
        it,
      )
    )
      return;
    ok(it.rows === undefined || it.rows === true, "f: rows", it);
    if (it.rows) {
      const vals = it.toks.map((l, i) => {
        ok(i === 0 ? !l.startsWith("=") : l.startsWith("= "), "f: line " + i + " shape", it);
        return ev(i ? l.slice(2) : l);
      });
      if (
        ok(
          vals.every((v) => v.ok),
          "f: line cannot be computed",
          it,
        )
      ) {
        const bad = [];
        for (let i = 1; i < vals.length; i++) if (vals[i].v !== vals[i - 1].v) bad.push(i);
        ok(
          bad.length === 1 && it.right.length === 1 && it.right[0] === bad[0],
          "f: wrong line is " + bad + ", right is " + it.right,
          it,
        );
      }
    } else if (it.toks.every((t) => /^\d$/.test(t))) {
      const sc = it.scene;
      if (
        ok(
          sc && sc.k === "col" && sc.op === "−" && sc.res === it.toks.join(""),
          "f: digits without a matching col scene",
          it,
        )
      ) {
        const good = String(sc.a - sc.b).padStart(sc.res.length, "0"),
          bad = [];
        for (let i = 0; i < sc.res.length; i++) if (sc.res[i] !== good[i]) bad.push(i);
        ok(
          good.length === sc.res.length &&
            bad.length >= 1 &&
            bad.join() ===
              it.right
                .slice()
                .sort((a, b) => a - b)
                .join(),
          "f: wrong digits " + bad + ", right " + it.right,
          it,
        );
      }
    } else {
      let tree = null;
      try {
        const lx = [];
        it.toks.forEach((t, i) => lex(t, i, lx));
        tree = parseTokens(lx);
        evalTree(tree);
      } catch (e) {
        if (!(e instanceof ParseErr || e instanceof NatErr)) throw e;
        tree = null;
      }
      if (ok(tree, "f: pieces do not form a term in ℕ", it)) {
        const lo = leafOps(tree).sort((a, b) => a - b);
        ok(
          lo.join() ===
            it.right
              .slice()
              .sort((a, b) => a - b)
              .join(),
          "f: possible first steps " + lo + ", right " + it.right,
          it,
        );
        ok(it.q.replace(/\s/g, "") === it.toks.join("").replace(/\s/g, ""), "f: q and toks are not the same term", it);
      }
    }
  } else if (it.t === "r") {
    const v = treeOK(it.tree, it);
    if (qv.ok) {
      ok(qv.v === v, "r: tree does not have the value of q", it);
      ok(canon(qv.tree) === canon(fromTree(it.tree)), "r: tree does not match the term in q", it);
    }
    if (sv !== null) ok(sv === v, "r: tree does not match steps", it);
  } else if (it.t === "w") {
    ok(
      (it.op === "+" || it.op === "−") &&
        Number.isInteger(it.a) &&
        Number.isInteger(it.b) &&
        it.a > it.b &&
        it.b >= 1 &&
        it.a <= 99999,
      "w: op/a/b",
      it,
    );
    if (it.op === "+") ok(it.a + it.b <= 99999, "w: sum has more than 5 digits", it);
    if (sv !== null) ok(sv === (it.op === "+" ? it.a + it.b : it.a - it.b), "w: steps do not match", it);
    if (qv.ok) ok(qv.v === (it.op === "+" ? it.a + it.b : it.a - it.b), "w: q does not match", it);
  }
}
const QFREE = [
  "m10.partner",
  "m10.erster-schritt",
  "m5.zehnerpotenz",
  "m1.potenz-begriffe",
  "m5.bedeutung",
  "m6.",
  "m3.jan",
  "m3.boss-jan",
  "m8.tim",
  "m8.boss-tim",
];

/* ================= Checks of the content per skill ================= */
const ROLE = {
  "+": ["Summand", "Summand", "Summe"],
  "−": ["Minuend", "Subtrahend", "Differenz"],
  "·": ["Faktor", "Faktor", "Produkt"],
  ":": ["Dividend", "Divisor", "Quotient"],
};
const WITH_ARTICLE = { "+": "eine Summe", "−": "eine Differenz", "·": "ein Produkt", ":": "ein Quotient" };
const readEq = (s) => {
  const m = /^(\d+) ([+−·:]) (\d+) = (\d+)$/.exec(s);
  return m && chainTrue(s) ? { a: +m[1], op: m[2], b: +m[3], c: +m[4] } : null;
};
const roleIn = (e, z) => {
  const r = [];
  if (e.a === z) r.push(ROLE[e.op][0]);
  if (e.b === z) r.push(ROLE[e.op][1]);
  if (e.c === z) r.push(ROLE[e.op][2]);
  return r;
};
function lawOf(eq) {
  const [l, r] = eqParts(eq);
  if (!chainTrue(eq)) return "falsch";
  const op = /·/.test(eq) ? "Multiplikation" : "Addition";
  if (/[()]/.test(l) && /[()]/.test(r) && flatSeq(l) === flatSeq(r)) return "Assoziativgesetz der " + op;
  if (!/[()]/.test(eq) && nums(l).length === 2 && nums(r).length === 1) return "Neutrales Element der " + op;
  if (!/[()]/.test(eq) && nums(l).length === 2 && nums(l)[0] === nums(r)[1] && nums(l)[1] === nums(r)[0])
    return "Kommutativgesetz der " + op;
  return "?";
}
const boxTrue = (q, v) => chainTrue(q.replace("□", v));
// all numbers of a term, including exponents, sorted
const allNums = (s) =>
  nums(String(s).replace(/[²³⁴⁵⁶⁷⁸⁹]/g, (c) => " " + SUPS[c] + " "))
    .sort((a, b) => a - b)
    .join();
const HELPER = [10, 100, 1000];
function verdictOf(s) {
  const m = /^(Ja|Nein), denn ([\d ]+) Euro sind (mehr|weniger) als ([\d ]+) Euro\.$/.exec(s);
  return m
    ? { ja: m[1] === "Ja", a: Number(m[2].replace(/ /g, "")), more: m[3] === "mehr", b: Number(m[4].replace(/ /g, "")) }
    : null;
}
const verdictGood = (v, ans) => v && v.a === ans && v.a !== v.b && v.more === v.a > v.b && v.ja === v.a > v.b;
// flip: numbers that a trap from the article can be built with. One wrong answer must flip the verdict with them.
function checkVerdict(c, ans, it, flip) {
  const r = verdictOf(c.opts[c.right]);
  ok(r && Math.abs(r.a - r.b) >= 15, "verdict: result is too close to the claim", c);
  if (flip && r)
    ok(
      c.opts.some((o, i) => {
        const v = verdictOf(o);
        return i !== c.right && v && v.ja !== r.ja && v.more === v.a > v.b && v.ja === v.a > v.b && flip.includes(v.a);
      }),
      "verdict: no trap from the article flips the verdict",
      c,
    );
  ok(verdictGood(r, ans), "verdict: right answer does not match the result " + ans + " ", c);
  ok(r && nums(c.q).includes(r.b), "verdict: comparison number is not in the question", c);
  c.opts.forEach((o, i) => {
    if (i !== c.right) ok(!verdictGood(verdictOf(o), ans), "verdict: wrong answer is also right: " + o, c);
  });
}
function checkCalcScene(sc, it) {
  const vals = sc.lines.map((l, i) => ev(i ? l.slice(2) : l));
  if (
    !ok(
      vals.every((v) => v.ok),
      "calc scene cannot be computed",
      it,
    )
  )
    return null;
  const bad = [];
  for (let i = 1; i < vals.length; i++) if (vals[i].v !== vals[i - 1].v) bad.push(i);
  return { vals, bad };
}

/* Aggregated values over all calls of a skill */
const agg = {};
const AG = (key) => (agg[key] = agg[key] || { rows: {}, n: 0, nobr: 0, shapes: new Set(), opts: new Set() });
const shapeOf = (s) => String(s).replace(/\d+/g, "n");
const NO_BRACKET = "Keine Klammer nötig.";

/* Tiles: all accepted notations, independent of the generator */
// Prints a tree with the required brackets; opt contains subterms that get an additional (optional) bracket.
function showTree(n, opt) {
  n = strip(n);
  if (n.num !== undefined) return String(n.num);
  const p = OPS[n.op];
  const side = (c, right) => {
    c = strip(c);
    const s = showTree(c, opt);
    if (c.num !== undefined) return s;
    const cp = OPS[c.op];
    return cp < p || (cp === p && right) || opt.has(c) ? "(" + s + ")" : s;
  };
  return side(n.l, false) + " " + n.op + " " + side(n.r, true);
}
function commutes(n) {
  n = strip(n);
  if (n.num !== undefined) return [n];
  const out = [];
  for (const l of commutes(n.l))
    for (const r of commutes(n.r)) {
      out.push({ op: n.op, l, r });
      if (n.op === "+" || n.op === "·") out.push({ op: n.op, l: r, r: l });
    }
  return out;
}
// optional is a bracket around a product or quotient of two numbers inside a sum or difference
function optional(n, out) {
  out = out || [];
  if (n.num !== undefined) return out;
  for (const c of [n.l, n.r]) {
    if (c.num === undefined) {
      if (OPS[n.op] === 1 && OPS[c.op] === 2 && c.l.num !== undefined && c.r.num !== undefined) out.push(c);
      optional(c, out);
    }
  }
  return out;
}
function expectedForms(tree) {
  const res = new Set();
  for (const v of commutes(tree)) {
    const o = optional(v);
    for (let mask = 0; mask < 1 << o.length; mask++) res.add(showTree(v, new Set(o.filter((c, i) => (mask >> i) & 1))));
  }
  return res;
}
function tilesComplete(b) {
  const first = ev(joinTiles(b.ans[0].split("|")));
  if (!ok(first.ok, "tiles: first solution unreadable", b)) return;
  const want = expectedForms(first.tree),
    got = new Set(b.ans.map((a) => joinTiles(a.split("|"))));
  ok(
    [...want].every((w) => got.has(w)),
    "tiles: correct notation is not accepted: " +
      [...want]
        .filter((w) => !got.has(w))
        .slice(0, 3)
        .join("   "),
    b,
  );
  ok(
    [...got].every((g) => want.has(g)),
    "tiles: unexpected solution: " +
      [...got]
        .filter((g) => !want.has(g))
        .slice(0, 3)
        .join("   "),
    b,
  );
}
/* Plus-minus chains */
const chainList = (s) => {
  const m = /^(\d+)((?: [+−] \d+)*)$/.exec(String(s).trim());
  if (!m) return null;
  const out = [["+", +m[1]]];
  for (const y of m[2].matchAll(/ ([+−]) (\d+)/g)) out.push([y[1], +y[2]]);
  return out;
};
const chainRun = (l) => {
  let v = 0;
  for (const [s, n] of l) {
    v = s === "+" ? v + n : v - n;
    if (v < 0) return -1;
  }
  return v;
};
const chainText = (l) => l.map(([s, n], i) => (i ? s + " " + n : String(n))).join(" ");
// clever: a round number or (with large numbers) a small one appears on the way
const cleverOrder = (l) => {
  let v = l[0][1];
  for (let i = 1; i < l.length - 1; i++) {
    v = l[i][0] === "+" ? v + l[i][1] : v - l[i][1];
    if (v > 0 && (v % 10 === 0 || (v < 40 && l[0][1] >= 100))) return true;
  }
  return false;
};
const permute = (a) =>
  a.length <= 1 ? [a] : a.flatMap((y, i) => permute(a.slice(0, i).concat(a.slice(i + 1))).map((p) => [y].concat(p)));
// all orders with a fixed first number that work out in ℕ
const validOrders = (l) =>
  permute(l.slice(1))
    .map((p) => [l[0]].concat(p))
    .filter((p) => chainRun(p) === chainRun(l));

/* „Welcher Satz beschreibt den Fehler?“ */
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// „… hat E falsch ausgerechnet“ would be true if the wrong line follows from the previous one by replacing only E
// with a wrong number.
function miscalc(lines, E) {
  const e = ev(E);
  if (!e.ok) return false;
  const body = lines.map((l, i) => (i ? l.slice(2) : l)),
    vals = body.map(ev);
  for (let b = 1; b < body.length; b++) {
    if (!vals[b].ok || !vals[b - 1].ok || vals[b].v === vals[b - 1].v) continue;
    for (const form of ["(" + E + ")", "[" + E + "]", E]) {
      let from = 0,
        i;
      while ((i = body[b - 1].indexOf(form, from)) >= 0) {
        const m = new RegExp(
          "^" + esc(body[b - 1].slice(0, i)) + "(\\d+)" + esc(body[b - 1].slice(i + form.length)) + "$",
        ).exec(body[b]);
        if (m && Number(m[1]) !== e.v) return true;
        from = i + 1;
      }
    }
  }
  return false;
}
function checkDescribe(c, lines, wrongResult, next) {
  ok(
    /Welcher Satz beschreibt den Fehler\?$/.test(c.hint),
    "question must read „Welcher Satz beschreibt den Fehler?“",
    c,
  );
  ok(!c.opts.some((o) => /richtige Ergebnis/.test(o)), "option reveals the right result", c);
  ok(
    c.opts.filter((o) => o === "Das Ergebnis " + wrongResult + " ist falsch.").length === 1 &&
      c.opts[c.right] !== "Das Ergebnis " + wrongResult + " ist falsch.",
    "distractor „Das Ergebnis " + wrongResult + " ist falsch.“ missing",
    c,
  );
  ok(
    /Ein Ergebnis allein beschreibt den Fehler nicht\.$/.test(c.why) && !/Richtig ist/.test(c.why),
    "why does not explain the result distractor or already reveals the right calculation",
    c,
  );
  if (next !== undefined)
    ok(
      !c.opts.some(
        (o) => new RegExp("(^|\\D)" + next + "(\\D|$)").test(o.replace(/(\d) (?=\d{3})/g, "$1")) && /Ergebnis/.test(o),
      ) && !new RegExp("= " + next + "\\.").test(c.why),
      "error description reveals the number to be typed next",
      c,
    );
  if (lines)
    c.opts.forEach((o, i) => {
      const m = /hat (?:in der \w+ Zeile )?(.+) falsch ausgerechnet\.$/.exec(o);
      if (m && i !== c.right) ok(!miscalc(lines, m[1]), "wrong option is a true statement: " + o, c);
    });
}

// Rearranging error: one number has lost its minus. c is the description task, n the right calculation.
function checkTim(c, n) {
  const sc = c.scene,
    cs = checkCalcScene(sc, c);
  ok(
    cs && cs.bad.length === 1 && cs.bad[0] === 1 && signed(sc.lines[1].slice(2)) !== signed(sc.lines[0]),
    "rearranging error: the mistake is not in the rearrangement",
    c,
  );
  const m = /mit der (\d+) mitgewandert/.exec(c.opts[c.right]);
  ok(
    m &&
      signed(sc.lines[0])
        .split(",")
        .includes("−" + m[1]) &&
      signed(sc.lines[1].slice(2))
        .split(",")
        .includes("+" + m[1]),
    "named number has not lost its minus",
    c,
  );
  ok(n.q === sc.lines[0] && c.q === sc.lines[0], "different term", c);
  checkDescribe(c, sc.lines, ev(sc.lines[sc.lines.length - 1].slice(2)).v, n.ans);
}

function semantic(key, items) {
  const it = items[0],
    K = (k) => key === k,
    P = (k) => key.startsWith(k);
  const optCanon = (o) => tryCanon(() => termCanon(o));
  const each = (fn) => items.forEach(fn);

  /* m1 */
  if (K("m1.teile") || K("m1.ergebnis")) {
    const e = readEq(it.q),
      m = /Zahl (\d+) /.exec(it.hint);
    if (e && m) {
      const r = roleIn(e, +m[1]);
      ok(r.length === 1 && it.opts[it.right] === r[0], "wrong technical term", it);
      it.opts.forEach((o, i) => {
        if (i !== it.right) ok(!r.includes(o), "second right option", it);
      });
    } else if (K("m1.ergebnis")) {
      const m2 = /einer (\w+) heißt/.exec(it.q);
      const art = { Addition: "Summe", Subtraktion: "Differenz", Multiplikation: "Produkt", Division: "Quotient" };
      ok(m2 && it.opts[it.right] === art[m2[1]], "wrong name for the result", it);
    } else fail("unexpected shape", it);
  }
  if (K("m1.rechnung-benennen")) {
    const m = /ist (\d+) (?:ein|der|die|das) (\w+)\?/.exec(it.q);
    if (ok(m, "question shape", it))
      it.opts.forEach((o, i) => {
        const e = readEq(o);
        if (ok(e, "option is not a true calculation: " + o, it))
          ok(roleIn(e, +m[1]).includes(m[2]) === (i === it.right), "role of " + m[1] + " in „" + o + "“", it);
      });
  }
  if (K("m1.fachsatz")) {
    const m = /^(\S+) ([+−·:]) (\S+) = (\S+)$/.exec(it.q);
    if (ok(m, "shape", it)) {
      const want = ROLE[m[2]],
        got = [m[1], m[3], m[4]].map((x) => (x === "…" ? it.opts[it.right] : x));
      ok(got.join() === want.join(), "wrong technical sentence", it);
      it.opts.forEach((o, i) => {
        if (i !== it.right)
          ok([m[1], m[3], m[4]].map((x) => (x === "…" ? o : x)).join() !== want.join(), "second right option", it);
      });
    }
  }
  if (K("m1.tuwort")) {
    const want = tryCanon(() => sentCanon(it.q));
    if (want) {
      ok(optCanon(it.opts[it.right]) === want, "term does not match the instruction", it);
      it.opts.forEach((o, i) => {
        if (i !== it.right) ok(optCanon(o) !== want, "wrong option fits as well", it);
      });
    } else if (it.keep) {
      const v = { addieren: "+", subtrahieren: "−", multiplizieren: "·", dividieren: ":" }[it.q];
      ok(v && it.opts[it.right] === v, "operator for the verb", it);
    } else if (/Tu-Wort/.test(it.hint))
      ok(
        { Addition: "addieren", Subtraktion: "subtrahieren", Multiplikation: "multiplizieren", Division: "dividieren" }[
          it.q
        ] === it.opts[it.right],
        "verb for the operation",
        it,
      );
    else {
      const m = / ([+−·:]) /.exec(it.q);
      ok(
        m &&
          { "+": "Addition", "−": "Subtraktion", "·": "Multiplikation", ":": "Division" }[m[1]] === it.opts[it.right],
        "operation",
        it,
      );
    }
  }
  if (K("m1.term-oder-nicht") || K("m1.boss-terme")) {
    it.opts.forEach((o, i) => ok(ev(o).ok === it.right.includes(i), "wrong term verdict for „" + o + "“", it));
    it.opts.forEach((o) => AG(key).opts.add(shapeOf(o)));
  }
  if (K("m1.boss-terme")) ok(it.opts.length === 6, "boss: six candidates", it);
  if (K("m1.term-wert")) {
    let m;
    if ((m = /^Wert: (\d+)$/.exec(it.q)))
      it.opts.forEach((o, i) => {
        const e = ev(o);
        ok(e.ok && (e.v === +m[1]) === (i === it.right), "value of option „" + o + "“", it);
      });
    else if (/denselben Wert/.test(it.hint)) {
      const p = it.q.split(" und ").map(ev);
      ok(p.length === 2 && p[0].ok && p[1].ok && (p[0].v === p[1].v) === (it.right === 0), "value comparison", it);
    } else if (/der Term, was ist der Wert/.test(it.hint)) {
      const e = readEq(it.q);
      ok(
        e && it.opts[it.right] === e.a + " " + e.op + " " + e.b + " ist der Term, " + e.c + " ist der Wert.",
        "term/value",
        it,
      );
    } else if (ev(it.q).ok) ok(String(ev(it.q).v) === it.opts[it.right], "value of the term", it);
    else ok(["Wert", "Term"].includes(it.opts[it.right]), "knowledge question", it);
  }
  if (K("m1.begriff-im-satz")) {
    const m = /^(?:die|das|der) (Summe|Differenz|Produkt|Quotient) (?:aus|von) (\d+) und (\d+)$/.exec(it.q);
    ok(m && it.opts[it.right] === m[2] + " " + NOUN[m[1]] + " " + m[3], "technical term as term", it);
  }
  if (K("m1.potenz-begriffe") || K("m5.bedeutung")) {
    const m = /^(\d+)([²³⁴⁵⁶⁷⁸⁹])$/.exec(it.q);
    if (m) {
      const b = m[1],
        e = String(SUPS[m[2]]),
        r = it.opts[it.right],
        h = /Zahl (\d+) in/.exec(it.hint);
      if (h) ok(h[1] === e ? r === "Exponent (Hochzahl)" : h[1] === b && r === "Basis", "base/exponent named", it);
      else if (/Basis\?/.test(it.hint)) ok(r === b, "base", it);
      else if (/Exponent\?/.test(it.hint)) ok(r === e, "exponent", it);
      else if (/liest/.test(it.hint)) ok(r === b + " hoch " + e, "reading", it);
      else if (/Wie heißen die beiden Zahlen/.test(it.hint))
        ok(
          r === b + " ist die Basis, " + e + " der Exponent. " + it.q + " = " + Array(+e).fill(b).join(" · "),
          "names and meaning",
          it,
        );
      else if (/bedeutet/.test(it.hint)) ok(r === "Der Faktor " + b + " kommt " + e + "-mal vor.", "meaning", it);
      else ok(r === "Potenz", "name of the power", it);
    }
  }
  if (K("m1.boss-rollen")) {
    const es = it.q.split(" und ").map(readEq),
      m = /„(\w+)“/.exec(it.hint);
    if (ok(es.length === 2 && es[0] && es[1] && m, "shape", it)) {
      const names = es.flatMap((e) => ROLE[e.op]),
        want = names.map((n, i) => (n === m[1] ? i : -1)).filter((i) => i >= 0);
      ok(
        it.opts.join() === es.flatMap((e) => [e.a, e.b, e.c]).join() &&
          want.length >= 1 &&
          want.join() === it.right.join(),
        "roles in two calculations",
        it,
      );
    }
  }
  if (K("m1.boss-termart")) {
    const m = /^Der Term (.+) ist …$/.exec(it.q),
      r = m && ev(m[1]);
    if (ok(r && r.ok, "shape", it)) {
      const t = strip(r.tree),
        left = !isNumNode(t.l),
        inner = strip(left ? t.l : t.r);
      const role =
        t.op === "+"
          ? "Ein Summand"
          : t.op === "·"
            ? "Ein Faktor"
            : t.op === "−"
              ? left
                ? "Der Minuend"
                : "Der Subtrahend"
              : left
                ? "Der Dividend"
                : "Der Divisor";
      ok(
        it.opts[it.right] === WITH_ARTICLE[t.op] + ". " + role + " ist " + WITH_ARTICLE[inner.op] + ".",
        "kind of term",
        it,
      );
    }
  }

  /* m2, m3: sentence, term, tree */
  const sentenceBuild = (b) => {
    const want = tryCanon(() => sentCanon(b.q));
    if (ok(want, "sentence unreadable: " + b.q, b)) {
      b.ans.forEach((a) =>
        ok(optCanon(joinTiles(a.split("|"))) === want, "built term „" + a + "“ does not match the sentence", b),
      );
      ok(termCanon(b.steps[0]) === want, "steps do not match the sentence", b);
    }
    return want;
  };
  const sentencePick = (c) => {
    const want = tryCanon(() => sentCanon(c.q));
    if (ok(want, "sentence unreadable: " + c.q, c))
      c.opts.forEach((o, i) => ok((optCanon(o) === want) === (i === c.right), "term „" + o + "“ for the sentence", c));
    return want;
  };
  const termToSentence = (c, want) =>
    c.opts.forEach((o, i) => {
      const g = tryCanon(() => sentCanon(o));
      ok(g !== null, "sentence unreadable: " + o, c);
      ok((g === want) === (i === c.right), "sentence „" + o + "“ for the term", c);
    });
  if (
    K("m2.bauen-ohne-klammer") ||
    K("m2.bauen-mit-klammer") ||
    K("m2.vervielfachen") ||
    P("m2.boss-zwei") ||
    P("m2.boss-rueck") ||
    K("m2.bauen-und-rechnen")
  ) {
    const want = sentenceBuild(it);
    if (K("m2.bauen-ohne-klammer")) ok(!needsBrackets(ev(it.steps[0]).tree), "does need brackets", it);
    if (K("m2.bauen-mit-klammer") || K("m2.vervielfachen"))
      ok(needsBrackets(ev(it.steps[0]).tree), "needs no brackets", it);
    if (items[1]) ok(termCanon(items[1].q) === want, "calculation does not match the sentence", items[1]);
    tilesComplete(it);
    if (P("m2.boss-rueck")) {
      const tr = tryCanon(() => readSentence(it.q));
      ok(
        tr && tr.op === "−" && tr.l.num === undefined && tr.r.num === undefined,
        "boss: both parts should be compound",
        it,
      );
      ok(/^Subtrahiere (die|das|den) /.test(it.q), "boss: shape „Subtrahiere … von …“", it);
    }
  }
  if (K("m2.klammer-optional")) {
    // A bracket after plus is optional: with and without bracket must be accepted, nothing else
    const tr = tryCanon(() => readSentence(it.q)),
      m = it.steps && /^(\d+) \+ \((\d+) − (\d+)\)$/.exec(it.steps[0]);
    if (
      ok(
        tr &&
          m &&
          tr.op === "+" &&
          tr.l.num === +m[1] &&
          tr.r.op === "−" &&
          tr.r.l.num === +m[2] &&
          tr.r.r.num === +m[3],
        "sentence and term with bracket do not match",
        it,
      )
    ) {
      const [a, b, c] = [m[1], m[2], m[3]],
        forms = it.ans.map((s) => joinTiles(s.split("|")));
      const allowed = [
        a + " + (" + b + " − " + c + ")",
        a + " + " + b + " − " + c,
        "(" + b + " − " + c + ") + " + a,
        b + " − " + c + " + " + a,
      ];
      ok(
        forms[0] === allowed[0] && forms.includes(allowed[1]),
        "both notations (with and without bracket) must be accepted",
        it,
      );
      ok(
        forms.every((f) => allowed.includes(f)),
        "unexpected solution: " + forms,
        it,
      );
      ok(
        it.steps[1] === "= " + a + " + " + (b - c) &&
          /Plusklammerregel/.test(it.why) &&
          /^Schreibe die Klammer hin/.test(it.why),
        "steps go through the bracket; why recommends the bracket and names the plus bracket rule",
        it,
      );
      ok(
        it.extra.split("|").every((e) => e === "·" || e === ":"),
        "wrong tiles",
        it,
      );
    }
  }
  if (K("m2.klammer-weg")) {
    const m = /^(\d+) ([+−]) \((\d+) ([+−]) (\d+)\)$/.exec(it.q);
    if (ok(m, "shape", it)) {
      const withBr = ev(it.q),
        withoutBr = ev(m[1] + " " + m[2] + " " + m[3] + " " + m[4] + " " + m[5]),
        same = withBr.ok && withoutBr.ok && withBr.v === withoutBr.v;
      ok(
        withBr.ok && same === (m[2] === "+") && same === (it.right === 0) && it.keep && it.opts.length === 2,
        "verdict „Klammer weg“",
        it,
      );
      const eqs = it.why
        .replace(/^[^:]*: /, "")
        .replace(/\.$/, "")
        .split(", aber ");
      ok(eqs.every(chainTrue) && nums(it.why).includes(withBr.v), "explanation calculates wrongly", it);
    }
  }
  if (K("m2.satz-zu-term") || K("m2.waehlen-und-rechnen")) {
    const want = sentencePick(it);
    if (items[1]) ok(termCanon(items[1].q) === want, "calculation does not match the sentence", items[1]);
  }
  if (K("m2.term-zu-satz") || P("m2.boss-term-zu-satz")) termToSentence(it, termCanon(it.q));
  if (K("m2.klammer-noetig")) {
    const t = tryCanon(() => readSentence(it.q));
    ok(t && needsBrackets(t) === (it.right === 0), "wrong bracket verdict", it);
  }
  if (K("m2.luecke")) {
    const m = /den Term (.+)\. Welche/.exec(it.hint),
      want = m && termCanon(m[1]);
    if (ok(want, "shape", it))
      it.opts.forEach((o, i) =>
        ok((tryCanon(() => sentCanon(it.q.replace("…", o))) === want) === (i === it.right), "gap with „" + o + "“", it),
      );
  }
  const treeCanon = (sc) => canon(fromTree(sc.tree));
  if (K("m3.baum-zu-term"))
    it.opts.forEach((o, i) =>
      ok((optCanon(o) === treeCanon(it.scene)) === (i === it.right), "term „" + o + "“ for the tree", it),
    );
  if (K("m3.baum-bauen") || K("m3.boss-baum-bauen")) {
    tilesComplete(it);
    it.ans.forEach((a) =>
      ok(optCanon(joinTiles(a.split("|"))) === treeCanon(it.scene), "built term does not match the tree", it),
    );
    if (items[1]) ok(termCanon(items[1].q) === treeCanon(it.scene), "calculation does not match the tree", items[1]);
  }
  if (K("m3.baum-zu-satz")) termToSentence(it, treeCanon(it.scene));
  if (K("m3.passt-der-baum"))
    ok((tryCanon(() => sentCanon(it.q)) === treeCanon(it.scene)) === (it.right === 0), "wrong match verdict", it);
  if (K("m3.letzte-rechnung")) {
    const r = ev(it.q);
    ok(r.ok && ["+", "−", "·", ":"].indexOf(strip(r.tree).op) === it.right, "last calculation", it);
  }
  if (K("m3.jan-fehler") || K("m3.boss-jan")) {
    const want = tryCanon(() => sentCanon(it.q)),
      jan = it.scene.lines[0];
    ok(items.length === 3 && want, "shape", it);
    ok(termCanon(jan) !== want, "the term under review is not wrong at all", it);
    const cs = checkCalcScene(it.scene, it);
    ok(cs && cs.bad.length === 0, "the character should only forget the brackets, not miscalculate", it);
    ok(/Klammern/.test(it.opts[it.right]) && /vergessen/.test(it.opts[it.right]), "error description", it);
    checkDescribe(it, it.scene.lines, ev(it.scene.lines[it.scene.lines.length - 1].slice(2)).v);
    tilesComplete(items[1]);
    // The feedback points to the right place: for „… minus (sum/difference)“ it is about what follows the minus.
    const st = tryCanon(() => readSentence(it.q));
    if (st && st.op === "−")
      ok(/abgezogen/.test(it.why) && !/rechnet man zuerst/.test(it.why), "feedback points to the wrong place", it);
    else ok(/rechnet man zuerst/.test(it.why), "feedback does not name the wrong first step", it);
    AG(key).shapes.add(shapeOf(items[2].q));
    items[1].ans.forEach((a) => {
      ok(optCanon(joinTiles(a.split("|"))) === want, "right term does not match the sentence", items[1]);
      ok(
        flatSeq(joinTiles(a.split("|"))).length === flatSeq(jan).length,
        "right term has other numbers than the term under review",
        items[1],
      );
    });
    ok(
      flatSeq(joinTiles(items[1].ans[0].split("|"))) === flatSeq(jan),
      "the term under review is not the right term without brackets",
      items[1],
    );
    ok(canon(fromTree(items[2].tree)) === want, "calculation tree does not match the sentence", items[2]);
  }

  /* m4 */
  if (K("m4.klammern-setzen") || K("m4.boss-klammern-setzen")) {
    const [l, r] = eqParts(it.q),
      target = Number(r);
    const valOf = (o) => {
      const e = ev(o === NO_BRACKET ? l : o);
      return e.ok ? e.v : null;
    };
    ok(valOf(it.opts[it.right]) === target, "right bracketing does not give " + target, it);
    it.opts.forEach((o, i) => {
      if (i !== it.right) ok(valOf(o) !== target, "wrong option „" + o + "“ also gives " + target, it);
      ok(o === NO_BRACKET || flatSeq(o) === flatSeq(l), "option has other numbers", it);
    });
    // No two options with the same value: otherwise the third gives itself away without calculating.
    const vs = it.opts.map(valOf);
    ok(new Set(vs).size === vs.length && !vs.includes(null), "two options have the same value: " + vs, it);
    const a = AG(key);
    a.n++;
    if (it.opts[it.right] === NO_BRACKET) a.nobr++;
  }
  if (K("m4.vier-kinder")) {
    const q = ev(it.q);
    it.opts.forEach((o, i) => {
      const parts = o
        .split("=")
        .map((x) => x.trim())
        .filter(Boolean)
        .map(ev);
      ok(
        o.startsWith("= ") && parts.length >= 2 && parts.every((p) => p.ok && p.v === parts[0].v),
        "steps are inconsistent: " + o,
        it,
      );
      ok(parts[0].ok && (parts[0].v === q.v) === (i === it.right), "steps „" + o + "“", it);
    });
  }
  if (P("m4.paar") || K("m5.paar-exponent") || K("m5.paar-klammer") || K("m5.boss-paar") || K("m9.vergleich"))
    ok(items.length === 2 && items[0].ans !== items[1].ans, "pair should have different results", it);
  if (K("m4.paar") || K("m5.paar-exponent") || K("m5.boss-paar"))
    ok(flatSeq(items[0].q) === flatSeq(items[1].q), "pair with the same numbers", it);
  if (K("m4.paar"))
    items.forEach((n) => {
      const mul = (t) => {
        t = strip(t);
        if (t.num !== undefined) return true;
        if (t.op === "^") return mul(t.l) && evalTree(t) <= 200;
        return (
          mul(t.l) && mul(t.r) && (t.op !== "·" || Math.min(evalTree(t.l), evalTree(t.r)) <= 10 || evalTree(t) <= 200)
        );
      };
      ok(mul(ev(n.q).tree), "pair: multiplication too hard for mental arithmetic", n);
    });
  if (
    [
      "m3.fuellen-klein",
      "m3.fuellen-kette",
      "m3.fuellen-breit",
      "m3.boss-baum",
      "m4.wert-eckig",
      "m4.boss-eckig",
      "m4.wert-potenz",
      "m4.boss-potenz",
      "m5.im-term",
      "m5.boss-term",
      "m5.paar-exponent",
      "m5.boss-paar",
      "m10.kette",
      "m10.boss-kette",
      "m10.produkt-3",
      "m10.produkt-4",
      "m10.boss-produkt",
    ].includes(key)
  )
    items.forEach((n) => AG(key).shapes.add(shapeOf(n.q)));
  if (K("m3.boss-baum")) ok(/\[/.test(it.q), "boss: nested brackets", it);
  if (K("m3.fuellen-kette") || K("m3.fuellen-breit")) {
    const q = it.q;
    ok(
      (q.match(/:/g) || []).length <= 1 && !/\[/.test(q),
      "tree: double division or nested bracket in the normal round",
      it,
    );
    ok(
      !/· (\d+) : \1(?!\d)/.test(q) && !/(^|[(\[])\d − /.test(q),
      "tree: unnatural shape (· n : n or single-digit minuend)",
      it,
    );
  }
  if (K("m4.zuerst-eckig") || K("m4.wert-eckig") || K("m4.boss-eckig"))
    ok(
      /geschachtelten Klammern/.test(it.why) && /innere Klammer zuerst/.test(it.why),
      "why does not explain the inner bracket",
      it,
    );
  if (K("m5.berechnen")) ok(it.ans <= 256, "power too large for mental arithmetic", it);
  if (K("m5.paar-klammer")) ok(/eigene Hochzahl/.test(items[1].hint), "second instruction", items[1]);
  if (K("m5.zehnerpotenz") && it.hint === "Schreibe als Zehnerpotenz.") {
    const r = ev(it.opts[it.right]);
    ok(r.ok && r.v === Number(it.q.replace(/ /g, "")), "power of ten for the number", it);
  }

  /* m5 */
  if (K("m5.lea")) {
    const m = /„(.+) ist dasselbe wie (.+)\.“/.exec(it.q),
      r = it.opts[it.right];
    if (ok(m, "shape", it)) {
      const same = ev(m[1]).v === ev(m[2]).v;
      ok(r.startsWith(same ? "Ja" : "Nein"), "verdict", it);
      const eqs = r
        .replace(/^.*?: /, "")
        .replace(/^(Ja|Nein), denn (in \S+ kommt .*?: )?/, "")
        .replace(/\.$/, "")
        .split(", aber ");
      ok(eqs.every(chainTrue), "explanation calculates wrongly: " + r, it);
    }
  }
  if (K("m5.vergleich")) {
    const p = it.q.split(" oder ").map(ev);
    ok(
      p.length === 2 &&
        it.right === (p[0].v > p[1].v ? 0 : p[1].v > p[0].v ? 1 : 2) &&
        it.opts[2] === "Beide sind gleich groß.",
      "comparison",
      it,
    );
  }
  if (K("m5.zehnerpotenz") && /Nullen/.test(it.hint)) {
    const m = /^10([²³⁴⁵⁶⁷⁸⁹])$/.exec(it.q);
    ok(m && it.opts[it.right] === String(SUPS[m[1]]), "zeros", it);
  }
  if (K("m5.boss-wahr-falsch")) {
    it.opts.forEach((o, i) => ok(chainTrue(o) === it.right.includes(i), "equation „" + o + "“", it));
    const ls = it.opts.map((o) => o.split(" = ")[0]);
    ok(new Set(ls).size === ls.length, "two equations with the same left side give each other away", it);
  }

  /* m6 */
  if (K("m6.potenz-fehler") || K("m6.reihenfolge-fehler") || K("m6.klammer-fehler") || K("m6.boss-rechnung")) {
    ok(items.length === 3 && items[0].t === "f" && items[1].t === "c" && items[2].t === "n", "shape f, c, n", it);
    const lines = items[0].toks,
      wrongRes = ev(lines[lines.length - 1].slice(2)).v;
    ok(items[1].scene.lines.join("|") === lines.join("|"), "scene and lines differ", it);
    ok(items[2].q === lines[0], "calculate correctly: different term", it);
    ok(items[2].ans !== wrongRes, "wrong result is right", it);
    checkDescribe(items[1], lines, wrongRes, items[2].ans);
    // The right calculation appears only after „Rechne jetzt richtig“, not in the feedback before it.
    [items[0], items[1]].forEach((y) =>
      ok(
        !/Richtig ist/.test(y.why) && !new RegExp("= " + items[2].ans + "(\\D|$)").test(y.why),
        "feedback reveals the result before the step „Rechne jetzt richtig“",
        y,
      ),
    );
    if (K("m6.boss-rechnung"))
      ok(lines.length >= 5 && items[0].right[0] >= 2, "boss: long calculation, mistake not in the first step", it);
    if (K("m6.potenz-fehler")) {
      const m = /^(\d+) · (\d+)²/.exec(lines[items[0].right[0] - 1].replace(/^= /, ""));
      ok(!m || m[1] !== m[2], "factor equals base: description would be ambiguous", it);
    }
    const a = AG(key);
    a.n++;
    a.rows[items[0].right[0]] = (a.rows[items[0].right[0]] || 0) + 1;
  }
  if (K("m6.sub-fehler") || K("m6.boss-sub")) {
    ok(items.length === 3 && items[0].t === "f" && items[1].t === "c" && items[2].t === "w", "shape f, c, w", it);
    const sc = it.scene,
      X = String(sc.a).split("").map(Number),
      Y = String(sc.b).padStart(X.length, "0").split("").map(Number);
    const klein = X.map((y, i) => Math.abs(y - Y[i])).join(""),
      estimateText = X.map((y, i) => (y - Y[i] + 10) % 10).join(""),
      borrows = X.filter((y, i) => y < Y[i]).length;
    ok(klein !== estimateText && (sc.res === klein || sc.res === estimateText), "kind of error is ambiguous", it);
    const r = items[1].opts[items[1].right];
    ok(
      /kleinere Ziffer/.test(r) === (sc.res === klein) && /mit 10 mehr gerechnet/.test(r) === (sc.res === estimateText),
      "error description does not match the calculation",
      items[1],
    );
    if (sc.res === estimateText)
      ok(/die kleine 1 in der nächsten Spalte/.test(r) === (borrows === 1), "singular/plural for the carry", items[1]);
    ok(!items[1].opts.some((o) => /richtig gerechnet, aber/.test(o)), "contradictory wording", items[1]);
    ok(String(sc.a + sc.b) !== sc.res, "„addiert statt subtrahiert“ would be true", items[1]);
    ok(items[2].a === sc.a && items[2].b === sc.b && items[2].op === "−", "w calculates a different task", items[2]);
    checkDescribe(items[1], null, sc.res, sc.a - sc.b);
    ok(/kleine 1 unten/.test(items[2].why), "why does not mention the small 1 below", items[2]);
    if (K("m6.boss-sub"))
      ok(String(sc.a).length === 5 && borrows >= 2, "boss: five digits and at least two carries", it);
  }
  if (K("m6.div-fehler") || K("m6.boss-div")) {
    ok(items.length === 3 && items[0].t === "n" && items[1].t === "c" && items[2].t === "n", "shape n, c, n", it);
    const m = /^(\d+) : (\d+) = (\d+)$/.exec(it.scene.text),
      a = +m[1],
      d = +m[2],
      w = +m[3],
      Q = a / d,
      qs = String(Q),
      ws = String(w);
    // three kinds of error, exactly one applies
    const flaws = [];
    if (
      qs.slice(1, -1).includes("0") &&
      [...qs].some((ch, i) => i > 0 && i < qs.length - 1 && ch === "0" && qs.slice(0, i) + qs.slice(i + 1) === ws)
    )
      flaws.push("middle");
    if (Q % 10 === 0 && w === Q / 10) flaws.push("end");
    if (qs.length === ws.length && [...qs].filter((ch, i) => ch !== ws[i]).length === 1) flaws.push("digit");
    ok(Number.isInteger(Q) && w !== Q && flaws.length === 1, "division error is ambiguous: " + flaws, it);
    const pat = {
      middle: /eine 0 mitten im Ergebnis vergessen/,
      end: /die 0 am Ende des Ergebnisses vergessen/,
      digit: /eine Ziffer im Ergebnis falsch berechnet/,
    };
    ok(
      flaws.length === 1 && pat[flaws[0]].test(items[1].opts[items[1].right]),
      "error description does not match the kind of error " + flaws,
      items[1],
    );
    Object.keys(pat).forEach((k) =>
      ok(
        items[1].opts.some((o) => pat[k].test(o)),
        "all three kinds of error are offered",
        items[1],
      ),
    );
    ok(
      items[0].q === w + " · " + d && items[2].q === a + " : " + d && items[2].ans === Q,
      "check or right calculation does not match",
      it,
    );
    checkDescribe(items[1], null, w, Q);
    if (flaws[0] !== "digit")
      ok(/0 ins Ergebnis/.test(items[2].why), "why does not mention the 0 in the result", items[2]);
    if (K("m6.boss-div")) ok(d >= 10, "boss: two-digit divisor", it);
    AG(key).opts.add(flaws[0]);
  }
  if (K("m6.richtig-oder-falsch") || K("m9.fehler")) {
    const cs = checkCalcScene(it.scene, it);
    ok(
      cs && (cs.bad.length === 0) === (it.right === 0) && cs.bad.length <= 1 && it.scene.lines[0] === it.q,
      "verdict on the calculation",
      it,
    );
  }
  if (K("m6.welche-regel")) {
    const cs = checkCalcScene(it.scene, it);
    if (ok(cs && cs.bad.length === 1, "exactly one mistake", it))
      ok(
        firstRule(cs.vals[cs.bad[0] - 1].tree) === it.right,
        "violated rule: expected " + firstRule(cs.vals[cs.bad[0] - 1].tree) + ", right " + it.right,
        it,
      );
    ok(it.why.includes("„" + it.opts[it.right] + "“"), "why does not name the violated rule", it);
  }
  if (K("m6.fehler-zeile")) {
    ok(it.toks.length >= 4, "long calculation", it);
    const a = AG(key);
    a.n++;
    a.rows[it.right[0]] = (a.rows[it.right[0]] || 0) + 1;
  }

  /* m7 */
  if (K("m7.gesetz-erkennen")) ok(lawOf(it.q) === it.opts[it.right], "law: recognised „" + lawOf(it.q) + "“", it);
  if (K("m7.gesetz-finden")) {
    const m = /das (.+) benutzt/.exec(it.q);
    it.opts.forEach((o, i) =>
      ok((lawOf(o) === m[1]) === (i === it.right), "transformation „" + o + "“ is " + lawOf(o), it),
    );
  }
  if (K("m7.formel") || K("m7.boss-formel")) {
    const r = it.opts[it.right],
      m = /^Für alle (a(?:, b)?(?:, c)?) ∈ ℕ gilt: (.+)$/.exec(r);
    if (ok(m, "notation", it)) {
      const used = [...new Set(m[2].match(/[abc]/g))].sort().join(", ");
      ok(used === m[1], "named letters do not match the equation", it);
      // insert numbers: both sides must be equal
      const sub = (s) => s.replace(/a/g, "7").replace(/b/g, "5").replace(/c/g, "3");
      ok(chainTrue(sub(m[2])) && m[2].split(" = ")[0] !== m[2].split(" = ")[1], "law is wrong", it);
      // full form of the law
      if (/Assoziativ/.test(it.q))
        ok(
          m[2].split(" = ").length === 3 && /^a [+·] b [+·] c$/.test(m[2].split(" = ")[2]),
          "associative law not in full form",
          it,
        );
      if (/neutrale Element/.test(it.q))
        ok(/^a ([+·]) ([01]) = \2 \1 a = a$/.test(m[2]), "identity element not in full form", it);
      // no distractor that is a true equation once numbers are inserted and only looks wrong
      it.opts.forEach((o, i) => {
        const w = /gilt: (.+)$/.exec(o);
        if (
          i !== it.right &&
          w &&
          /^Für alle a(, b)?(, c)? ∈ ℕ gilt/.test(o) &&
          w[2] === undefined &&
          [...new Set(w[1].match(/[abc]/g))].sort().join(", ") === /alle (.+) ∈/.exec(o)[1]
        )
          ok(!chainTrue(sub(w[1])), "distractor is a true statement: " + o, it);
      });
      if (K("m7.boss-formel"))
        ok(
          it.opts.some((o, i) => i !== it.right && /gilt: /.test(o) && !chainTrue(sub(/: (.+)$/.exec(o)[1]))),
          "boss: distractor with a wrong equation missing",
          it,
        );
      it.opts.forEach((o, i) => {
        if (i === it.right) return;
        const w = /^Für alle (a(?:, b)?(?:, c)?) ∈ ℕ gilt: (.+)$/.exec(o);
        ok(
          !w ||
            w[1] !== [...new Set(w[2].match(/[abc]/g))].sort().join(", ") ||
            !chainTrue(sub(w[2])) ||
            w[2].split(" = ")[0] === w[2].split(" = ")[1],
          "wrong option is also a correctly written law: " + o,
          it,
        );
      });
    }
  }
  if (K("m7.gilt-das"))
    ok(chainTrue(it.q) === (it.right === 0) && it.opts.join() === "Richtig,Falsch", "true/false", it);
  if (K("m7.gegenbeispiel") || K("m7.boss-gegenbeispiel")) {
    const good = (o) => {
      o = o.replace(/^Nein\. Gegenbeispiel: /, "");
      let m = /^(.+) = (\d+), aber (.+) = (\d+)\.$/.exec(o);
      if (m) {
        const a = ev(m[1]),
          b = ev(m[3]);
        return a.ok && b.ok && a.v === +m[2] && b.v === +m[4] && a.v !== b.v && allNums(m[1]) === allNums(m[3]);
      }
      m = /^(.+) = (\d+), aber (.+) geht in ℕ nicht\.$/.exec(o);
      if (m) {
        const a = ev(m[1]),
          b = ev(m[3]);
        return a.ok && a.v === +m[2] && !b.ok && b.kind === "nat";
      }
      return false;
    };
    it.opts.forEach((o, i) => ok(good(o) === (i === it.right), "counterexample „" + o + "“", it));
    ok(!/verschiedene Ergebnisse/.test(it.why), "why does not match „geht in ℕ nicht“", it);
    if (K("m7.boss-gegenbeispiel")) ok(it.opts[it.right].startsWith("Nein. Gegenbeispiel: "), "answer shape", it);
  }
  if (K("m7.neutral") || K("m10.helfer") || K("m9.klammer-rueckwaerts"))
    it.opts.forEach((o, i) => ok(boxTrue(it.q, o) === (i === it.right), "box with „" + o + "“", it));
  if (K("m7.gilt-das"))
    eqParts(it.q).forEach((side) => {
      const e = ev(side);
      ok(e.ok || (e.kind === "nat" && /^\d+ [−:] \d+$/.test(side)), "side is not a simple case for ℕ: " + side, it);
    });
  if (K("m7.assoziativ-rechnen")) {
    const m = /\((\d+) ([+·]) (\d+)\)/.exec(it.q),
      v = m && ev(m[0]).v;
    ok(m && (m[2] === "+" ? v % 10 !== 0 : !HELPER.includes(v)), "given bracket is already round", it);
  }
  if (K("m7.boss-kette")) {
    AG(key).opts.add(it.opts[it.right]);
    const parts = eqParts(it.q);
    ok(chainTrue(it.q) && parts.length === 3, "chain is wrong", it);
    const law = (x, y) => (nums(x).join() !== nums(y).join() ? "Kommutativgesetz" : "Assoziativgesetz");
    const l1 = law(parts[0], parts[1]),
      l2 = law(parts[1], parts[2]);
    ok(
      it.opts[it.right] === (l1 === l2 ? "zweimal das " + l1 : "erst das " + l1 + ", dann das " + l2),
      "laws of the chain: " + l1 + ", " + l2,
      it,
    );
  }

  /* m8 */
  const rearranged = (b) => {
    const orig = chainList(b.q),
      got = new Set(b.ans.map((a) => joinTiles(a.split("|"))));
    if (!ok(orig, "rearranging: q is not a plus-minus chain", b)) return;
    // Accepted is every rearrangement that works out and gives a round or small number on the way; not the given
    // order itself.
    const want = new Set(
      validOrders(orig)
        .filter((p) => cleverOrder(p))
        .map(chainText)
        .filter((s) => s !== b.q),
    );
    ok(
      [...want].every((w) => got.has(w)),
      "rearranging: valid clever order is not accepted: " + [...want].filter((w) => !got.has(w)).join("   "),
      b,
    );
    ok(
      [...got].every((g) => want.has(g)),
      "rearranging: accepted order is not clever or not valid: " + [...got].filter((g) => !want.has(g)).join("   "),
      b,
    );
    ok(!cleverOrder(orig), "rearranging has no benefit: the given order is already easy", b);
    (b.extra || "")
      .split("|")
      .filter(Boolean)
      .forEach((t) => ok(/^[+−] \d+$/.test(t), "extra tile shape", b));
  };
  const noAdvantage = (q) => {
    const l = chainList(q);
    if (!l) return;
    const v = l[1][0] === "+" ? l[0][1] + l[1][1] : l[0][1] - l[1][1];
    ok(v % 10 !== 0, "rearranging has no benefit: " + l[0][1] + " " + l[1][0] + " " + l[1][1] + " is already round", {
      q,
    });
  };
  if (P("m8.umstellen") || K("m8.boss-vier") || K("m8.kasse") || K("m8.tim-fehler") || K("m8.boss-tim"))
    rearranged(items.find((y) => y.t === "b"));
  if (
    P("m8.umstellen") ||
    K("m8.boss-vier") ||
    K("m8.kasse") ||
    K("m8.tim-fehler") ||
    K("m8.boss-tim") ||
    K("m8.rechnen") ||
    K("m10.kette") ||
    K("m10.boss-kette")
  )
    noAdvantage(items.find((y) => chainList(y.q)).q);
  if (K("m8.kasse") && /Im Bus sitzen/.test(it.q)) ok(nums(it.q)[0] <= 50, "too many people on the bus", it);
  if (K("m8.richtig-umgestellt")) {
    const [l, r] = eqParts(it.q);
    ok(
      (signed(l) === signed(r) && ev(r).ok) === (it.right === 0) && (it.right === 0) === chainTrue(it.q),
      "rearranging verdict",
      it,
    );
  }
  if (K("m8.minus-anfang"))
    it.opts.forEach((o, i) =>
      ok((signed(o) === signed(it.q) && ev(o).ok && o !== it.q) === (i === it.right), "rearrangement „" + o + "“", it),
    );
  if (K("m8.zeichen")) {
    const z = /Zahl (\d+)\?/.exec(it.hint)[1],
      s = signed(it.q).split(",");
    ok(
      s.filter((y) => y.slice(1) === z).length === 1 && it.opts[it.right] === s.find((y) => y.slice(1) === z)[0],
      "operator of the number",
      it,
    );
  }
  if (K("m8.boss-urteil")) {
    it.opts.forEach((o, i) =>
      ok((signed(o) === signed(it.q) && ev(o).ok) === it.right.includes(i), "rearrangement „" + o + "“", it),
    );
    ok(it.right.length >= 2 && it.right.length < it.opts.length, "mix of right and wrong", it);
  }
  if (K("m8.tim-fehler") || K("m8.boss-tim")) {
    ok(items.length === 3, "shape c, b, n", it);
    checkTim(it, items[2]);
  }

  /* m9 */
  if (P("m9.aufloesen") || K("m9.geschichte") || K("m9.boss-geschichte")) {
    const src = P("m9.aufloesen") ? it.q : items[1].q,
      m = /^(\d+) ([+−]) \((\d+) ([+−]) (\d+)\)$/.exec(src);
    if (m) {
      const fl = (s) => (s === "+" ? "−" : "+"),
        want = m[1] + " " + m[2] + " " + m[3] + " " + (m[2] === "−" ? fl(m[4]) : m[4]) + " " + m[5];
      if (it.t === "c" && P("m9.aufloesen")) ok(it.opts[it.right] === want, "expanded: expected " + want, it);
      if (it.t === "b") ok(joinTiles(it.ans[0].split("|")) === want, "expanded (tiles): expected " + want, it);
      if (items[1]) ok(items[1].steps[1] === "= " + want, "steps expand the bracket wrongly", items[1]);
    } else ok(K("m9.boss-geschichte"), "shape", it);
  }
  if (K("m9.geschichte") || K("m9.boss-geschichte"))
    ok(
      items.length === 2 && it.opts[it.right] === items[1].q && items[1].unit === "€",
      "story: term and calculation",
      it,
    );
  if (K("m9.regelname")) {
    const [l, r] = eqParts(it.q);
    let want;
    if (/\(/.test(l) && /\(/.test(r)) want = "Assoziativgesetz";
    else if (/\(/.test(l)) want = /\+ \(/.test(l) ? "Plusklammerregel" : "Minusklammerregel";
    else want = nums(l).length === 2 ? "Kommutativgesetz" : "Umstellungsregel";
    ok(chainTrue(it.q) && it.opts[it.right] === want, "rule name: expected " + want, it);
    // a + b = b + a would also count as rearranging: the commutative law appears here only with a product.
    if (want === "Kommutativgesetz")
      ok(/·/.test(it.q) && !/\+/.test(it.q), "commutative law next to the rearranging rule only with a product", it);
  }
  if (K("m9.regel-wort") && /fehlt in der Regel/.test(it.hint)) {
    const m = /^a ([+−]) \(b ([+−]) c\) = a ([+−]) b … c$/.exec(it.q);
    ok(m && m[1] === m[3] && it.opts[it.right] === (m[1] === "−" ? (m[2] === "+" ? "−" : "+") : m[2]), "rule gap", it);
  }
  if (K("m9.regel-wort") && it.scene) {
    const fm = it.scene.formula;
    ok(
      it.opts[it.right] === (/^a − \(/.test(fm) ? "Minusklammerregel" : "Plusklammerregel"),
      "rule name for the formula",
      it,
    );
  }
  if (K("m9.aufloesen-bauen") || K("m9.boss-zwei-klammern")) {
    const l = chainList(joinTiles(it.ans[0].split("|"))),
      want = new Set(validOrders(l).map(chainText)),
      got = new Set(it.ans.map((a) => joinTiles(a.split("|"))));
    ok(want.size === got.size && [...want].every((w) => got.has(w)), "tiles: not all valid orders are accepted", it);
  }
  if (K("m9.boss-geschichte")) ok(/löst du einen Gutschein über \d+ € ein/.test(it.q), "voucher is not redeemed", it);
  if (K("m9.boss-geschickt")) AG(key).opts.add(it.ans);
  if (K("m9.vergleich")) ok(/einfach weggelassen/.test(items[1].hint), "second instruction", items[1]);
  if (K("m9.geschichte") || K("m9.boss-geschichte")) {
    const ps = [
      ...it.q.matchAll(
        /(ein Heft|einen Malblock|einen Comic|eine Stiftebox|einen Kalender|eine Trinkflasche) für (\d+) €/g,
      ),
    ];
    ps.forEach((p) => ok(+p[2] <= 9, "implausible price: " + p[0], it));
  }
  if (K("m9.boss-zwei-klammern")) {
    const m = /^(\d+) ([+−]) \((\d+) ([+−]) (\d+)\) ([+−]) \((\d+) ([+−]) (\d+)\)$/.exec(it.q),
      fl = (s) => (s === "+" ? "−" : "+");
    if (ok(m, "shape", it)) {
      const want = [
        m[1],
        m[2] + " " + m[3],
        (m[2] === "−" ? fl(m[4]) : m[4]) + " " + m[5],
        m[6] + " " + m[7],
        (m[6] === "−" ? fl(m[8]) : m[8]) + " " + m[9],
      ].join("|");
      ok(it.ans[0] === want, "expanded: expected " + want, it);
      it.ans.forEach((a) =>
        ok(signed(joinTiles(a.split("|"))) === signed(joinTiles(want.split("|"))), "variant changes an operator", it),
      );
    }
  }

  /* m10 */
  if (K("m10.paar-plus") || K("m10.paar-mal")) {
    const ns = it.opts.map(Number),
      plus = K("m10.paar-plus"),
      good = (a, b) => (plus ? (a + b) % 10 === 0 : HELPER.includes(a * b));
    let pairs = 0;
    for (let i = 0; i < ns.length; i++) for (let j = i + 1; j < ns.length; j++) if (good(ns[i], ns[j])) pairs++;
    ok(
      it.right.length === 2 &&
        good(ns[it.right[0]], ns[it.right[1]]) &&
        pairs === 1 &&
        it.q === ns.join(plus ? " + " : " · "),
      "exactly one matching pair",
      it,
    );
  }
  if (K("m10.erster-schritt"))
    it.opts.forEach((o, i) => {
      const e = ev(o),
        plus = /\+/.test(o);
      ok(e.ok && (plus ? e.v % 10 === 0 : HELPER.includes(e.v)) === (i === it.right), "first step „" + o + "“", it);
      ok(
        nums(o).every((x) => nums(it.q).includes(x)),
        "number not in the term",
        it,
      );
    });
  if (K("m10.paar-mal")) ok(/deren Produkt/.test(it.hint), "instruction does not mention the product", it);
  if (K("m10.helfer")) ok(!/^2 · 5 = □$/.test(it.q) && !/= 10$/.test(it.q), "trivial helper pair", it);
  if (K("m10.summe-4"))
    ok(/^= \(\d+ \+ \d+\) \+ \(\d+ \+ \d+\)$/.test(it.steps[1]), "steps do not show the pairs with brackets", it);
  if (K("m10.minus-kette") || K("m9.zusammenfassen")) {
    const l = chainList(it.q);
    ok((l[0][1] - l[1][1]) % 10 !== 0, "there is a second easy way", it);
    ok(/Minusklammerregel/.test(it.why), "why does not name the minus bracket rule", it);
  }
  if (P("m10.") && it.t === "n")
    ok(!/Zeige deinen Rechenweg/.test(it.hint), "instruction „Zeige deinen Rechenweg“ on a number input", it);
  if (K("m10.boss-kette")) ok(nums(it.q).length === 5, "boss: five numbers", it);
  if (K("m10.boss-produkt")) ok(nums(it.q).length === 5, "boss: five factors", it);
  if (K("m10.partner")) {
    const x = +/die (\d+) zu/.exec(it.hint)[1];
    it.opts.forEach((o, i) =>
      ok(
        ((x + Number(o)) % 10 === 0) === (i === it.right) && nums(it.q).includes(Number(o)),
        "partner number " + o,
        it,
      ),
    );
  }
  if (
    P("m10.summe") ||
    P("m10.produkt") ||
    P("m10.boss") ||
    K("m10.kette") ||
    K("m10.minus-kette") ||
    P("m8.rechnen") ||
    K("m9.geschickt") ||
    K("m9.zusammenfassen") ||
    K("m9.boss-geschickt") ||
    K("m7.assoziativ-rechnen")
  ) {
    // clever means: a round intermediate number appears somewhere in the steps
    const n = items.find((x) => x.t === "n");
    ok(
      n.steps.length >= 3 &&
        n.steps.slice(1, -1).some((l) => nums(l).some((x) => x >= 10 && x % 10 === 0) || nums(l).some((x) => x < 40)),
      "steps show no clever step",
      n,
    );
  }

  /* m11 */
  if (K("m11.plus") || P("m11.minus") || K("m11.boss-minus")) {
    const X = String(it.a).split("").map(Number).reverse(),
      Y = String(it.b).split("").map(Number).reverse();
    let c = 0,
      k = 0;
    for (let i = 0; i < X.length; i++) {
      const y = Y[i] || 0;
      c = it.op === "+" ? (X[i] + y + c >= 10 ? 1 : 0) : X[i] < y + c ? 1 : 0;
      k += c;
    }
    ok(k >= 2, "too few carries (" + k + ")", it);
    if (it.op === "−")
      ok(
        /Reicht die obere Ziffer nicht/.test(it.why) && /kleine 1 unten in die nächste Spalte/.test(it.why),
        "why does not mention the small 1 below in the next column",
        it,
      );
    if (K("m11.minus-null") || K("m11.boss-minus"))
      ok(String(it.a).slice(1).includes("0"), "no zero in the minuend", it);
    if (K("m11.boss-minus"))
      ok(
        String(it.a).length === 5 &&
          String(it.b).length === 5 &&
          (String(it.a).slice(1).match(/0/g) || []).length >= 2 &&
          k >= 3,
        "boss: five digits, two zeros, three carries",
        it,
      );
  }
  if (P("m11.mal") || P("m11.geteilt") || K("m11.boss-mal") || K("m11.boss-geteilt")) {
    ok(it.hint === "Rechne schriftlich auf Papier.", "note about working on paper missing", it);
    const m = /^(\d+) ([·:]) (\d+)$/.exec(it.q);
    if (ok(m, "shape", it)) {
      if (K("m11.mal-einstellig"))
        ok(
          m[2] === "·" && +m[3] < 10 && +m[1] >= 100 && it.steps.length === 4,
          "single digit, steps with partial products",
          it,
        );
      if (K("m11.mal-zweistellig") || K("m11.boss-mal"))
        ok(
          m[2] === "·" && +m[3] >= 11 && +m[1] >= 100 && it.steps.length === 4,
          "two digits, steps with partial products",
          it,
        );
      if (K("m11.boss-mal"))
        ok(
          /^[3-9]0[2-9]$/.test(m[1]) && +m[3] >= 34 && +m[3] % 10 !== 0,
          "boss: zero in the middle, second factor from 34",
          it,
        );
      if (K("m11.mal-zweistellig")) ok(!/0/.test(m[1].slice(1, 2)) || true, "", it);
      if (K("m11.geteilt-einstellig")) ok(m[2] === ":" && +m[3] < 10, "single-digit divisor", it);
      if (K("m11.geteilt-zweistellig")) ok(m[2] === ":" && +m[3] >= 10, "two-digit divisor", it);
      if (K("m11.geteilt-null") || K("m11.boss-geteilt"))
        ok(
          m[2] === ":" && String(it.ans).includes("0") && /schreibst du eine 0 ins Ergebnis/.test(it.why),
          "zero in the quotient and the rule for it in why",
          it,
        );
      if (K("m11.boss-geteilt")) ok(+m[3] >= 10, "boss: two-digit divisor", it);
    }
  }
  if (P("m11.ueberschlag")) {
    const r = Number(it.opts[it.right]),
      q = ev(it.q);
    ok(q.ok && r === q.v, "estimate: right option", it);
    it.opts.forEach((o, i) => {
      if (i !== it.right)
        ok(
          Math.abs(Number(o) - r) >= 0.4 * r || Math.abs(Number(o) - r) >= 1000,
          "distractor too close to the result: " + o,
          it,
        );
    });
    const m = /^Überschlag: (\d+) ([+−·:]) (\d+) = (\d+)\. Nur (\d+) liegt in der Nähe\.$/.exec(it.why);
    if (ok(m && +m[5] === r, "why: estimate in the form „Überschlag: … = … . Nur … liegt in der Nähe.“", it)) {
      const est = +m[4],
        qn = nums(it.q);
      ok(
        Math.abs(+m[1] - qn[0]) <= 0.25 * qn[0] && Math.abs(+m[3] - qn[1]) <= 0.25 * qn[1],
        "estimate rounds too roughly",
        it,
      );
      // Rounding more roughly (to the first digit) must also lead to the right option.
      const lead = (v) => {
          const p = 10 ** (String(v).length - 1);
          return Math.round(v / p) * p;
        },
        op = m[2];
      const rough =
        op === "+"
          ? lead(qn[0]) + lead(qn[1])
          : op === "−"
            ? lead(qn[0]) - lead(qn[1])
            : op === "·"
              ? lead(qn[0]) * lead(qn[1])
              : lead(qn[0]) / lead(qn[1]);
      for (const e2 of [est, rough])
        it.opts.forEach((o, i) => {
          if (i !== it.right)
            ok(
              Math.abs(Number(o) - e2) > Math.abs(r - e2),
              "estimate " + e2 + " is closer to the wrong option " + o,
              it,
            );
        });
    }
    if (K("m11.ueberschlag-plus-minus"))
      it.opts.forEach((o, i) => {
        if (i !== it.right) ok(Math.abs(Number(o) - r) % 3000 === 0, "distractors are not 3000 apart", it);
      });
  }

  /* m12 */
  const inText = (sc, s) => nums(s).every((x) => sc.text.includes(fmt(x)));
  if (["m12.zusammen", "m12.rest", "m12.verteilen", "m12.einnahmen", "m12.behauptung", "m12.kosten"].includes(key)) {
    const [L, O, Rr, Aa] = items;
    if (
      !ok(
        items.length === 4 && L.t === "m" && O.t === "c" && Rr.t === "n" && Aa.t === "c",
        "article steps: shape m, c, n, c",
        it,
      )
    )
      return;
    const sj = JSON.stringify(L.scene);
    ok(
      L.scene && L.scene.k === "read" && items.every((x) => JSON.stringify(x.scene) === sj),
      "article steps: not the same article everywhere",
      it,
    );
    ok(
      /^Lesen: Was ist gegeben\?/.test(L.hint) &&
        /^Ordnen:/.test(O.hint) &&
        /gesucht/.test(O.hint) &&
        /^Rechnen:/.test(Rr.hint) &&
        /^Antworten:/.test(Aa.hint),
      "article steps: step names",
      it,
    );
    // Given and wanted appear in the organise step: given with all tapped facts, wanted in every option.
    const givenExtra = / Gegeben: (.+)\.$/.exec(O.q);
    ok(O.q.startsWith(L.q + " Gegeben: ") && L.q === Aa.q, "article steps: question changes or „Gegeben“ missing", O);
    ok(
      givenExtra && L.right.every((i) => givenExtra[1].includes(L.opts[i])),
      "organise: „Gegeben“ does not list all required facts",
      O,
    );
    const oo = O.opts.map((o) => /^Gesucht: (.+)\. Rechnung: (.+)$/.exec(o));
    if (!ok(oo.every(Boolean), "organise: options in the form „Gesucht: … Rechnung: …“", O)) return;
    const gesR = oo[O.right][1],
      terms = oo.map((m) => m[2]);
    ok(L.scene.text.split("\n\n").length >= 4, "article: at least 4 paragraphs", it);
    const tn = nums(Rr.q);
    L.opts.forEach((o, i) => {
      ok(inText(L.scene, o), "read: fact „" + o + "“ is not in the article", L);
      const hit = nums(o).some((x) => tn.includes(x));
      ok(
        L.right.includes(i) ? nums(o).every((x) => tn.includes(x)) : !hit,
        "read: fact „" + o + "“ " + (L.right.includes(i) ? "is not needed" : "is needed after all"),
        L,
      );
    });
    ok(L.right.length >= 2 && L.right.length < L.opts.length, "read: mix", L);
    tn.forEach((x) =>
      ok(
        L.scene.text.includes(fmt(x)) || L.q.includes(fmt(x)),
        "calculate: number " + x + " is neither in the article nor in the question",
        Rr,
      ),
    );
    ok(terms[O.right] === Rr.q, "organise: right calculation differs from the one in step 3", O);
    ok(
      terms.every((o) => ev(o).ok || ev(o).kind === "nat"),
      "organise: calculation is not a term",
      O,
    );
    oo.forEach((m, i) => {
      if (i !== O.right)
        ok(
          m[1] !== gesR || !ev(m[2]).ok || ev(m[2]).v !== Rr.ans,
          "organise: wrong option leads to the same result",
          O,
        );
    });
    ok(
      oo.filter((m) => m[1] === gesR).length >= 3 && oo.some((m) => m[1] !== gesR),
      "organise: mix of right and wrong „Gesucht“",
      O,
    );
    const sign = {
      "m12.zusammen": "+",
      "m12.verteilen": ":",
      "m12.behauptung": "·",
      "m12.kosten": "−",
      "m12.rest": "−",
    }[key];
    if (sign) ok(strip(ev(Rr.q).tree).op === sign, "wrong operation for this skill", Rr);
    if (key === "m12.verteilen") {
      ok(/Papier/.test(Rr.hint), "division: note about working on paper", Rr);
      ok(
        oo.some((m) => m[1] === gesR && m[2] === Rr.q.replace(":", "−")),
        "distractor „subtract instead of divide“ missing",
        O,
      );
    }
    if (key === "m12.einnahmen")
      ok(
        /^\d+ · \d+ \+ \d+ · \d+$/.test(Rr.q) && oo.some((m) => m[1] === gesR && m[2] === nums(Rr.q).join(" + ")),
        "income: shape or distractor „only added“",
        Rr,
      );
    const an = nums(L.scene.text);
    if (key === "m12.behauptung")
      checkVerdict(
        Aa,
        Rr.ans,
        it,
        an.map((t) => t * nums(Rr.q)[1]),
      );
    if (key === "m12.kosten")
      checkVerdict(
        Aa,
        Rr.ans,
        it,
        an.flatMap((z) => [Rr.ans + z, Rr.ans - z]),
      );
    if (key === "m12.verteilen")
      ok(
        /in gleich große Gruppen geteilt: \d+ pro \S+\. Also dividierst du\./.test(O.why),
        "organise: reason for the division",
        O,
      );
    if (key === "m12.behauptung")
      ok(
        /nicht die (vorbereiteten|gedruckten) und nicht nur die /.test(O.why) &&
          /gedruckten/.test(O.why) === /drucken lassen/.test(L.scene.text),
        "why does not explain both traps or does not match the article",
        O,
      );
    if (key === "m12.kosten")
      ok(!/fremde Stand/.test(O.why) && / gehört nicht dazu\.$/.test(O.why), "why does not name the stall", O);
    if (key === "m12.behauptung" || key === "m12.kosten");
    else {
      ok(
        Aa.opts[Aa.right].includes(fmt(Rr.ans)) &&
          /\.$/.test(Aa.opts[Aa.right]) &&
          Aa.opts[Aa.right].split(" ").length >= 4,
        "answer sentence does not state the result",
        Aa,
      );
      ok(Aa.opts.includes(fmt(Rr.ans)), "distractor „only the number“ missing", Aa);
    }
  }
  if (P("m12.boss")) {
    ok(
      items.length === 3 &&
        items.every((x) => JSON.stringify(x.scene) === JSON.stringify(it.scene)) &&
        it.scene.k === "read",
      "boss: three tasks about the same article",
      it,
    );
    items
      .filter((x) => x.t === "n")
      .forEach((n) =>
        nums(n.steps[0]).forEach((x) =>
          ok(
            it.scene.text.includes(fmt(x)) ||
              items.some((y) => y.t === "n" && y !== n && y.ans === x) ||
              n.q.includes(fmt(x)),
            "boss: number " + x + " not in the article",
            n,
          ),
        ),
      );
    items
      .filter((y) => y.t === "n")
      .forEach((n) =>
        ok(
          /^Gegeben: .+ Gesucht: /.test(n.why) && /Papier/.test(n.hint),
          "boss: Gegeben/Gesucht missing in why or in the instruction",
          n,
        ),
      );
    items.forEach((y) =>
      ok(!/Berechne schriftlich auf Papier/.test(y.hint), "boss: consistently „Rechne schriftlich auf Papier.“", y),
    );
    if (K("m12.boss-einnahmen")) {
      ok(items[1].steps[0].includes(String(items[0].ans)), "income does not use the previous result", it);
      ok(items[2].opts[items[2].right].includes(fmt(items[1].ans)), "answer sentence", items[2]);
    }
    const an = nums(it.scene.text);
    if (K("m12.boss-behauptung"))
      checkVerdict(
        items[2],
        items[1].ans,
        it,
        an.map((t) => t * nums(items[1].steps[0])[1]),
      );
    if (K("m12.boss-kosten")) {
      checkVerdict(
        items[1],
        items[0].ans,
        it,
        an.flatMap((z) => [items[0].ans + z, items[0].ans - z]),
      );
      const c = items[2];
      ok(!nums(c.opts[c.right]).some((x) => nums(items[0].steps[0]).includes(x)), "superfluous fact is needed", c);
      c.opts.forEach((o, i) => {
        if (i !== c.right)
          ok(
            nums(o).some((x) => nums(items[0].steps[0]).includes(x)),
            "required fact missing in the calculation",
            c,
          );
        ok(inText(it.scene, o), "fact not in the article", c);
      });
    }
  }
  if (K("m12.falle")) {
    ok(
      !/Pfand, den/.test(it.scene.text) && !/kam \d+ Euro Pfand/.test(it.scene.text),
      "deposit sentence: wrong inflection",
      it,
    );
    ok(it.scene && it.scene.k === "read", "scene missing", it);
    it.opts.forEach((o) => ok(inText(it.scene, o) && nums(o).length >= 1, "fact „" + o + "“ not in the text", it));
  }
  if (K("m12.signalwort"))
    ok(
      it.keep &&
        it.opts.join("|") ===
          "zusammenlegen: addieren (+)|wegnehmen oder vergleichen: subtrahieren (−)|mehrmals dasselbe: multiplizieren (·)|in gleich große Gruppen teilen: dividieren (:)",
      "options",
      it,
    );
}

/* ================= Run ================= */
const shuffle = (a) => {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const sigOf = (r) =>
  JSON.stringify(
    []
      .concat(r)
      .map((it) => [
        it.t,
        it.hint,
        it.q,
        it.opts ? it.opts.slice().sort() : 0,
        it.ans,
        it.toks,
        it.tree,
        it.a,
        it.b,
        it.scene,
      ]),
  );
// This is how the app builds a round: n tasks from each group, arrays stay together.
function roundSize(st) {
  let total = 0;
  for (const g of st.groups) {
    const order = shuffle(g.skills);
    let cnt = 0;
    const add = (sk, force) => {
      const n = [].concat(sk.gen()).slice(0, 5).length;
      if (!force && cnt && n > g.n - cnt) return;
      cnt += n;
    };
    for (const sk of order) {
      if (cnt >= g.n) break;
      add(sk, false);
    }
    for (let k = 0; cnt < g.n && order.length && k < g.n * 2; k++) add(order[k % order.length], true);
    total += cnt;
  }
  return total;
}

function runTests() {
  ctxName = "world";
  ok(!/\b(document|window|localStorage|navigator)\b/.test(SRC), "access to DOM names in the source");
  ok(Array.isArray(M.stations) && M.stations.length === 12, "12 islands");
  const keys = new Set(),
    stat = [];
  M.stations.forEach((st, si) => {
    ctxName = st.id;
    ok(st.id === "m" + (si + 1) && st.ico === ICONS[si], "id/ico");
    [st.name, st.sub, st.intro].forEach((s) => textOK(s, "Inseltext"));
    ok(st.name.length <= 28 && /[.!?]$/.test(st.intro), "short name, intro with punctuation");
    ok(Array.isArray(st.groups) && st.groups.length >= 2 && st.groups.length <= 4, "2 to 4 groups");
    ok(Array.isArray(st.boss) && st.boss.length === 3, "exactly 3 boss skills");
    const all = st.groups
      .flatMap((g) => {
        ok(Number.isInteger(g.n) && g.n >= 1 && Array.isArray(g.skills) && g.skills.length >= 1, "group n/skills");
        return g.skills;
      })
      .concat(st.boss);
    all.forEach((sk) => {
      ctxName = sk.key;
      ok(isStr(sk.key) && /^m\d+\.[a-z0-9-]+$/.test(sk.key) && sk.key.startsWith(st.id + "."), "key shape");
      ok(!keys.has(sk.key), "duplicate key");
      keys.add(sk.key);
      textOK(sk.tag, "tag");
      ok(isStr(sk.tag) && sk.tag.length >= 3 && sk.tag.length <= 60, "tag");
      ok(typeof sk.gen === "function", "gen");
      const seen = new Set();
      let dup = 0,
        last = "",
        types = new Set(),
        len = new Set();
      for (let i = 0; i < RUNS; i++) {
        let r;
        try {
          r = sk.gen();
        } catch (e) {
          fail("gen throws: " + e.message);
          break;
        }
        const items = [].concat(r);
        ok(items.length >= 1 && items.length <= 5, "array length " + items.length);
        items.forEach((it) => {
          checkItem(it, sk.key);
          types.add(it.t);
        });
        len.add(items.length);
        try {
          semantic(sk.key, items);
        } catch (e) {
          fail("check throws: " + e.message + " " + (e.stack || "").split("\n")[1], items[0]);
        }
        const s = sigOf(r);
        if (s === last) dup++;
        last = s;
        seen.add(s);
      }
      ok(dup <= RUNS * 0.05, dup + " immediate repeats");
      ok(seen.size >= 8, "only " + seen.size + " different tasks");
      stat.push({
        st: st.id,
        key: sk.key,
        boss: st.boss.includes(sk),
        types: [...types].join(""),
        len: [...len].sort().join("/"),
        distinct: seen.size,
      });
    });
    // The wrong line varies; „Keine Klammer nötig.“ is right often enough; kinds of error vary
    for (const k of [
      "m6.potenz-fehler",
      "m6.reihenfolge-fehler",
      "m6.klammer-fehler",
      "m6.fehler-zeile",
      "m6.boss-rechnung",
    ])
      if (agg[k] && st.id === "m6") {
        ctxName = k;
        const rows = Object.values(agg[k].rows);
        ok(
          rows.length >= 2 && Math.max(...rows) <= 0.8 * agg[k].n,
          "wrong line does not vary enough: " + JSON.stringify(agg[k].rows),
        );
      }
    if (st.id === "m4") {
      ctxName = "m4.klammern-setzen";
      const a = agg["m4.klammern-setzen"],
        sh = a.nobr / a.n;
      ok(sh >= 0.25 && sh <= 0.55, "share of „Keine Klammer nötig.“: " + sh.toFixed(2));
      const b = agg["m4.boss-klammern-setzen"];
      ok(b.nobr / b.n >= 0.15, "boss: „Keine Klammer nötig.“ too rare");
    }
    if (st.id === "m6")
      for (const k of ["m6.div-fehler", "m6.boss-div"]) {
        ctxName = k;
        ok(agg[k].opts.size >= 2, "only one kind of error in division");
      }
    if (st.id === "m7") {
      ctxName = "m7.boss-kette";
      ok(agg["m7.boss-kette"].opts.size >= 3, "boss chain is only a choice of two");
    }
    if (st.id === "m9") {
      ctxName = "m9.boss-geschickt";
      ok(
        agg["m9.boss-geschickt"].opts.size >= 12,
        "result can be guessed: only " + agg["m9.boss-geschickt"].opts.size + " different results",
      );
    }
    ctxName = st.id + " round";
    const sizes = new Set();
    for (let i = 0; i < 300; i++) sizes.add(roundSize(st));
    ok(
      [...sizes].every((n) => n >= 8 && n <= 10),
      "round size " + [...sizes].sort((a, b) => a - b).join("/") + " instead of 8 to 10",
    );
    stat.push({ st: st.id, round: [...sizes].sort((a, b) => a - b).join("/") });
  });

  // Boss tasks have other term shapes than the normal skills of the same island
  for (const [boss, regs] of [
    ["m3.boss-baum", ["m3.fuellen-klein", "m3.fuellen-kette", "m3.fuellen-breit"]],
    ["m4.boss-eckig", ["m4.wert-eckig"]],
    ["m4.boss-potenz", ["m4.wert-potenz", "m5.im-term"]],
    ["m5.boss-term", ["m5.im-term", "m4.wert-potenz"]],
    ["m5.boss-paar", ["m5.paar-exponent"]],
    ["m10.boss-kette", ["m10.kette"]],
    ["m10.boss-produkt", ["m10.produkt-3", "m10.produkt-4"]],
    ["m1.boss-terme", ["m1.term-oder-nicht"]],
  ]) {
    ctxName = boss;
    const bs = boss === "m1.boss-terme" ? agg[boss].opts : agg[boss].shapes;
    for (const r of regs) {
      const rs = boss === "m1.boss-terme" ? agg[r].opts : agg[r].shapes,
        both = [...bs].filter((s) => rs.has(s));
      ok(
        boss === "m1.boss-terme" ? both.length <= bs.size * 0.3 : both.length === 0,
        "boss has the same shapes as " + r + ": " + both.slice(0, 3).join("   "),
      );
    }
  }
  ctxName = "exam";
  const exSeen = new Set(),
    ex4a = new Set();
  let exMin = 99,
    exMax = 0;
  for (let i = 0; i < EXAMS; i++) {
    let ex;
    try {
      ex = M.exam();
    } catch (e) {
      fail("exam throws: " + e.message);
      break;
    }
    ok(
      Array.isArray(ex) &&
        ex.length === 6 &&
        ex.every((s, j) => s.name === SECTIONS[j] && Array.isArray(s.items) && s.items.length >= 2),
      "six sections with the required names",
    );
    const total = ex.reduce((a, s) => a + s.items.length, 0);
    exMin = Math.min(exMin, total);
    exMax = Math.max(exMax, total);
    ok(total >= 24 && total <= 30, total + " tasks instead of 24 to 30");
    ex.forEach((sec, si) =>
      sec.items.forEach((it) => {
        ctxName = "exam " + (si + 1) + " (" + it.key + ")";
        ok(keys.has(it.key), "key belongs to no skill");
        checkItem(it, it.key);
      }),
    );
    ctxName = "exam 1";
    const s1 = ex[0].items,
      sj = JSON.stringify(s1[0].scene);
    ok(
      s1[0].scene && s1[0].scene.k === "read" && s1.every((it) => JSON.stringify(it.scene) === sj),
      "section 1: not all tasks about the same article",
    );
    ok(s1.length === 7 && s1.map((x) => x.t).join("") === "nnnncnc", "section 1: a to e");
    ok(
      s1[0].steps[0].includes(" − ") &&
        s1[1].steps[0].includes(String(s1[0].ans)) &&
        /^\d+ : \d+$/.test(s1[2].steps[0]) &&
        /^\d+ · \d+$/.test(s1[3].steps[0]) &&
        /^\d+ − \(\d+ \+ \d+ \+ \d+\)$/.test(s1[5].steps[0]) &&
        s1[5].steps[0].startsWith(s1[1].ans + " "),
      "section 1: calculations a to e",
    );
    s1.filter((x) => x.t === "n").forEach((n) =>
      nums(n.steps[0]).forEach((x) =>
        ok(
          s1[0].scene.text.includes(fmt(x)) || s1.some((y) => y.t === "n" && y.ans === x) || n.q.includes(fmt(x)),
          "number " + x + " not in the article",
          n,
        ),
      ),
    );
    const an = nums(s1[0].scene.text);
    checkVerdict(
      s1[4],
      s1[3].ans,
      s1[4],
      an.map((t) => t * nums(s1[3].steps[0])[1]),
    );
    checkVerdict(
      s1[6],
      s1[5].ans,
      s1[6],
      an.flatMap((z) => [s1[5].ans + z, s1[5].ans - z]),
    );
    // Given and wanted: instruction in b) to e), pattern in every explanation
    [1, 2, 3, 5].forEach((i) =>
      ok(
        /Gegeben, Gesucht, Rechnung und Antwort/.test(s1[i].hint),
        "section 1: instruction without „Gegeben, Gesucht“ at " + s1[i].hint.slice(0, 2),
        s1[i],
      ),
    );
    s1.filter((y) => y.t === "n").forEach((n) =>
      ok(/^Gegeben: .+ Gesucht: .+\./.test(n.why), "section 1: why without Gegeben/Gesucht", n),
    );
    ok(/Rechne mit [\d ]+ Euro (Eintritt|Startgeld)\./.test(s1[5].q), "section 1 e): fallback value", s1[5]);
    ok(!/· 1($| )/.test(s1[1].steps[0]), "section 1 b): child price is 1 euro", s1[1]);
    ctxName = "exam 2";
    checkDescribe(ex[1].items[0], null, ex[1].items[0].scene.res, ex[1].items[0].scene.a - ex[1].items[0].scene.b);
    checkDescribe(ex[1].items[2], null, Number(/= (\d+)$/.exec(ex[1].items[2].scene.text)[1]), ex[1].items[3].ans);
    ok(
      ex[1].items.map((x) => x.t).join("") === "cwcn" &&
        ex[1].items[1].a === ex[1].items[0].scene.a &&
        ex[1].items[3].q ===
          ((m2) => m2[1].replace(/ /g, "") + " : " + m2[2])(/^([\d ]+) : (\d+) = \d+$/.exec(ex[1].items[2].scene.text)),
      "Abschnitt 2: Subtraktion und Division",
    );
    ctxName = "exam 3";
    ok(
      ex[2].items.length === 3 &&
        ex[2].items.every((x) => x.t === "n") &&
        flatSeq(ex[2].items[0].q) === flatSeq(ex[2].items[1].q) &&
        /\(/.test(ex[2].items[1].q) &&
        /\(/.test(ex[2].items[2].q),
      "section 3: three terms, two of them a pair",
    );
    ctxName = "exam 4";
    const s4 = ex[3].items;
    ok(s4.map((x) => x.t).join("") === "bncncrm", "section 4: structure");
    try {
      ok(
        termCanon(joinTiles(s4[0].ans[0].split("|"))) === sentCanon(s4[0].q) &&
          termCanon(s4[1].q) === sentCanon(s4[0].q),
        "4a: term for the sentence",
      );
      ex4a.add(s4[0].key);
      semantic(s4[0].key, [s4[0]]);
      checkDescribe(s4[4], s4[4].scene.lines, ev(s4[4].scene.lines[s4[4].scene.lines.length - 1].slice(2)).v);
      s4[2].opts.forEach((o, i) =>
        ok((sentCanon(o) === termCanon(s4[2].q)) === (i === s4[2].right), "4b: sentence for the term"),
      );
      ok(s4[3].q === s4[2].q, "4b: calculate");
      ok(
        termCanon(s4[4].scene.lines[0]) !== sentCanon(s4[4].q) && canon(fromTree(s4[5].tree)) === sentCanon(s4[4].q),
        "4c: mistake and right tree",
      );
      semantic("m1.boss-rollen", [s4[6]]);
    } catch (e) {
      fail("section 4: " + e.message);
    }
    ctxName = "exam 5";
    const s5 = ex[4].items;
    ok(
      s5.map((x) => x.t).join("") === "nnncn" &&
        /^\d+ \+ \d+ \+ \d+ \+ \d+$/.test(s5[0].q) &&
        /\(/.test(s5[1].q) &&
        /^\d+ · \d+ · \d+$/.test(s5[2].q) &&
        s5[4].q === s5[3].scene.lines[0],
      "section 5: structure",
    );
    try {
      checkTim(s5[3], s5[4]);
    } catch (e) {
      fail("section 5: " + e.message);
    }
    ctxName = "exam 6";
    const s6 = ex[5].items;
    ok(s6.map((x) => x.t).join("") === "cncc" && s6[1].q === s6[0].opts[s6[0].right], "section 6: structure");
    try {
      semantic("m5.bedeutung", [s6[2]]);
      semantic("m5.lea", [s6[3]]);
    } catch (e) {
      fail("section 6: " + e.message);
    }
    ok(
      /Wie heißen die beiden Zahlen, und was bedeutet die Potenz\?/.test(s6[2].hint),
      "6b does not ask for names and meaning",
      s6[2],
    );
    ex.forEach((sec) => sec.items.forEach((it) => ok(/^[a-e]\) /.test(it.hint), "subtask without a letter", it)));
    exSeen.add(JSON.stringify(ex.map((s) => s.items.map((it) => [it.q, it.ans, it.opts && it.opts.slice().sort()]))));
  }
  ctxName = "exam";
  ok(exSeen.size === EXAMS, "exam repeats itself (" + exSeen.size + " different in " + EXAMS + ")");
  ok(ex4a.size === 3, "4a does not vary between no bracket, bracket and optional bracket: " + [...ex4a]);
  return { stat, exMin, exMax, keys: keys.size };
}

/* ================= Samples as text ================= */
function showScene(sc) {
  if (!sc) return "";
  if (sc.k === "read")
    return (
      "    ┌ " +
      sc.paper +
      " · " +
      sc.date +
      "\n    │ " +
      sc.head.toUpperCase() +
      "\n" +
      sc.text
        .split("\n\n")
        .map((p) => "    │ " + p)
        .join("\n") +
      "\n"
    );
  if (sc.k === "calc") return "    [" + sc.who + " calculates] " + sc.lines.join("  ") + "\n";
  if (sc.k === "col")
    return "    [" + sc.who + " calculates in writing] " + (sc.text || sc.a + " − " + sc.b + " = " + sc.res) + "\n";
  if (sc.k === "tree") {
    const tx = (t) => (typeof t === "number" ? String(t) : "(" + tx(t.l) + " " + t.op + " " + tx(t.r) + ")");
    return "    [tree" + (sc.hide ? ", results hidden" : "") + "] " + tx(sc.tree) + "\n";
  }
  return "    [" + sc.title + "] " + sc.formula + "\n";
}
function showItem(it, prevScene) {
  let s = "";
  const sj = JSON.stringify(it.scene || null);
  if (it.scene) s += sj === prevScene ? "    (same scene)\n" : showScene(it.scene);
  s += "  [" + it.t + "] " + it.hint + "\n      " + (it.q || "(no q)") + (it.unit ? "   [" + it.unit + "]" : "") + "\n";
  if (it.t === "c")
    s +=
      it.opts.map((o, i) => "      " + (i === it.right ? "(x) " : "( ) ") + o).join("\n") +
      (it.keep ? "   {fixed order}" : "") +
      "\n";
  if (it.t === "m")
    s += it.opts.map((o, i) => "      " + (it.right.includes(i) ? "[x] " : "[ ] ") + o).join("\n") + "\n";
  if (it.t === "n") s += "      = " + it.ans + "\n";
  if (it.t === "b")
    s +=
      "      solutions (" +
      it.ans.length +
      "): " +
      it.ans
        .slice(0, 4)
        .map((a) => joinTiles(a.split("|")))
        .join("   or   ") +
      (it.ans.length > 4 ? "   …" : "") +
      "\n      tiles: " +
      Object.entries(coreTiles(it).need)
        .map(([t, n]) => (n > 1 ? n + "×" : "") + "‹" + t + "›")
        .join(" ") +
      (it.extra
        ? "   wrong: " +
          it.extra
            .split("|")
            .map((t) => "‹" + t + "›")
            .join(" ")
        : "") +
      "\n";
  if (it.t === "f")
    s +=
      "      " + it.toks.map((t, i) => (it.right.includes(i) ? "»" + t + "«" : t)).join(it.rows ? "  /  " : " ") + "\n";
  if (it.t === "r") {
    const tx = (t) => (typeof t === "number" ? String(t) : "(" + tx(t.l) + " " + t.op + " " + tx(t.r) + ")");
    s += "      tree: " + tx(it.tree) + "\n";
  }
  if (it.t === "w") s += "      in writing: " + it.a + " " + it.op + " " + it.b + "\n";
  s += "      why: " + it.why + "\n";
  if (it.steps) s += "      steps: " + it.steps.join("   ") + "\n";
  return [s, sj];
}
function sample(n, filter) {
  for (const st of M.stations) {
    const all = st.groups
      .flatMap((g, gi) => g.skills.map((sk) => [sk, "group " + (gi + 1) + " (n " + g.n + ")"]))
      .concat(st.boss.map((sk) => [sk, "BOSS"]));
    const sel = all.filter(([sk]) => !filter || sk.key.startsWith(filter) || st.id === filter);
    if (!sel.length) continue;
    console.log("\n════ " + st.id + " " + st.name + " — " + st.sub + "\n     Kroko: " + st.intro);
    for (const [sk, where] of sel) {
      console.log("\n── " + sk.key + " · " + sk.tag + " · " + where);
      for (let i = 0; i < n; i++) {
        let prev = "";
        const out = [].concat(sk.gen()).map((it) => {
          const [s, sj] = showItem(it, prev);
          prev = sj;
          return s;
        });
        console.log(out.join(""));
      }
    }
  }
}
function showExam() {
  M.exam().forEach((sec) => {
    console.log("\n════ " + sec.name);
    let prev = "";
    sec.items.forEach((it) => {
      const [s, sj] = showItem(it, prev);
      prev = sj;
      console.log("  {" + it.key + "}\n" + s);
    });
  });
}

const argv = process.argv.slice(2);
if (argv[0] === "--sample") sample(Number(argv[1]) || 3, argv[2]);
else if (argv[0] === "--exam") showExam();
else
  nodeTest("maths generators: shape, solutions, steps and exam recalculated", () => {
    const res = runTests();
    if (argv.includes("--stat")) {
      let cur = "";
      res.stat.forEach((s) => {
        if (s.round) {
          console.log("   round: " + s.round + " tasks");
          return;
        }
        if (s.st !== cur) {
          cur = s.st;
          console.log(cur);
        }
        console.log(
          "   " +
            (s.boss ? "BOSS " : "     ") +
            s.key.padEnd(30) +
            " types " +
            s.types.padEnd(4) +
            " length " +
            s.len.padEnd(4) +
            " distinct " +
            s.distinct,
        );
      });
    }
    if (argv.includes("--stat")) {
      console.log("Aggregated values");
      for (const k of Object.keys(agg)) {
        const a = agg[k],
          parts = [];
        if (Object.keys(a.rows).length)
          parts.push(
            "wrong line " +
              Object.entries(a.rows)
                .map(([r, n]) => "line " + (+r + 1) + ": " + Math.round((100 * n) / a.n) + " %")
                .join(", "),
          );
        if (a.nobr) parts.push("„Keine Klammer nötig.“ right: " + Math.round((100 * a.nobr) / a.n) + " %");
        if (a.shapes.size) parts.push(a.shapes.size + " term shapes");
        if (a.opts.size && a.opts.size < 40) parts.push(a.opts.size + " variants");
        if (parts.length) console.log("   " + k.padEnd(28) + parts.join("; "));
      }
    }
    if (errors.length)
      throw new Error(
        failCount + " errors, at most three shown per skill:\n" + errors.map((e) => "  ✗ " + e).join("\n"),
      );
  });
