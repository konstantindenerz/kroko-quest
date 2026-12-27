/* Maths, world 1: laws of arithmetic and word problems. Generators and world structure, no DOM. Randomness only through Math.random().
   All solutions are computed. All places, people and newspaper articles are invented. Player texts are German, code is English. */
import { grade } from "./kit.js";

/* ================= Randomness and small helpers ================= */
function ri(a, b) {
  return a + Math.floor(Math.random() * (b - a + 1));
}
function pick(a) {
  return a[Math.floor(Math.random() * a.length)];
}
function chance(p) {
  return Math.random() < p;
}
function shuffle(a) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const h = a[i];
    a[i] = a[j];
    a[j] = h;
  }
  return a;
}
function sample(a, k) {
  return shuffle(a).slice(0, k);
}
function uniq(a) {
  return a.filter(function (x, i) {
    return a.indexOf(x) === i;
  });
}
function tryN(n, fn) {
  for (let i = 0; i < n; i++) {
    const r = fn();
    if (r) return r;
  }
  return null;
}
function mk(fn) {
  for (let i = 0; i < 5000; i++) {
    const r = fn();
    if (r) return r;
  }
  throw new Error("generator found no task");
}
/* Thousands separated by a space, for sentences and articles. */
function fmt(n) {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}
function divs(n, lo, hi) {
  const o = [];
  for (let d = lo; d <= hi; d++) if (n % d === 0) o.push(d);
  return o;
}
function round10(n) {
  return n % 10 === 0;
}
const SUP = "⁰¹²³⁴⁵⁶⁷⁸⁹";
const KIDS = [
  "Tom",
  "Lina",
  "Mia",
  "Ben",
  "Lea",
  "Jan",
  "Tim",
  "Nele",
  "Paul",
  "Emma",
  "Finn",
  "Ida",
  "Max",
  "Lotta",
  "Noah",
  "Clara",
];
function kid() {
  return pick(KIDS);
}

/* ================= Terms as trees ================= */
/* Number or {op, l, r}. op: + − · : and ^ (r is then the exponent). {par: x} is a bracket that is not required. */
function A(l, r) {
  return { op: "+", l: l, r: r };
}
function S(l, r) {
  return { op: "−", l: l, r: r };
}
function M(l, r) {
  return { op: "·", l: l, r: r };
}
function D(l, r) {
  return { op: ":", l: l, r: r };
}
function P(l, e) {
  return { op: "^", l: l, r: e };
}
function K(x) {
  return { par: x };
}
function O(op, l, r) {
  return { op: op, l: l, r: r };
}
function isNum(x) {
  return typeof x === "number";
}
function prec(op) {
  return op === "+" || op === "−" ? 1 : op === "^" ? 3 : 2;
}

function emit(x, out, d) {
  if (isNum(x)) {
    out.push({ s: String(x) });
    return;
  }
  if (x.par !== undefined) {
    if (isNum(x.par)) emit(x.par, out, d);
    else wrap(x.par, out, d, "", null);
    return;
  }
  if (x.op === "^") {
    if (isNum(x.l)) out.push({ s: x.l + SUP[x.r], n: x, d: d });
    else wrap(x.l.par !== undefined ? x.l.par : x.l, out, d, SUP[x.r], x);
    return;
  }
  const p = prec(x.op);
  sub(x.l, p, false, out, d);
  out.push({ s: x.op, n: x, d: d });
  sub(x.r, p, true, out, d);
}
function sub(c, p, right, out, d) {
  if (isNum(c) || c.par !== undefined || c.op === "^") {
    emit(c, out, d);
    return;
  }
  const cp = prec(c.op);
  if (cp < p || (cp === p && right)) wrap(c, out, d, "", null);
  else emit(c, out, d);
}
function wrap(inner, out, d, suf, pn) {
  const tmp = [];
  emit(inner, tmp, d + 1);
  /* A square bracket stays square until it has been worked out. */
  const sq =
    inner.sq === true ||
    tmp.some(function (t) {
      return t.s === "(";
    });
  if (sq) inner.sq = true;
  out.push({ s: sq ? "[" : "(" });
  tmp.forEach(function (t) {
    out.push(t);
  });
  const t = { s: (sq ? "]" : ")") + suf };
  if (pn) {
    t.n = pn;
    t.d = d;
  }
  out.push(t);
}
/* g is the number of the bracket a piece belongs to (0 = outside). */
function toks(x) {
  const o = [],
    st = [0];
  let id = 0;
  emit(x, o, 0);
  o.forEach(function (t) {
    if (/^[(\[]$/.test(t.s)) st.push(++id);
    else if (/^[)\]]/.test(t.s)) st.pop();
    t.g = st[st.length - 1];
  });
  return o;
}
function joinToks(ts) {
  let s = "";
  ts.forEach(function (t, i) {
    if (i && !/^[(\[]$/.test(ts[i - 1].s) && !/^[)\]]/.test(t.s)) s += " ";
    s += t.s;
  });
  return s;
}
function str(x) {
  return joinToks(toks(x));
}
function tiles(x) {
  return toks(x)
    .map(function (t) {
      return t.s;
    })
    .join("|");
}

const BAD = new Error("not a natural number");
function val(x) {
  if (isNum(x)) return x;
  if (x.par !== undefined) return val(x.par);
  const a = val(x.l),
    b = x.op === "^" ? x.r : val(x.r);
  let v;
  if (x.op === "+") v = a + b;
  else if (x.op === "−") v = a - b;
  else if (x.op === "·") v = a * b;
  else if (x.op === ":") {
    if (b === 0 || a % b !== 0) throw BAD;
    v = a / b;
  } else v = Math.pow(a, b);
  if (v < 0) throw BAD;
  return v;
}
function ok(x) {
  try {
    val(x);
    return true;
  } catch (e) {
    return false;
  }
}
function valOr(x) {
  try {
    return val(x);
  } catch (e) {
    return -1;
  }
}

function plain(c) {
  return isNum(c) || (c.par !== undefined && isNum(c.par));
}
function isLeafOp(n) {
  return n.op === "^" ? plain(n.l) : plain(n.l) && plain(n.r);
}
/* The next step according to the rules: brackets, powers, multiplication and division first, left to right. */
function nextTok(x) {
  const c = toks(x).filter(function (t) {
    return t.n && isLeafOp(t.n);
  });
  const maxD = Math.max.apply(
    null,
    c.map(function (t) {
      return t.d;
    }),
  );
  const deep = c.filter(function (t) {
      return t.d === maxD;
    }),
    g = deep[0].g;
  let best = null;
  deep.forEach(function (t) {
    if (t.g === g && (!best || prec(t.n.op) > prec(best.n.op))) best = t;
  });
  return best;
}
function reduce(x, targets) {
  if (targets.indexOf(x) >= 0) return val(x);
  if (isNum(x)) return x;
  if (x.par !== undefined) {
    const r = reduce(x.par, targets);
    return isNum(r) ? r : { par: r, sq: x.sq };
  }
  if (x.op === "^") return { op: "^", l: reduce(x.l, targets), r: x.r, sq: x.sq };
  return { op: x.op, l: reduce(x.l, targets), r: reduce(x.r, targets), sq: x.sq };
}
/* One step. Independent parts of the same precedence are worked out on the same line. */
function stepOnce(x) {
  const best = nextTok(x);
  const all = toks(x).filter(function (t) {
    return t.n && isLeafOp(t.n) && t.d === best.d && prec(t.n.op) === prec(best.n.op);
  });
  return reduce(
    x,
    all.map(function (t) {
      return t.n;
    }),
  );
}
/* The calculation line by line, every line with the same value. */
function steps(x) {
  const out = [str(x)];
  let cur = x,
    g = 0;
  while (!isNum(cur) && g++ < 30) {
    cur = stepOnce(cur);
    out.push("= " + str(cur));
  }
  return out;
}
function chain(x) {
  return steps(x).join(" ");
}
/* For "what comes first?": the pieces of the term and every place where one may correctly start. */
function firstOf(x) {
  const ts = toks(x),
    right = [];
  ts.forEach(function (t, i) {
    if (t.n && isLeafOp(t.n)) right.push(i);
  });
  return {
    toks: ts.map(function (t) {
      return t.s;
    }),
    right: right,
  };
}
function whyFirst(x) {
  const t = nextTok(x);
  if (t.d > 1) return "Bei geschachtelten Klammern rechnest du die innere Klammer zuerst aus.";
  if (t.d > 0) return "Klammern rechnest du zuerst aus. In der Klammer gelten dieselben Regeln.";
  if (t.n.op === "^") return "Potenzen kommen gleich nach den Klammern, noch vor der Punktrechnung.";
  const all = toks(x).filter(function (u) {
    return u.n && u.d === 0;
  });
  const mixed = all.some(function (u) {
    return prec(u.n.op) === 1;
  });
  if (prec(t.n.op) === 2 && mixed) return "Punktrechnung (· und :) kommt vor Strichrechnung (+ und −).";
  return "Bei gleicher Stufe rechnest du von links nach rechts.";
}
function toTree(x) {
  if (isNum(x)) return x;
  if (x.par !== undefined) return toTree(x.par);
  return { op: x.op, l: toTree(x.l), r: toTree(x.r) };
}
/* All notations obtained by swapping around + and ·. The first one is the term itself. */
function variants(x) {
  if (isNum(x)) return [x];
  if (x.par !== undefined) return variants(x.par).map(K);
  if (x.op === "^")
    return variants(x.l).map(function (l) {
      return P(l, x.r);
    });
  const ls = variants(x.l),
    rs = variants(x.r),
    out = [];
  ls.forEach(function (l) {
    rs.forEach(function (r) {
      out.push({ op: x.op, l: l, r: r });
      if (x.op === "+" || x.op === "·") out.push({ op: x.op, l: r, r: l });
    });
  });
  return out;
}
/* All accepted notations for tiles: swapped around + and ·, plus every combination of brackets around a product
   or quotient that are not required but not wrong either. The first one is the term itself. */
function allForms(x) {
  const out = [];
  variants(x)
    .filter(ok)
    .forEach(function (v) {
      const wrappable = function (c) {
        return prec(v.op) === 1 && !isNum(c) && c.par === undefined && prec(c.op) === 2 && isNum(c.l) && isNum(c.r);
      };
      const lw = wrappable(v.l) ? [false, true] : [false],
        rw = wrappable(v.r) ? [false, true] : [false];
      lw.forEach(function (l) {
        rw.forEach(function (r) {
          out.push(tiles({ op: v.op, l: l ? K(v.l) : v.l, r: r ? K(v.r) : v.r }));
        });
      });
    });
  return uniq(out);
}
function withOptional(x) {
  return allForms(x);
}
function usedOps(x, set) {
  set = set || {};
  if (isNum(x)) return set;
  if (x.par !== undefined) return usedOps(x.par, set);
  if (x.op !== "^") set[x.op] = 1;
  usedOps(x.l, set);
  if (x.op !== "^") usedOps(x.r, set);
  return set;
}
function extraOps(x, k) {
  const u = usedOps(x);
  return sample(
    ["+", "−", "·", ":"].filter(function (o) {
      return !u[o];
    }),
    k || 2,
  ).join("|");
}

/* ================= Task builders ================= */
function C(hint, q, right, wrong, why, more) {
  const ws = [];
  wrong.forEach(function (w) {
    if (w !== right && ws.indexOf(w) < 0) ws.push(w);
  });
  const opts = shuffle([right].concat(ws.slice(0, 3)));
  return Object.assign({ t: "c", hint: hint, q: q, opts: opts, right: opts.indexOf(right), why: why }, more || {});
}
function CK(hint, q, opts, right, why, more) {
  return Object.assign({ t: "c", hint: hint, q: q, opts: opts, right: right, keep: true, why: why }, more || {});
}
/* opts: [[text, right?], ...] */
function MS(hint, q, opts, why, more, keepOrder) {
  const o = keepOrder ? opts : shuffle(opts),
    right = [];
  o.forEach(function (x, i) {
    if (x[1]) right.push(i);
  });
  return Object.assign(
    {
      t: "m",
      hint: hint,
      q: q,
      opts: o.map(function (x) {
        return String(x[0]);
      }),
      right: right,
      why: why,
    },
    more || {},
  );
}
function N(hint, q, ans, why, st, more) {
  return Object.assign({ t: "n", hint: hint, q: q, ans: ans, why: why, steps: st }, more || {});
}
function B(hint, q, ans, extra, why, more) {
  const o = { t: "b", hint: hint, q: q, ans: ans, why: why };
  if (extra) o.extra = extra;
  return Object.assign(o, more || {});
}
function F(hint, q, tk, right, why, more) {
  return Object.assign({ t: "f", hint: hint, q: q, toks: tk, right: right, why: why }, more || {});
}
function calcN(x, hint, why) {
  return N(hint || "Berechne. Schreibe alle Rechenschritte auf.", str(x), val(x), why || whyFirst(x), steps(x));
}

function sig(r) {
  return JSON.stringify(
    [].concat(r).map(function (it) {
      return [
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
      ];
    }),
  );
}
/* A skill. Two calls in a row never return the same task. */
function sk(key, tag, fn) {
  let last = "";
  return {
    key: key,
    tag: tag,
    gen: function () {
      let r,
        s,
        i = 0;
      do {
        r = fn();
        s = sig(r);
      } while (s === last && ++i < 30);
      last = s;
      [].concat(r).forEach(function (it) {
        it.key = key;
        fin(it);
      });
      return r;
    },
  };
}
function fin(it) {
  if (it.why && !/[.!?…“]$/.test(it.why)) it.why += ".";
  return it;
}
function keyed(key, r) {
  [].concat(r).forEach(function (it) {
    it.key = key;
    fin(it);
  });
  return r;
}

/* ================= Sentences for terms ================= */
const AKK = { "+": "die Summe", "−": "die Differenz", "·": "das Produkt", ":": "den Quotienten" };
const NOM = { "+": "die Summe", "−": "die Differenz", "·": "das Produkt", ":": "der Quotient" };
const WITH_ARTICLE = { "+": "eine Summe", "−": "eine Differenz", "·": "ein Produkt", ":": "ein Quotient" };
function headOf(op, prep) {
  const fem = op === "+" || op === "−";
  const n = { "+": "Summe", "−": "Differenz", "·": "Produkt", ":": "Quotienten" }[op];
  if (prep === "von") return fem ? "von der " + n : "vom " + n;
  if (prep === "zu") return fem ? "zur " + n : "zum " + n;
  if (prep === "mit") return fem ? "mit der " + n : "mit dem " + n;
  if (prep === "durch") return (fem ? "durch die " : op === "·" ? "durch das " : "durch den ") + n;
  return AKK[op];
}
/* Noun phrase for a number or a simple term. h is the head (for example „vom Produkt“), t the rest. */
function np(x, prep, num1, link) {
  if (isNum(x)) {
    if (prep === "zu") return { h: "", t: num1 ? "zur Zahl " + x : "zu " + x };
    if (prep === "") return { h: "", t: num1 ? "die Zahl " + x : String(x) };
    return { h: "", t: prep + " " + x };
  }
  return { h: headOf(x.op, prep), t: " " + link + " " + x.l + " und " + x.r, op: x.op, prep: prep };
}
/* Calculation instruction in words. Forms 1 and 2 are two word orders. With blank the first technical term is left out. */
function sentence(x, o) {
  o = o || {};
  const sub = x.op === "−";
  const link = sub
    ? o.link && o.link !== "von"
      ? o.link
      : "aus"
    : o.link || pick(["aus", "aus", "von", "der Zahlen"]);
  const form = o.form || pick([1, 2]);
  let verb, parts;
  if (x.op === "+") {
    verb = "Addiere";
    parts =
      form === 1
        ? [np(x.r, "", false, link), np(x.l, "zu", true, link)]
        : [np(x.l, "zu", true, link), np(x.r, "", true, link)];
  } else if (x.op === "−") {
    verb = "Subtrahiere";
    parts =
      form === 1
        ? [np(x.l, "von", false, link), np(x.r, "", true, link)]
        : [np(x.r, "", false, link), np(x.l, "von", false, link)];
  } else if (x.op === "·") {
    verb = "Multipliziere";
    parts = [np(x.l, "", false, link), np(x.r, "mit", false, link)];
  } else {
    verb = "Dividiere";
    parts = [np(x.l, "", false, link), np(x.r, "durch", false, link)];
  }
  let blank = null;
  const txt = parts
    .map(function (p) {
      if (o.blank && p.h && !blank) {
        blank = p;
        return "…" + p.t;
      }
      return p.h + p.t;
    })
    .join(" ");
  return { s: verb + " " + txt + ".", blank: blank, link: link, form: form };
}

/* Terms with three numbers */
/* [outer operator, inner operator, side of the inner term] */
const SH_K = [
  ["·", "+", "l"],
  ["·", "+", "r"],
  ["·", "−", "l"],
  ["·", "−", "r"],
  [":", "+", "l"],
  [":", "−", "l"],
  [":", "+", "r"],
  [":", "−", "r"],
  ["−", "+", "r"],
  ["−", "−", "r"],
];
const SH_N = [
  ["+", "·", "l"],
  ["+", "·", "r"],
  ["+", ":", "l"],
  ["+", ":", "r"],
  ["−", "·", "l"],
  ["−", "·", "r"],
  ["−", ":", "l"],
  ["−", ":", "r"],
];
const SH_ALL = SH_K.concat(SH_N);
function needsBr(x) {
  return toks(x).some(function (t) {
    return t.s === "(";
  });
}
function rt2(sh) {
  const root = sh[0],
    inner = sh[1],
    side = sh[2];
  return mk(function () {
    let p, q, x, iv;
    if (root === ":" && side === "l") {
      x = ri(2, 9);
      iv = x * ri(2, 12);
      if (inner === "+") {
        if (iv < 6) return null;
        p = ri(2, iv - 2);
        q = iv - p;
      } else {
        q = ri(2, 40);
        p = iv + q;
      }
    } else if (root === ":" && side === "r") {
      iv = ri(2, 12);
      x = iv * ri(2, 12);
      if (inner === "+") {
        if (iv < 5) return null;
        p = ri(2, iv - 2);
        q = iv - p;
      } else {
        q = ri(2, 30);
        p = iv + q;
      }
    } else {
      if (inner === ":") {
        q = ri(2, 9);
        p = q * ri(2, 12);
      } else if (inner === "·") {
        p = ri(2, 12);
        q = ri(2, 9);
      } else if (inner === "+") {
        p = ri(3, 50);
        q = ri(3, 40);
      } else {
        p = ri(12, 90);
        q = ri(3, p - 2);
      }
      iv = val(O(inner, p, q));
      if (root === "·") {
        if (iv > 60) return null;
        x = ri(2, 9);
      } else if (root === "+") x = ri(2, 90);
      else if (side === "l") {
        if (iv < 5) return null;
        x = ri(2, Math.min(iv - 1, 80));
      } else x = iv + ri(1, 70);
    }
    if (p === q || p === x || q === x) return null;
    const I = O(inner, p, q);
    const t = side === "l" ? O(root, I, x) : O(root, x, I);
    return ok(t) && val(t) >= 1 && val(t) <= 999 ? t : null;
  });
}
function flat3(x) {
  if (!isNum(x.l)) return { n: [x.l.l, x.l.r, x.r], o: [x.l.op, x.op], g: "l" };
  return { n: [x.l, x.r.l, x.r.r], o: [x.op, x.r.op], g: "r" };
}
function group3(f, g) {
  return g === "l" ? O(f.o[1], O(f.o[0], f.n[0], f.n[1]), f.n[2]) : O(f.o[0], f.n[0], O(f.o[1], f.n[1], f.n[2]));
}
/* The same term with the bracket in the other place (or without a bracket). */
function regroup(x) {
  const f = flat3(x);
  return group3(f, f.g === "l" ? "r" : "l");
}
function reversed(x) {
  return O(x.op, x.r, x.l);
}
const SWAP = { "+": "−", "−": "+", "·": ":", ":": "·" };
function innerSwap(x) {
  return isNum(x.l) ? O(x.op, x.l, O(SWAP[x.r.op], x.r.l, x.r.r)) : O(x.op, O(SWAP[x.l.op], x.l.l, x.l.r), x.r);
}
function rootSwap(x) {
  return O(SWAP[x.op], x.l, x.r);
}
function opsSwapped(x) {
  const f = flat3(x);
  return group3({ n: f.n, o: [f.o[1], f.o[0]] }, f.g);
}
function innerOf(x) {
  return isNum(x.l) ? x.r : x.l;
}
function whyTerm(x) {
  const i = innerOf(x);
  if (needsBr(x))
    return NOM[i.op].replace(/^d/, "D") + " wird weiterverrechnet. Deshalb steht sie in Klammern: " + str(x);
  return "Punktrechnung kommt vor Strichrechnung. Deshalb brauchst du hier keine Klammern: " + str(x);
}
function cap(s) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/* ================= m1 Technical terms ================= */
const OPL = ["+", "−", "·", ":"];
const OPI = {
  "+": {
    opName: "Addition",
    verb: "addieren",
    imp: "Addiere",
    l: "Summand",
    r: "Summand",
    res: "Summe",
    memo: "Summand + Summand = Summe",
  },
  "−": {
    opName: "Subtraktion",
    verb: "subtrahieren",
    imp: "Subtrahiere",
    l: "Minuend",
    r: "Subtrahend",
    res: "Differenz",
    memo: "Minuend − Subtrahend = Differenz",
  },
  "·": {
    opName: "Multiplikation",
    verb: "multiplizieren",
    imp: "Multipliziere",
    l: "Faktor",
    r: "Faktor",
    res: "Produkt",
    memo: "Faktor · Faktor = Produkt",
  },
  ":": {
    opName: "Division",
    verb: "dividieren",
    imp: "Dividiere",
    l: "Dividend",
    r: "Divisor",
    res: "Quotient",
    memo: "Dividend : Divisor = Quotient",
  },
};
const PARTS = ["Summand", "Minuend", "Subtrahend", "Faktor", "Dividend", "Divisor"];
const RESULTS = ["Summe", "Differenz", "Produkt", "Quotient"];
function equation(op) {
  return mk(function () {
    let a, b, c;
    if (op === "+") {
      a = ri(12, 80);
      b = ri(3, 60);
      c = a + b;
    } else if (op === "−") {
      a = ri(20, 99);
      b = ri(3, a - 3);
      c = a - b;
    } else if (op === "·") {
      a = ri(3, 40);
      b = ri(2, 9);
      c = a * b;
      if (chance(0.5)) {
        const h = a;
        a = b;
        b = h;
      }
    } else {
      b = ri(2, 12);
      c = ri(2, 15);
      a = b * c;
    }
    return a !== b && b !== c && a !== c ? { a: a, b: b, c: c, op: op, s: a + " " + op + " " + b + " = " + c } : null;
  });
}
function m1Parts(op) {
  op = op || pick(OPL);
  const g = equation(op),
    o = OPI[op],
    left = chance(0.5);
  const z = left ? g.a : g.b,
    name = left ? o.l : o.r;
  const wrong = [left ? o.r : o.l, o.res].concat(shuffle(PARTS.concat(RESULTS)));
  return C("Wie heißt die Zahl " + z + " in dieser Rechnung?", g.s, name, wrong, "Merke: " + o.memo + ".");
}
function m1ResultName() {
  const op = pick(OPL),
    o = OPI[op];
  if (chance(0.3))
    return C(
      "Ergänze den Satz.",
      "Das Ergebnis einer " + o.opName + " heißt …",
      o.res,
      shuffle(RESULTS),
      "Merke: " + o.memo + ".",
    );
  const g = equation(op);
  return C(
    "Wie heißt die Zahl " + g.c + " in dieser Rechnung?",
    g.s,
    o.res,
    [o.l].concat(shuffle(RESULTS)),
    "Merke: " + o.memo + ".",
  );
}
function m1Verb() {
  const op = pick(OPL),
    o = OPI[op],
    v = ri(1, 6);
  const total2 = "Zur " + o.opName + " gehören das Tu-Wort „" + o.verb + "“ und das Rechenzeichen " + op + ".";
  if (v === 1) return CK("Welches Rechenzeichen gehört zu diesem Tu-Wort?", o.verb, OPL, OPL.indexOf(op), total2);
  if (v === 2)
    return C(
      "Wie heißt das Tu-Wort zu dieser Rechenart?",
      o.opName,
      o.verb,
      shuffle(
        OPL.map(function (x) {
          return OPI[x].verb;
        }),
      ),
      total2,
    );
  if (v === 3) {
    const g = equation(op);
    return C(
      "Welche Rechenart ist das?",
      g.a + " " + op + " " + g.b,
      o.opName,
      shuffle(
        OPL.map(function (x) {
          return OPI[x].opName;
        }),
      ),
      total2,
    );
  }
  if (v === 4 || v === 5) {
    const n = mk(function () {
      const b = ri(2, 9),
        a = b * ri(2, 9),
        vs = [a + b, a - b, a * b, a / b];
      return a !== b && uniq(vs).length === 4 ? { a: a, b: b } : null;
    });
    const a = n.a,
      b = n.b,
      T = function (x, y, p) {
        return x + " " + p + " " + y;
      };
    if (op === "+")
      return C(
        "Welcher Term passt zum Auftrag?",
        "Addiere " + b + " zu " + a + ".",
        T(a, b, "+"),
        [T(a, b, "−"), T(a, b, "·"), T(a, b, ":")],
        "„Addiere“ heißt plus rechnen: " + T(a, b, "+") + ".",
      );
    if (op === "−")
      return C(
        "Welcher Term passt zum Auftrag?",
        "Subtrahiere " + b + " von " + a + ".",
        T(a, b, "−"),
        [T(b, a, "−"), T(a, b, "+"), T(a, b, ":")],
        "Die Zahl nach „von“ steht im Term vorn: " + T(a, b, "−") + ".",
      );
    if (op === "·")
      return C(
        "Welcher Term passt zum Auftrag?",
        "Multipliziere " + a + " mit " + b + ".",
        T(a, b, "·"),
        [T(a, b, "+"), T(a, b, ":"), T(a, b, "−")],
        "„Multipliziere“ heißt mal rechnen: " + T(a, b, "·") + ".",
      );
    return C(
      "Welcher Term passt zum Auftrag?",
      "Dividiere " + a + " durch " + b + ".",
      T(a, b, ":"),
      [T(b, a, ":"), T(a, b, "−"), T(a, b, "·")],
      "Die Zahl nach „durch“ ist der Divisor und steht hinten: " + T(a, b, ":") + ".",
    );
  }
  const kind = pick([
    ["Verdopple", 2, "·", "Verdoppeln heißt: mit 2 multiplizieren."],
    ["Verdreifache", 3, "·", "Verdreifachen heißt: mit 3 multiplizieren."],
    ["Vervierfache", 4, "·", "Vervierfachen heißt: mit 4 multiplizieren."],
    ["Halbiere", 2, ":", "Halbieren heißt: durch 2 dividieren."],
  ]);
  const f = kind[1];
  if (kind[2] === ":") {
    const x = 2 * ri(6, 40);
    return C(
      "Welcher Term passt zum Auftrag?",
      "Halbiere " + x + ".",
      x + " : 2",
      [x + " − 2", x + " · 2", "2 : " + x],
      kind[3],
    );
  }
  const x = ri(6, 25);
  return C(
    "Welcher Term passt zum Auftrag?",
    kind[0] + " " + x + ".",
    x + " · " + f,
    [x + " + " + f, x + SUP[f], x + " − " + f],
    kind[3],
  );
}
const ROLES = [
  ["Summand", "ein Summand", "+"],
  ["Minuend", "der Minuend", "−"],
  ["Subtrahend", "der Subtrahend", "−"],
  ["Faktor", "ein Faktor", "·"],
  ["Dividend", "der Dividend", ":"],
  ["Divisor", "der Divisor", ":"],
  ["Summe", "die Summe", "+"],
  ["Differenz", "die Differenz", "−"],
  ["Produkt", "das Produkt", "·"],
  ["Quotient", "der Quotient", ":"],
];
function eqWith(role, z) {
  return mk(function () {
    let a, b, c, op;
    if (role === "Summand") {
      op = "+";
      b = ri(3, 60);
      if (chance(0.5)) {
        a = z;
      } else {
        a = b;
        b = z;
      }
      c = a + b;
    } else if (role === "Minuend") {
      op = "−";
      a = z;
      b = ri(2, z - 2);
      c = a - b;
    } else if (role === "Subtrahend") {
      op = "−";
      b = z;
      c = ri(2, 60);
      a = b + c;
    } else if (role === "Faktor") {
      op = "·";
      b = ri(2, 9);
      if (chance(0.5)) {
        a = z;
      } else {
        a = b;
        b = z;
      }
      c = a * b;
    } else if (role === "Dividend") {
      op = ":";
      a = z;
      b = pick(divs(z, 2, z / 2));
      c = a / b;
    } else if (role === "Divisor") {
      op = ":";
      b = z;
      c = ri(2, 9);
      a = b * c;
    } else if (role === "Summe") {
      op = "+";
      c = z;
      a = ri(2, z - 2);
      b = c - a;
    } else if (role === "Differenz") {
      op = "−";
      c = z;
      b = ri(3, 50);
      a = c + b;
    } else if (role === "Produkt") {
      op = "·";
      c = z;
      a = pick(divs(z, 2, z / 2));
      b = c / a;
    } else {
      op = ":";
      c = z;
      b = ri(2, 9);
      a = b * c;
    }
    return a !== b && b !== c && a !== c ? a + " " + op + " " + b + " = " + c : null;
  });
}
function m1NameCalculation() {
  const z = pick([12, 14, 15, 16, 18, 20, 21, 24, 27, 28, 30, 32, 35, 36, 40, 42, 45, 48]);
  const role = pick(ROLES);
  const same = shuffle(
    ROLES.filter(function (r) {
      return r[2] === role[2] && r[0] !== role[0];
    }),
  );
  const other = shuffle(
    ROLES.filter(function (r) {
      return r[2] !== role[2];
    }),
  );
  const wrong = same
    .concat(other)
    .slice(0, 3)
    .map(function (r) {
      return eqWith(r[0], z);
    });
  return C(
    "Wähle die passende Rechnung.",
    "In welcher Rechnung ist " + z + " " + role[1] + "?",
    eqWith(role[0], z),
    wrong,
    "Merke: " + OPI[role[2]].memo + ".",
  );
}
function m1TechSentence() {
  const op = pick(OPL),
    o = OPI[op],
    pos = pick(["l", "r", "res"]);
  const w = [o.l, o.r, o.res],
    right = o[pos];
  const q =
    (pos === "l" ? "…" : o.l) + " " + op + " " + (pos === "r" ? "…" : o.r) + " = " + (pos === "res" ? "…" : o.res);
  const inv = OPI[{ "+": "−", "−": "+", "·": ":", ":": "·" }[op]];
  return C(
    "Welches Fachwort fehlt?",
    q,
    right,
    shuffle(uniq(w.concat([inv.l, inv.r, inv.res]))).concat(shuffle(PARTS.concat(RESULTS))),
    "Merke: " + o.memo + ".",
  );
}
const WORD_TERMS = [
  "drei plus vier",
  "sieben mal drei",
  "zehn minus sechs",
  "acht geteilt durch zwei",
  "fünf plus neun",
  "zwölf minus acht",
  "sechs mal vier",
];
function termPool(hard) {
  const a = ri(11, 40),
    b = ri(2, 9),
    c = ri(2, 9),
    d = ri(2, 6);
  if (hard)
    return [
      "[" + (a + 20) + " − (" + b + " + " + c + ")] · " + d,
      "(" + a + " − " + b + ")" + SUP[2],
      a + 150 + " − " + b + " · (" + c + " + " + d + ")",
      String(a + 100),
      (c + d) * b + " : (" + c + " + " + d + ")",
      a + " − (" + (b + c) + " − " + c + ")",
      b + " · " + c + SUP[2] + " + " + a,
      String(b * c),
    ];
  return [
    a + " + " + b,
    "(" + a + " + " + b + ") · " + c,
    a + 20 + " − (" + b + " + " + c + ")",
    b + " · " + c + SUP[2],
    (b + d) * c + " : " + c + " − " + d,
    b + " · " + c + " + " + a,
    a + " − " + b,
    String(a + 100),
    String(b * c + 11),
  ];
}
function nonTermPool(hard) {
  const a = ri(11, 40),
    b = ri(2, 9),
    c = ri(2, 9);
  if (hard)
    return [
      a + " − " + b + ")",
      a + " : : " + b,
      "das Produkt aus " + b + " und " + c,
      "(" + a + " + · " + b + ")",
      "(" + a + " + " + b + ") · " + c + " =",
      "[" + (a + 20) + " − (" + b + " + " + c + ") · 2",
      b * c + " : " + c + " = " + b,
      a + " · " + b + " = " + b + " · " + a,
      "(" + a + " − " + b + ") ·",
      "Subtrahiere " + b + " von " + a + ".",
    ];
  return [
    "Addiere " + a + " und " + b + ".",
    "Die Summe ist " + (a + b) + ".",
    b * c + " : " + c + " = " + b,
    a + " · + " + b,
    "(" + a + " + " + b,
    a + " −",
    pick(WORD_TERMS),
    a + " + " + b + " = " + (a + b),
    "Multipliziere " + b + " mit " + c + ".",
  ];
}
function m1TermOrNot(hard) {
  const total = hard ? 6 : 5,
    nT = hard ? ri(2, 4) : ri(2, 3);
  const opts = sample(termPool(hard), nT)
    .map(function (s) {
      return [s, true];
    })
    .concat(
      sample(nonTermPool(hard), total - nT).map(function (s) {
        return [s, false];
      }),
    );
  return MS(
    "Tippe alle Terme an.",
    "Was ist ein Term?",
    opts,
    "Ein mathematischer Rechenausdruck aus Zahlen, Rechenzeichen und gegebenenfalls Klammern heißt Term. Auch eine einzelne Zahl ist ein Term, ein Satz in Worten oder eine Gleichung aber nicht.",
  );
}
function simpleTerm(v) {
  /* a term of two numbers with the value v */
  return mk(function () {
    const op = pick(OPL);
    if (op === "+") {
      if (v < 6) return null;
      const a = ri(2, v - 2);
      return a + " + " + (v - a);
    }
    if (op === "−") {
      const b = ri(3, 30);
      return v + b + " − " + b;
    }
    if (op === "·") {
      const ds = divs(v, 2, v / 2);
      if (!ds.length) return null;
      const a = pick(ds);
      return a + " · " + v / a;
    }
    const b = ri(2, 9);
    return v * b + " : " + b;
  });
}
function m1TermValue() {
  const v = ri(1, 6);
  if (v === 1) {
    const t = rt2(pick(SH_ALL)),
      r = val(t);
    const wrong = uniq([valOr(regroup(t)), valOr(opsSwapped(t)), r + 10, r + 1, r + 2])
      .filter(function (x) {
        return x > 0 && x !== r;
      })
      .map(String);
    return C(
      "Welche Zahl ist der Wert des Terms?",
      str(t),
      String(r),
      wrong,
      "Der Wert ist das Ergebnis des Terms: " + chain(t) + ".",
    );
  }
  if (v === 2)
    return C(
      "Ergänze den Satz.",
      "Das Ergebnis eines Terms nennt man den … des Terms.",
      "Wert",
      ["Rest", "Quotienten", "Exponenten"],
      "Das Ergebnis eines Terms nennt man den Wert des Terms.",
    );
  if (v === 3)
    return C(
      "Ergänze den Satz.",
      "Ein mathematischer Rechenausdruck aus Zahlen, Rechenzeichen und gegebenenfalls Klammern heißt …",
      "Term",
      ["Wert", "Gleichung", "Quotient"],
      "Ein mathematischer Rechenausdruck aus Zahlen, Rechenzeichen und gegebenenfalls Klammern heißt Term.",
    );
  if (v === 4) {
    const w = ri(12, 60),
      right = simpleTerm(w);
    const wrong = mk(function () {
      const ds = sample([-6, -5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6], 3).map(function (d) {
        return simpleTerm(w + d);
      });
      return uniq(ds.concat([right])).length === 4 ? ds : null;
    });
    return C(
      "Welcher Term hat diesen Wert?",
      "Wert: " + w,
      right,
      wrong,
      "Der Wert ist das Ergebnis des Terms: " + right + " = " + w + ".",
    );
  }
  if (v === 5) {
    const g = equation(pick(OPL)),
      term = g.a + " " + g.op + " " + g.b;
    return C(
      "Was ist hier der Term, was ist der Wert?",
      g.s,
      term + " ist der Term, " + g.c + " ist der Wert.",
      [
        g.c + " ist der Term, " + term + " ist der Wert.",
        g.a + " ist der Term, " + g.b + " ist der Wert.",
        g.a + " und " + g.b + " sind die Werte, " + g.c + " ist der Term.",
      ],
      "Der Rechenausdruck heißt Term. Das Ergebnis eines Terms nennt man den Wert des Terms.",
    );
  }
  const w = ri(12, 48),
    same = chance(0.5),
    t1 = simpleTerm(w);
  const w2 = same ? w : w + pick([-2, -1, 1, 2]);
  const t2 = mk(function () {
    const s = simpleTerm(w2);
    return s !== t1 && s.split(" ")[1] !== t1.split(" ")[1] ? s : null;
  });
  return CK(
    "Haben die beiden Terme denselben Wert?",
    t1 + " und " + t2,
    ["Ja, sie haben denselben Wert.", "Nein, die Werte sind verschieden."],
    same ? 0 : 1,
    t1 +
      " = " +
      w +
      " und " +
      t2 +
      " = " +
      w2 +
      ". " +
      (same ? "Beide Terme haben den Wert " + w + "." : "Die Werte sind verschieden."),
  );
}
function m1TermInSentence() {
  const n = mk(function () {
    const b = ri(2, 9),
      a = b * ri(2, 9);
    return a !== b && uniq([a + b, a - b, a * b, a / b]).length === 4 ? { a: a, b: b } : null;
  });
  const op = pick(OPL),
    T = function (p) {
      return n.a + " " + p + " " + n.b;
    };
  return C(
    "Welcher Term passt zu diesen Worten?",
    NOM[op] + " " + pick(["aus", "von"]) + " " + n.a + " und " + n.b,
    T(op),
    shuffle(
      OPL.filter(function (p) {
        return p !== op;
      }).map(T),
    ),
    cap(NOM[op]) + " ist das Ergebnis einer " + OPI[op].opName + ".",
  );
}
function m1Power() {
  const n = mk(function () {
    const b = ri(2, 9),
      e = ri(2, 6);
    return b !== e && Math.pow(b, e) <= 1000 && Math.pow(b, e) !== b * e ? { b: b, e: e } : null;
  });
  const b = n.b,
    e = n.e,
    pw = b + SUP[e],
    v = ri(1, 5);
  const why = "In " + pw + " ist " + b + " die Basis und " + e + " der Exponent (die Hochzahl).";
  if (v === 1)
    return C(
      "Wie heißt die Zahl " + e + " in dieser Potenz?",
      pw,
      "Exponent (Hochzahl)",
      ["Basis", "Faktor", "Summand"],
      why,
    );
  if (v === 2)
    return C(
      "Wie heißt die Zahl " + b + " in dieser Potenz?",
      pw,
      "Basis",
      ["Exponent (Hochzahl)", "Summand", "Quotient"],
      why,
    );
  if (v === 3)
    return C(
      "Wie nennt man diesen Rechenausdruck?",
      pw,
      "Potenz",
      ["Produkt", "Summe", "Quotient"],
      "Ein Ausdruck wie " + pw + " heißt Potenz. Er hat eine Basis und einen Exponenten.",
    );
  if (v === 4)
    return C("Welche Zahl ist die Basis?", pw, String(b), [String(e), String(b * e), String(Math.pow(b, e))], why);
  return C("Welche Zahl ist der Exponent?", pw, String(e), [String(b), String(b * e), String(Math.pow(b, e))], why);
}
function m1BossRoles() {
  const r = mk(function () {
    const ops = sample(OPL, 2),
      g1 = equation(ops[0]),
      g2 = equation(ops[1]);
    const nums = [g1.a, g1.b, g1.c, g2.a, g2.b, g2.c];
    return uniq(nums).length === 6 ? { g1: g1, g2: g2, nums: nums } : null;
  });
  const names = [OPI[r.g1.op].l, OPI[r.g1.op].r, OPI[r.g1.op].res, OPI[r.g2.op].l, OPI[r.g2.op].r, OPI[r.g2.op].res];
  const name = pick(names);
  return MS(
    "Tippe jede Zahl an, die hier „" + name + "“ heißt.",
    r.g1.s + " und " + r.g2.s,
    r.nums.map(function (z, i) {
      return [z, names[i] === name];
    }),
    "Merke: " + OPI[r.g1.op].memo + " und " + OPI[r.g2.op].memo + ".",
    null,
    true,
  );
}
function roleOf(root, side) {
  if (root === "+") return "Ein Summand";
  if (root === "·") return "Ein Faktor";
  if (root === "−") return side === "l" ? "Der Minuend" : "Der Subtrahend";
  return side === "l" ? "Der Dividend" : "Der Divisor";
}
function m1BossTermKind() {
  const t = rt2(pick(SH_ALL)),
    side = isNum(t.l) ? "r" : "l",
    io = innerOf(t).op,
    other = side === "l" ? "r" : "l";
  const mkS = function (root, sd, inner) {
    return WITH_ARTICLE[root] + ". " + roleOf(root, sd) + " ist " + WITH_ARTICLE[inner] + ".";
  };
  const comm = t.op === "+" || t.op === "·";
  const wrong = [
    mkS(io, side, t.op),
    comm ? mkS(t.op, side, SWAP[io]) : mkS(t.op, other, io),
    mkS(SWAP[t.op], side, io),
    mkS(io, other, t.op),
  ];
  return C(
    "Was für ein Term ist das? Ergänze den Satz.",
    "Der Term " + str(t) + " ist …",
    mkS(t.op, side, io),
    wrong,
    "Die Rechnung, die du zuletzt ausführst, bestimmt die Art des Terms. Hier ist das die " + OPI[t.op].opName + ".",
  );
}

/* ================= m2 Sentence and term ================= */
function m2Build(shapes, t0) {
  const t = t0 || rt2(pick(shapes)),
    s = sentence(t);
  const ans = needsBr(t) ? allForms(t) : withOptional(t);
  return B("Schreibe als Term. Baue ihn aus den Kacheln.", s.s, ans, extraOps(t, 2), whyTerm(t), { steps: steps(t) });
}
function whySentence(t) {
  const base =
    "Die letzte Rechnung ist die " + OPI[t.op].opName + ". Deshalb beginnt der Satz mit „" + OPI[t.op].imp + "“.";
  if (t.op === "−") return base + " Nach „von“ steht, wovon subtrahiert wird. Das steht im Term vorn.";
  if (t.op === ":") return base + " Vorn steht, was geteilt wird. Nach „durch“ steht der Divisor.";
  return base;
}
function m2Value(t) {
  return N("Berechne den Wert des Terms.", str(t), val(t), whyFirst(t), steps(t));
}
function termToSentence(t, hint, q, more) {
  const s = sentence(t),
    comm = t.op === "+" || t.op === "·",
    wrong = [];
  if (!comm) wrong.push(sentence(reversed(t), { form: t.op === "−" ? 3 - s.form : 1, link: s.link }).s);
  wrong.push(sentence(regroup(t), { link: s.link }).s);
  wrong.push(sentence(innerSwap(t), { form: s.form, link: s.link }).s);
  wrong.push(sentence(rootSwap(t), { link: s.link }).s);
  return C(hint, q, s.s, wrong, whySentence(t), more);
}
function m2TermToSentence() {
  const t = rt2(pick(SH_ALL));
  return termToSentence(t, "Welcher Satz beschreibt den Term?", str(t));
}
function wrongTerms(t) {
  const comm = t.op === "+" || t.op === "·",
    v = val(t),
    c = [regroup(t)];
  if (!comm) c.push(reversed(t));
  c.push(innerSwap(t), opsSwapped(t), regroup(opsSwapped(t)));
  const seen = [str(t)],
    out = [];
  c.forEach(function (w) {
    const s = str(w);
    if (seen.indexOf(s) < 0 && valOr(w) !== v) {
      seen.push(s);
      out.push(s);
    }
  });
  return out;
}
function m2SentenceToTerm() {
  const r = mk(function () {
    const t = rt2(pick(SH_ALL)),
      w = wrongTerms(t);
    return w.length >= 3 ? { t: t, w: w } : null;
  });
  return C("Welcher Term passt zum Satz?", sentence(r.t).s, str(r.t), r.w, whyTerm(r.t));
}
function m2BracketNeeded() {
  const t = rt2(pick(SH_ALL));
  return CK(
    "Braucht der Term zu diesem Satz Klammern?",
    sentence(t).s,
    ["Ja, der Term braucht Klammern.", "Nein, der Term braucht keine Klammern."],
    needsBr(t) ? 0 : 1,
    whyTerm(t),
  );
}
function m2Gap() {
  const t = rt2(pick(SH_ALL)),
    s = sentence(t, { blank: true }),
    i = innerOf(t);
  const wrong = shuffle(
    OPL.filter(function (o) {
      return o !== i.op;
    }).map(function (o) {
      return headOf(o, s.blank.prep);
    }),
  );
  return C(
    "Der Satz beschreibt den Term " + str(t) + ". Welche Worte fehlen?",
    s.s,
    s.blank.h,
    wrong,
    str(i) + " ist " + WITH_ARTICLE[i.op] + ".",
  );
}
function m2Multiples() {
  const k = pick([
    ["Verdopple", 2, 3, "Verdoppeln heißt: mit 2 multiplizieren."],
    ["Verdreifache", 3, 2, "Verdreifachen heißt: mit 3 multiplizieren."],
    ["Halbiere", 2, 3, "Halbieren heißt: durch 2 dividieren."],
  ]);
  const io = pick(["+", "−"]);
  const n = mk(function () {
    const a = ri(12, 60),
      b = ri(5, 40);
    if (a === b || (io === "−" && a <= b + 1)) return null;
    const iv = io === "+" ? a + b : a - b;
    if (k[0] === "Halbiere" && iv % 2) return null;
    return { a: a, b: b };
  });
  const I = O(io, n.a, n.b),
    t = k[0] === "Halbiere" ? D(I, 2) : M(k[1], I);
  const s = k[0] + " " + AKK[io] + " " + pick(["aus", "von"]) + " " + n.a + " und " + n.b + ".";
  return B(
    "Schreibe als Term. Baue ihn aus den Kacheln.",
    s,
    allForms(t),
    extraOps(t, 1) + "|" + k[2],
    k[3] + " " + cap(NOM[io]) + " steht in Klammern: " + str(t),
    { steps: steps(t) },
  );
}
/* Sentence in which the bracket is not required: „Addiere zur Zahl 50 die Differenz der Zahlen 84 und 39.“ Both notations count. */
function m2BracketOptional() {
  const n = mk(function () {
    const p = ri(12, 90),
      q = ri(3, p - 2),
      x = ri(11, 90);
    return uniq([p, q, x]).length === 3 && x + p - q <= 150 ? { p: p, q: q, x: x } : null;
  });
  const t = A(n.x, S(n.p, n.q)),
    inner = "(|" + n.p + "|−|" + n.q + "|)",
    flat = n.p + "|−|" + n.q;
  return B(
    "Schreibe als Term. Baue ihn aus den Kacheln.",
    sentence(t).s,
    [n.x + "|+|" + inner, n.x + "|+|" + flat, inner + "|+|" + n.x, flat + "|+|" + n.x],
    "·|:",
    "Schreibe die Klammer hin, sie zeigt die Differenz. Der Wert bleibt ohne Klammer gleich (Plusklammerregel).",
    { steps: steps(t) },
  );
}
function m2BracketDrop() {
  const kind = pick(["+−", "−−", "+−", "−−", "++", "−+"]),
    n = brNums(kind),
    withBr = brTerm(kind, n),
    withoutBr = n.a + " " + kind[0] + " " + n.b + " " + kind[1] + " " + n.c;
  const v1 = val(brTree(kind, n)),
    v2 =
      kind[1] === "+"
        ? kind[0] === "+"
          ? n.a + n.b + n.c
          : n.a - n.b + n.c
        : kind[0] === "+"
          ? n.a + n.b - n.c
          : n.a - n.b - n.c;
  return CK(
    "Darf die Klammer hier weg?",
    withBr,
    ["Ja, der Wert bleibt gleich.", "Nein, dann ändert sich der Wert."],
    kind[0] === "+" ? 0 : 1,
    kind[0] === "+"
      ? "Steht ein Plus vor der Klammer, darfst du die Klammer weglassen (Plusklammerregel): " +
          withBr +
          " = " +
          withoutBr +
          " = " +
          v1 +
          "."
      : "Steht ein Minus vor der Klammer, darfst du sie nicht einfach weglassen: " +
          withBr +
          " = " +
          v1 +
          ", aber " +
          withoutBr +
          " = " +
          v2 +
          ".",
  );
}
/* Terms with two inner terms (four numbers) */
function inner2(op, lo, hi) {
  return mk(function () {
    let p, q;
    if (op === "+") {
      const v = ri(Math.max(lo, 5), hi);
      p = ri(2, v - 2);
      q = v - p;
    } else if (op === "−") {
      const v = ri(lo, hi);
      q = ri(2, 30);
      p = v + q;
    } else if (op === "·") {
      p = ri(2, 12);
      q = ri(2, 9);
    } else {
      q = ri(2, 9);
      p = q * ri(2, 12);
    }
    const I = O(op, p, q),
      v = val(I);
    return p !== q && v >= lo && v <= hi ? I : null;
  });
}
function rt3(kind) {
  return mk(function () {
    let t;
    const pm = function () {
      return pick(["+", "−"]);
    };
    if (kind === "pp·") t = M(inner2(pm(), 2, 12), inner2(pm(), 2, 12));
    else if (kind === "pp:") {
      const r = inner2(pm(), 2, 9),
        v = val(r) * ri(2, 12);
      const o = pm();
      let l;
      if (o === "+") {
        if (v < 6) return null;
        const p = ri(2, v - 2);
        l = A(p, v - p);
      } else {
        const q = ri(2, 30);
        l = S(v + q, q);
      }
      t = D(l, r);
    } else if (kind === "m−p") {
      const m = inner2("·", 20, 108),
        r = inner2(pm(), 3, 19);
      t = S(m, r);
    } else if (kind === "m+d") t = A(inner2("·", 6, 108), inner2(":", 2, 12));
    else if (kind === "m−d") t = S(inner2("·", 14, 108), inner2(":", 2, 12));
    else if (kind === "m+m") t = A(inner2("·", 6, 108), inner2("·", 6, 108));
    else t = S(inner2("·", 30, 108), inner2("·", 6, 28));
    const nums = [t.l.l, t.l.r, t.r.l, t.r.r];
    return uniq(nums).length === 4 && ok(t) && val(t) >= 1 && val(t) <= 999 ? t : null;
  });
}
function m2Boss1() {
  const t = rt3(pick(["pp·", "pp·", "pp:", "m−p"]));
  return [
    B(
      "Schreibe als Term. Baue ihn aus den Kacheln.",
      sentence(t).s,
      allForms(t),
      extraOps(t, 1),
      "Jede Summe und jede Differenz, die weiterverrechnet wird, braucht Klammern: " + str(t),
      { steps: steps(t) },
    ),
    m2Value(t),
  ];
}
function m2Boss2() {
  const t = rt3(pick(["pp·", "pp:", "m−p", "m−d", "m+d"])),
    s = sentence(t),
    comm = t.op === "+" || t.op === "·",
    wrong = [];
  if (!comm) wrong.push(sentence(reversed(t), { form: t.op === "−" ? 3 - s.form : 1, link: s.link }).s);
  if (t.l.op !== t.r.op)
    wrong.push(sentence(O(t.op, O(t.r.op, t.l.l, t.l.r), O(t.l.op, t.r.l, t.r.r)), { form: s.form, link: s.link }).s);
  wrong.push(sentence(O(t.op, O(SWAP[t.l.op], t.l.l, t.l.r), t.r), { form: s.form, link: s.link }).s);
  wrong.push(sentence(O(t.op, t.l, O(SWAP[t.r.op], t.r.l, t.r.r)), { form: s.form, link: s.link }).s);
  wrong.push(sentence(rootSwap(t), { link: s.link }).s);
  return C("Welcher Satz beschreibt den Term?", str(t), s.s, wrong, whySentence(t));
}
function m2Boss3() {
  /* Boss: always two compound parts */
  const t = rt3(pick(["m−p", "m−p", "m−d", "m−m"])),
    s = sentence(t, { form: 2 });
  return [
    B(
      "Schreibe als Term. Achte auf die Reihenfolge der Zahlen.",
      s.s,
      allForms(t),
      extraOps(t, 1),
      "Was nach „von“ oder „vom“ steht, kommt im Term nach vorn: " + str(t),
      { steps: steps(t) },
    ),
    m2Value(t),
  ];
}

/* ================= m3 Calculation tree ================= */
function leafOp(op) {
  if (op === "+") return A(ri(3, 50), ri(3, 40));
  if (op === "−") {
    const a = ri(12, 90);
    return S(a, ri(3, a - 2));
  }
  if (op === "·") return M(ri(2, 12), ri(2, 9));
  const q = ri(2, 9);
  return D(q * ri(2, 12), q);
}
/* Trees that look natural: at most one division, no bracket around a product, no "· 6 : 6", no tiny minuend. */
function naturalTree(x) {
  let divN = 0,
    good = true;
  (function walk(n) {
    if (isNum(n)) return;
    if (n.op === ":") divN++;
    if (prec(n.op) === 2 && !isNum(n.r) && prec(n.r.op) === 2) good = false;
    if (n.op === ":" && !isNum(n.l) && n.l.op === "·" && (n.l.r === n.r || n.l.l === n.r)) good = false;
    if (n.op === "−" && isNum(n.l) && n.l < 10) good = false;
    walk(n.l);
    walk(n.r);
  })(x);
  return good && divN <= 1;
}
/* Four numbers, two nested brackets: 3 · [20 − (4 + 9)] */
function treeNested() {
  return mk(function () {
    const i1 = inner2(pick(["+", "−"]), 3, 12),
      v1 = val(i1),
      mo = pick(["−", "−", "+"]);
    const y = mo === "−" ? v1 + ri(2, 9) : ri(11, 30),
      mid = O(mo, y, i1),
      mv = val(mid),
      oo = pick(["·", ":", "−", "·"]);
    let t;
    if (oo === "·") {
      if (mv > 30) return null;
      const x = ri(3, 9);
      t = chance(0.5) ? M(x, mid) : M(mid, x);
    } else if (oo === ":") {
      if (mv > 12) {
        const ds = divs(mv, 2, 9);
        if (!ds.length) return null;
        t = D(mid, pick(ds));
      } else t = D(mv * ri(3, 9), mid);
    } else t = S(mv + ri(11, 60), mid);
    const ns = toks(t)
      .filter(function (u) {
        return /^\d+$/.test(u.s);
      })
      .map(function (u) {
        return u.s;
      });
    return uniq(ns).length === 4 && ok(t) && val(t) >= 2 && val(t) <= 400 && str(t).indexOf("[") >= 0 ? t : null;
  });
}
function sumChain4() {
  return mk(function () {
    return grow(rt2(pick(SH_ALL)));
  });
}
function grow(t) {
  return tryN(40, function () {
    const v = val(t),
      op = pick(OPL),
      left = chance(0.5);
    let x, n;
    if (op === "+") {
      x = ri(2, 60);
      n = left ? A(t, x) : A(x, t);
    } else if (op === "−") {
      if (left) {
        if (v < 4) return null;
        x = ri(2, Math.min(v - 1, 60));
        n = S(t, x);
      } else {
        x = v + ri(1, 60);
        n = S(x, t);
      }
    } else if (op === "·") {
      if (v > 60) return null;
      x = ri(2, 9);
      n = left ? M(t, x) : M(x, t);
    } else if (left) {
      const ds = divs(v, 2, Math.min(12, v / 2));
      if (!ds.length) return null;
      x = pick(ds);
      n = D(t, x);
    } else {
      if (v < 2 || v > 20) return null;
      x = v * ri(2, 9);
      n = D(x, t);
    }
    return ok(n) && val(n) >= 1 && val(n) <= 999 && naturalTree(n) && str(n).indexOf("[") < 0 ? n : null;
  });
}
function tree4bal() {
  return mk(function () {
    const op = pick(OPL);
    let l = leafOp(pick(OPL)),
      r = leafOp(pick(OPL));
    if (op === "−" && val(l) <= val(r)) {
      const h = l;
      l = r;
      r = h;
    }
    if (op === "·" && (val(l) > 20 || val(r) > 12)) return null;
    if (op === ":") {
      r = inner2(pick(["+", "−"]), 2, 9);
      const v = val(r) * ri(2, 12),
        o = pick(["+", "−"]);
      if (o === "+") {
        if (v < 6) return null;
        const p = ri(2, v - 2);
        l = A(p, v - p);
      } else {
        const q = ri(2, 30);
        l = S(v + q, q);
      }
    }
    const t = O(op, l, r);
    return ok(t) && val(t) >= 1 && val(t) <= 999 && val(l) !== val(r) && naturalTree(t) ? t : null;
  });
}
function R(x, hint) {
  return {
    t: "r",
    hint: hint || "Fülle den Rechenbaum zum Term aus.",
    q: str(x),
    tree: toTree(x),
    why: "Im Rechenbaum rechnest du von oben nach unten. Was du zuerst rechnest, steht oben.",
    steps: steps(x),
  };
}
function whyTree(t) {
  const i = innerOf(t);
  return (
    "Im Baum wird zuerst " +
    str(i) +
    " gerechnet. " +
    (needsBr(t) ? "Deshalb braucht der Term Klammern: " : "Das passt zu Punkt vor Strich, also ohne Klammern: ") +
    str(t)
  );
}
function m3TreeToTerm() {
  const r = mk(function () {
    const t = rt2(pick(SH_ALL)),
      w = wrongTerms(t);
    return w.length >= 2 ? { t: t, w: w } : null;
  });
  return C(
    "Lies den Rechenbaum von oben nach unten.",
    "Welcher Term passt zum Rechenbaum?",
    str(r.t),
    r.w,
    whyTree(r.t),
    { scene: { k: "tree", tree: toTree(r.t), hide: chance(0.5) } },
  );
}
function m3BuildTree() {
  const t = rt2(pick(SH_ALL));
  return B(
    "Was im Baum zuerst gerechnet wird, muss auch im Term zuerst drankommen.",
    "Baue den Term zum Rechenbaum.",
    needsBr(t) ? allForms(t) : withOptional(t),
    extraOps(t, 2),
    whyTree(t),
    { scene: { k: "tree", tree: toTree(t), hide: true }, steps: steps(t) },
  );
}
function m3TreeToSentence() {
  const t = rt2(pick(SH_ALL));
  return termToSentence(t, "Lies den Rechenbaum von oben nach unten.", "Welcher Satz passt zum Rechenbaum?", {
    scene: { k: "tree", tree: toTree(t), hide: chance(0.5) },
  });
}
function m3Matches() {
  const t = rt2(pick(SH_ALL)),
    comm = t.op === "+" || t.op === "·";
  const same = variants(t).map(str);
  const cands = [regroup(t), opsSwapped(t)].concat(comm ? [] : [reversed(t)]).filter(function (w) {
    return ok(w) && val(w) >= 1 && same.indexOf(str(w)) < 0;
  });
  const good = !cands.length || chance(0.45),
    shown = good ? t : pick(cands);
  return CK(
    "Passt der Rechenbaum zu diesem Satz?",
    sentence(t).s,
    ["Ja, der Rechenbaum passt.", "Nein, der Rechenbaum passt nicht."],
    good ? 0 : 1,
    "Zum Satz gehört der Term " +
      str(t) +
      ". " +
      (good ? "Genau dieser Term steht im Baum." : "Im Baum steht aber " + str(shown) + "."),
    { scene: { k: "tree", tree: toTree(shown) } },
  );
}
function m3LastStep() {
  const t = pick([
    function () {
      return rt2(pick(SH_ALL));
    },
    sumChain4,
    tree4bal,
  ])();
  const st = steps(t),
    last = st[st.length - 2].replace(/^= /, "");
  return CK(
    "Welche Rechnung machst du zuletzt? Sie steht im Rechenbaum ganz unten.",
    str(t),
    OPL.map(function (o) {
      return OPI[o].verb;
    }),
    OPL.indexOf(t.op),
    "Zuletzt rechnest du " + last + ". Das ist eine " + OPI[t.op].opName + ".",
  );
}
function m3Jan(big) {
  const who = kid();
  const r = mk(function () {
    const t = big ? rt3(pick(["pp·", "pp·", "m−p"])) : rt2(pick(SH_K));
    const w = big
      ? t.op === "·"
        ? O(t.r.op, O(t.l.op, t.l.l, M(t.l.r, t.r.l)), t.r.r)
        : O(t.r.op, S(t.l, t.r.l), t.r.r)
      : regroup(t);
    return ok(w) && val(w) !== val(t) && val(w) >= 1 ? { t: t, w: w } : null;
  });
  const t = r.t,
    s = "„" + sentence(t).s + "“",
    scene = { k: "calc", who: who, lines: steps(r.w) };
  const first = nextTok(r.w).n,
    inR = isNum(t.r) ? null : t.r;
  let what, why;
  if (t.op === "−") {
    /* Product or number minus a sum/difference: the mistake is behind the minus, not in the product. */
    what = "die Klammern um " + NOM[inR.op];
    why =
      inR.op === "+"
        ? "Ohne Klammern wird " +
          inR.r +
          " addiert statt abgezogen. Der Satz verlangt aber, die Summe " +
          str(inR) +
          " abzuziehen."
        : "Ohne Klammern wird erst " +
          inR.l +
          " und dann noch " +
          inR.r +
          " abgezogen. Der Satz verlangt aber, die Differenz " +
          str(inR) +
          " abzuziehen.";
  } else if (big) {
    what = "beide Klammern";
    why =
      "Ohne Klammern rechnet man zuerst " +
      str(first) +
      ". Der Satz verlangt aber, zuerst " +
      AKK[t.l.op] +
      " " +
      str(t.l) +
      " und " +
      AKK[t.r.op] +
      " " +
      str(t.r) +
      " zu berechnen.";
  } else {
    const i = innerOf(t);
    what = "die Klammern um " + NOM[i.op];
    why =
      "Ohne Klammern rechnet man zuerst " +
      str(first) +
      ". Der Satz verlangt aber, zuerst " +
      AKK[i.op] +
      " " +
      str(i) +
      " zu berechnen.";
  }
  return [
    C(
      who + " soll diesen Satz als Term schreiben und ausrechnen. Welcher Satz beschreibt den Fehler?",
      s,
      who + " hat " + what + " vergessen.",
      [
        "Das Ergebnis " + val(r.w) + " ist falsch.",
        who + " hat " + str(first) + " falsch ausgerechnet.",
        pick([who + " hat ein falsches Rechenzeichen benutzt.", who + " hat die Zahlen vertauscht."]),
      ],
      why + " Ein Ergebnis allein beschreibt den Fehler nicht.",
      { scene: scene },
    ),
    B(
      "Baue den richtigen Term.",
      s,
      allForms(t),
      extraOps(t, big ? 1 : 2),
      big ? "Summen und Differenzen, die weiterverrechnet werden, brauchen Klammern: " + str(t) : whyTerm(t),
      { steps: steps(t) },
    ),
    R(t, "Fülle den Rechenbaum zum richtigen Term aus."),
  ];
}
function tree4K() {
  return pick([
    function () {
      return rt3("pp·");
    },
    function () {
      return rt3("pp:");
    },
    function () {
      return rt3("m−p");
    },
    function () {
      return mk(function () {
        const t2 = rt2(
            pick(
              SH_K.filter(function (s) {
                return s[0] !== "−";
              }),
            ),
          ),
          v = val(t2);
        const n = chance(0.5) ? A(t2, ri(2, 60)) : v > 3 ? S(t2, ri(2, Math.min(v - 1, 60))) : null;
        return n &&
          uniq([n.r, n.l.l.l !== undefined ? n.l.l.l : n.l.l, n.l.r.r !== undefined ? n.l.r.r : n.l.r]).length === 3
          ? n
          : null;
      });
    },
  ])();
}
function m3Boss3() {
  const t = tree4K();
  return [
    B(
      "Was im Baum zuerst gerechnet wird, muss auch im Term zuerst drankommen.",
      "Baue den Term zum Rechenbaum.",
      allForms(t),
      extraOps(t, 1),
      "Jede Rechnung, die im Baum oben steht und nicht von selbst zuerst drankommt, braucht Klammern: " + str(t),
      { scene: { k: "tree", tree: toTree(t), hide: true }, steps: steps(t) },
    ),
    m2Value(t),
  ];
}

/* ================= m4 What comes first? ================= */
function tPoint() {
  return mk(function () {
    const a = ri(2, 40),
      b = ri(2, 9),
      c = ri(2, 9),
      d = ri(1, 9),
      v = ri(1, 7);
    let t;
    if (v === 1) t = S(A(a, M(b, c)), d);
    else if (v === 2) t = S(b * c + ri(1, 40), M(b, c));
    else if (v === 3) t = A(a, M(b, c));
    else if (v === 4) t = A(a, D(b * c, c));
    else if (v === 5) t = S(b + ri(1, 40), D(b * c, c));
    else if (v === 6) t = A(S(b * c + ri(1, 40), M(b, c)), d);
    else t = S(A(a, D(b * c, c)), d);
    return ok(t) && b !== c ? t : null;
  });
}
function tLeft() {
  return mk(function () {
    const v = ri(1, 5),
      b = ri(2, 9),
      c = ri(2, 9),
      k = ri(2, 9);
    let t;
    if (v === 1) {
      const a = ri(20, 90);
      t = A(S(a, ri(3, a - 5)), ri(3, 40));
    } else if (v === 2) {
      const a = ri(30, 99),
        x = ri(3, a - 10);
      t = S(S(a, x), ri(2, a - x - 1));
    } else if (v === 3) t = M(D(b * k, b), c);
    else if (v === 4) t = D(M(c * k, b), c);
    else {
      const b2 = ri(2, 5),
        c2 = ri(2, 5);
      t = D(D(b2 * c2 * k, b2), c2);
    }
    return ok(t) ? t : null;
  });
}
function tBracket() {
  return mk(function () {
    const v = ri(1, 9),
      a = ri(2, 9),
      b = ri(2, 6),
      c = ri(2, 9),
      d = ri(1, 9),
      e = ri(2, 12);
    let t;
    if (v === 1) t = M(a, S(e + c, c));
    else if (v === 2) t = S(b * e + ri(1, 40), M(b, S(e + d, d)));
    else if (v === 3) t = A(ri(2, 40), M(b, A(c, d)));
    else if (v === 4) return rt3("pp:");
    else if (v === 5) t = S(M(A(a, d), c), ri(1, 9));
    else if (v === 6) {
      const x = ri(12, 60);
      t = S(x + ri(5, 40), S(x, ri(2, x - 2)));
    } else if (v === 7) t = D((c + d) * e, A(c, d));
    else if (v === 8) t = D(e * ri(2, 9), S(b * c + e, M(b, c)));
    else t = M(A(d, M(b, c)), ri(2, 5));
    return ok(t) && val(t) <= 999 ? t : null;
  });
}
/* fOnly: only terms whose first step clearly belongs to one rule */
function tPower(hard, fOnly) {
  return mk(function () {
    /* Boss (hard): only the long forms 4, 8, 11, 12, 13. Normal round: the others. */
    const v = hard ? pick([4, 8, 11, 12, 13]) : pick([1, 2, 3, 5, 6, 7, 9, 10]),
      a = ri(2, 9),
      b = ri(2, 5),
      c = ri(2, 6);
    let t;
    if (v === 1) t = A(ri(2, 20), M(b, P(c, 2)));
    else if (v === 2) {
      const x = ri(3, 9),
        y = ri(2, 3);
      t = S(P(x, 2), P(y, 3));
    } else if (v === 3) {
      const x = pick([4, 6, 8, 9, 10]),
        y = pick(divs(x * x, 2, 9));
      t = S(pick([50, 80, 100, 120]), D(P(x, 2), y));
    } else if (v === 4) t = S(M(b, P(2, ri(3, 4))), P(ri(2, 5), 2));
    else if (v === 5) t = M(a, P(ri(2, 9), 2));
    else if (v === 6) t = A(ri(2, 30), P(a, 2));
    else if (v === 7) t = S(a * a + ri(1, 40), P(a, 2));
    else if (v === 8) t = M(P(S(ri(10, 14), P(2, 3)), 2), b);
    else if (v === 9) {
      const s = ri(4, 9),
        x = ri(1, s - 1),
        y = pick(divs(s * s, 2, 9));
      t = S(pick([30, 50, 60, 100]), D(P(A(x, s - x), 2), y));
    } else if (v === 10) t = chance(0.5) ? P(M(ri(2, 4), ri(2, 3)), 2) : P(A(ri(2, 7), ri(2, 5)), 2);
    else if (v === 11) {
      if (fOnly) return null;
      t = S(M(A(ri(2, 5), ri(2, 4)), P(ri(2, 5), 2)), ri(2, 20));
    } else if (v === 13) {
      const s2 = ri(3, 7),
        x = ri(1, s2 - 1),
        d2 = ri(2, 6),
        k = ri(2, 9),
        c2 = s2 * s2 - d2 * k;
      if (c2 < 2 || x === s2 - x) return null;
      t = D(S(P(A(x, s2 - x), 2), c2), d2);
    } else t = A(M(b, P(S(ri(8, 12), ri(3, 6)), 2)), ri(2, 20));
    return ok(t) && val(t) <= 999 ? t : null;
  });
}
function tSquare(hard) {
  return mk(function () {
    const v = hard ? ri(3, 6) : ri(1, 2),
      a = ri(2, 9),
      b = ri(2, 5),
      c = ri(2, 9),
      d = ri(2, 9),
      e = ri(2, 9);
    let t;
    if (v === 1) {
      const inner = A(ri(3, 30), M(b, S(c + d, d)));
      t = S(val(inner) + ri(1, 40), inner);
    } else if (v === 2) {
      const s = A(ri(3, 20), ri(3, 20));
      t = M(a, S(val(s) + e, s));
    } else if (v === 3) {
      const s = S(ri(12, 30), ri(2, 9));
      t = S(ri(60, 99), M(b, A(ri(2, 9), s)));
    } else if (v === 4) {
      const s = A(ri(11, 40), ri(11, 30));
      t = S(M(ri(6, 19), S(val(s) + ri(2, 9), s)), M(b, S(c + ri(11, 30), ri(11, 30))));
    } else if (v === 5) {
      const s = M(b, A(c, d));
      t = D(e * ri(2, 9), S(val(s) + e, s));
    } else {
      const s = A(ri(11, 40), ri(3, 30));
      t = A(M(ri(2, 6), S(val(s) + ri(2, 9), s)), ri(3, 30));
    }
    return ok(t) && val(t) <= 999 && val(t) >= 1 ? t : null;
  });
}
function firstItem(t) {
  const f = firstOf(t);
  return F("Tippe an, was du zuerst rechnest.", str(t), f.toks, f.right, whyFirst(t));
}
/* Suitable for mental arithmetic: in every multiplication one factor is at most 10 or the product at most 200. */
function easyMul(x) {
  if (isNum(x)) return true;
  if (x.par !== undefined) return easyMul(x.par);
  if (x.op === "^") return easyMul(x.l) && val(x) <= 200;
  if (!easyMul(x.l) || !easyMul(x.r)) return false;
  return x.op !== "·" || Math.min(val(x.l), val(x.r)) <= 10 || val(x) <= 200;
}
function m4Pair() {
  const r = mk(function () {
    const a = ri(2, 20),
      b = ri(2, 9),
      c = ri(2, 9),
      d = ri(1, 9),
      v = ri(1, 4);
    let t1, t2;
    if (v === 1) {
      t1 = S(A(a, M(b, c)), d);
      t2 = S(M(A(a, b), c), d);
    } else if (v === 2) {
      const x = b * c + ri(1, 30);
      t1 = S(x, M(b, c));
      t2 = M(S(x, b), c);
    } else if (v === 3) {
      const e = ri(2, 4),
        a2 = ri(2, 8),
        b2 = ri(2, 5);
      t1 = A(a2, M(b2, P(e, 2)));
      t2 = M(A(a2, b2), P(e, 2));
    } else {
      t1 = A(M(a, b), c);
      t2 = M(a, A(b, c));
    }
    return ok(t1) && ok(t2) && val(t1) !== val(t2) && val(t2) <= 999 && easyMul(t1) && easyMul(t2) ? [t1, t2] : null;
  });
  return [
    calcN(r[0]),
    calcN(r[1], "Jetzt mit Klammern. Berechne.", "Die Klammer ändert die Reihenfolge und damit das Ergebnis."),
  ];
}
const NO_BRACKET = "Keine Klammer nötig.";
/* plain: the term without brackets. cands: bracketings that change something. alt: a bracket that changes nothing (the classic mistake with powers). */
function bracketTpl(hard) {
  const a = ri(2, 12),
    b = ri(2, 6),
    c = ri(2, 6),
    d = ri(1, 6),
    v = hard ? ri(4, 7) : pick([1, 1, 2, 2, 3, 3, 8, 4, 5, 6]);
  if (v === 1) return { plain: A(a, M(b, c)), cands: [M(A(a, b), c)] };
  if (v === 2) {
    const x = b * c + ri(1, 30);
    return { plain: S(x, M(b, c)), cands: [M(S(x, b), c)] };
  }
  if (v === 3) return { plain: A(a, P(b, 2)), cands: [P(A(a, b), 2)], alt: K(A(a, P(b, 2))) };
  if (v === 4)
    return { plain: A(M(a, b), P(d, 2)), cands: [M(a, P(A(b, d), 2)), M(a, A(b, P(d, 2))), P(A(M(a, b), d), 2)] };
  if (v === 5) {
    const x = b * c + ri(1, 40);
    return {
      plain: A(S(x, M(b, c)), d),
      cands: [S(x, M(b, A(c, d))), A(M(S(x, b), c), d), M(S(x, b), A(c, d)), S(x, A(M(b, c), d))],
    };
  }
  if (v === 6) {
    const x = b * b * c + ri(1, 20);
    return { plain: S(x, M(P(b, 2), c)), cands: [M(S(x, P(b, 2)), c), M(P(S(x, b), 2), c)] };
  }
  if (v === 7)
    return { plain: A(M(a, b), M(c, d)), cands: [M(M(a, A(b, c)), d), M(A(M(a, b), c), d), M(a, A(b, M(c, d)))] };
  return { plain: A(a, D(b * c, c)), cands: [D(A(a, b * c), c)] };
}
/* No two options have the same value, so no option gives the solution away without calculating. */
function m4PlaceBrackets(hard) {
  return mk(function () {
    const tpl = bracketTpl(hard);
    if (!ok(tpl.plain) || val(tpl.plain) > 999) return null;
    const pv = val(tpl.plain),
      seen = [pv];
    const cs = [];
    shuffle(tpl.cands.filter(ok)).forEach(function (x) {
      const v = val(x);
      if (v <= 999 && seen.indexOf(v) < 0) {
        seen.push(v);
        cs.push({ s: str(x), v: v, x: x });
      }
    });
    if (!cs.length) return null;
    const q = str(tpl.plain) + " = ";
    if (tpl.alt && chance(0.5)) {
      const T = cs[0];
      return C(
        "Setze Klammern so, dass das Ergebnis stimmt.",
        q + T.v,
        T.s,
        [str(tpl.alt)],
        "So stimmt es: " + chain(T.x) + ". Die Hochzahl gehört nur zu der Zahl direkt davor.",
      );
    }
    if (chance(0.4))
      return C(
        "Setze Klammern so, dass das Ergebnis stimmt.",
        q + pv,
        NO_BRACKET,
        cs.slice(0, 3).map(function (o) {
          return o.s;
        }),
        "Ohne Klammern stimmt es schon: " + chain(tpl.plain) + ".",
      );
    const T = cs[0];
    return C(
      "Setze Klammern so, dass das Ergebnis stimmt.",
      q + T.v,
      T.s,
      [NO_BRACKET].concat(
        cs.slice(1, 3).map(function (o) {
          return o.s;
        }),
      ),
      "So stimmt es: " + chain(T.x) + ".",
    );
  });
}
function m4FourKids() {
  return mk(function () {
    const a = ri(2, 9),
      b = ri(2, 5),
      c = ri(2, 5),
      d = ri(1, 9),
      v = ri(1, 3);
    let t, ws;
    if (v === 1) {
      t = A(a, M(b, P(c, 2)));
      ws = [M(A(a, b), P(c, 2)), A(a, P(M(b, c), 2)), A(a, M(b, M(c, 2)))];
    } else if (v === 2) {
      t = S(M(a, P(b, 2)), d);
      ws = [S(P(M(a, b), 2), d), S(M(a, M(b, 2)), d), S(M(M(a, b), 2), d)];
    } else {
      const x = b * c + ri(3, 30);
      t = A(S(x, M(b, c)), d);
      ws = [A(M(S(x, b), c), d), S(x, M(b, A(c, d)))];
    }
    if (!ok(t) || !ws.every(ok)) return null;
    const vals = [val(t)].concat(ws.map(val));
    if (uniq(vals).length !== vals.length || Math.max.apply(null, vals) > 999) return null;
    const opt = function (x) {
      return steps(x).slice(1).join(" ");
    };
    const os = [opt(t)].concat(ws.map(opt));
    if (uniq(os).length !== os.length) return null;
    return C(
      "Mehrere Kinder rechnen diesen Term aus. Welcher Rechenweg stimmt?",
      str(t),
      os[0],
      os.slice(1),
      whyFirst(t),
    );
  });
}

/* ================= m5 Powers ================= */
function powStr(b, e) {
  return String(b) + SUP[e];
}
function prodStr(b, e) {
  const o = [];
  for (let i = 0; i < e; i++) o.push(b);
  return o.join(" · ");
}
function sumStr(b, e) {
  const o = [];
  for (let i = 0; i < e; i++) o.push(b);
  return o.join(" + ");
}
function powPair(max, maxE) {
  return mk(function () {
    const b = pick([2, 2, 3, 3, 4, 5, 6, 7, 8, 9, 10]),
      e = ri(2, maxE || 6);
    return b !== e && !(b === 2 && e === 4) && !(b === 4 && e === 2) && Math.pow(b, e) <= max
      ? { b: b, e: e, v: Math.pow(b, e) }
      : null;
  });
}
function m5AsPower(n0) {
  const n = n0 || powPair(100000, 5),
    b = n.b,
    e = n.e;
  const wrong = [powStr(e, b > 9 ? 2 : b), b + " · " + e].concat(
    shuffle([powStr(b, e + 1), powStr(b, e > 2 ? e - 1 : e + 2), b + " + " + e]),
  );
  return C(
    "Schreibe als Potenz.",
    prodStr(b, e),
    powStr(b, e),
    wrong,
    "Der Faktor " + b + " kommt " + e + "-mal vor. Also ist " + b + " die Basis und " + e + " der Exponent.",
  );
}
function m5AsProduct() {
  const n = powPair(100000, 5),
    b = n.b,
    e = n.e;
  const wrong = [b + " · " + e, e + " · " + b, sumStr(b, e), prodStr(b, e + 1)];
  return C(
    "Schreibe als Produkt.",
    powStr(b, e),
    prodStr(b, e),
    wrong,
    "Der Exponent " + e + " sagt: Der Faktor " + b + " kommt " + e + "-mal vor.",
  );
}
function powSteps(b, e) {
  return e > 2 || true ? [powStr(b, e), "= " + prodStr(b, e), "= " + Math.pow(b, e)] : null;
}
/* Suitable for mental arithmetic: value at most 256, for a base of 3 or more an exponent of at most 4. */
const POW_EASY = (function () {
  const o = [];
  for (let b = 2; b <= 10; b++)
    for (let e = 2; e <= 8; e++)
      if (Math.pow(b, e) <= 256 && (b === 2 || e <= 4)) o.push({ b: b, e: e, v: Math.pow(b, e) });
  return o;
})();
function m5Calculate() {
  const n = pick(POW_EASY);
  return N(
    "Berechne die Potenz.",
    powStr(n.b, n.e),
    n.v,
    "Der Exponent sagt, wie oft die Basis als Faktor vorkommt.",
    powSteps(n.b, n.e),
  );
}
function m5Meaning() {
  const n = powPair(100000, 6),
    b = n.b,
    e = n.e,
    pw = powStr(b, e),
    v = ri(1, 5);
  if (v === 5) return m5NamesAndMeaning();
  if (v === 1)
    return C(
      "Was bedeutet diese Potenz?",
      pw,
      "Der Faktor " + b + " kommt " + e + "-mal vor.",
      [
        "Der Faktor " + e + " kommt " + b + "-mal vor.",
        b + " wird mit " + e + " multipliziert.",
        b + " und " + e + " werden addiert.",
      ],
      pw + " = " + prodStr(b, e) + ". Der Exponent sagt, wie oft die Basis als Faktor vorkommt.",
    );
  if (v === 2)
    return C(
      "Ergänze den Satz.",
      "Der Exponent sagt, …",
      "wie oft die Basis als Faktor vorkommt.",
      [
        "mit welcher Zahl die Basis multipliziert wird.",
        "wie oft die Basis addiert wird.",
        "wie viele Stellen das Ergebnis hat.",
      ],
      "Der Exponent (die Hochzahl) sagt, wie oft die Basis als Faktor vorkommt.",
    );
  if (v === 3)
    return C(
      "Wie liest du diese Potenz?",
      pw,
      b + " hoch " + e,
      [b + " mal " + e, e + " hoch " + b, b + " plus " + e],
      "Man liest: Basis hoch Exponent, also " + b + " hoch " + e + ".",
    );
  return m1Power();
}
/* As in the exam: names of both numbers and meaning of the power in one question. */
function m5NamesAndMeaning() {
  const n = powPair(100000, 6),
    b = n.b,
    e = n.e,
    pw = powStr(b, e);
  return C(
    "Wie heißen die beiden Zahlen, und was bedeutet die Potenz?",
    pw,
    b + " ist die Basis, " + e + " der Exponent. " + pw + " = " + prodStr(b, e),
    [
      e + " ist die Basis, " + b + " der Exponent. " + pw + " = " + prodStr(e, b > 6 ? 2 : b),
      b + " ist die Basis, " + e + " der Exponent. " + pw + " = " + b + " · " + e,
      b + " ist der Exponent, " + e + " die Basis. " + pw + " = " + prodStr(b, e),
    ],
    "Die Basis steht unten, der Exponent (die Hochzahl) oben. Der Exponent sagt, wie oft die Basis als Faktor vorkommt.",
  );
}
function m5Lea() {
  const who = kid();
  if (chance(0.15)) {
    const b = ri(3, 9);
    return C(
      "Hat " + who + " recht?",
      who + " sagt: „" + b + "² ist dasselbe wie " + b + " · " + b + ".“",
      "Ja, denn in " +
        b +
        "² kommt der Faktor " +
        b +
        " zweimal vor: " +
        b +
        "² = " +
        b +
        " · " +
        b +
        " = " +
        b * b +
        ".",
      [
        "Nein, denn " + b + "² = " + b + " · 2 = " + b * 2 + ".",
        "Nein, denn " + b + "² = " + b + " + 2 = " + (b + 2) + ".",
        "Nein, denn eine Potenz ist nie ein Produkt.",
      ],
      "Eine Potenz ist ein Produkt aus gleichen Faktoren.",
    );
  }
  const n = powPair(1000, 5),
    b = n.b,
    e = n.e,
    pw = powStr(b, e);
  return C(
    "Hat " + who + " recht?",
    who + " sagt: „" + pw + " ist dasselbe wie " + b + " · " + e + ".“",
    "Nein, denn " + pw + " = " + prodStr(b, e) + " = " + n.v + ", aber " + b + " · " + e + " = " + b * e + ".",
    [
      "Ja, denn " + pw + " = " + b + " · " + e + " = " + b * e + ".",
      "Nein, denn " + pw + " = " + b + " + " + e + " = " + (b + e) + ".",
      "Ja, denn bei beiden rechnet man mit " + b + " und " + e + ".",
    ],
    "Der Exponent ist kein Faktor. Er sagt, wie oft die Basis als Faktor vorkommt.",
  );
}
function m5Compare() {
  let p = pick([
    [2, 3],
    [2, 5],
    [2, 6],
    [2, 7],
    [2, 8],
    [2, 9],
    [3, 4],
    [3, 5],
    [3, 6],
    [2, 4],
    [2, 3],
    [3, 4],
  ]);
  if (chance(0.5)) p = [p[1], p[0]];
  const x = powStr(p[0], p[1]),
    y = powStr(p[1], p[0]),
    vx = Math.pow(p[0], p[1]),
    vy = Math.pow(p[1], p[0]);
  return CK(
    "Welche Potenz hat den größeren Wert?",
    x + " oder " + y,
    [x, y, "Beide sind gleich groß."],
    vx > vy ? 0 : vy > vx ? 1 : 2,
    x +
      " = " +
      vx +
      " und " +
      y +
      " = " +
      vy +
      ". " +
      (vx === vy
        ? "Das ist eine Ausnahme. Meistens ändert sich der Wert, wenn du Basis und Exponent vertauschst."
        : "Basis und Exponent darfst du nicht vertauschen."),
  );
}
function m5Tens() {
  const e = ri(2, 6),
    v = Math.pow(10, e),
    k = ri(1, 3),
    why = "Bei einer Zehnerpotenz sagt der Exponent, wie viele Nullen die Zahl hat.";
  if (k === 1) return N("Berechne die Zehnerpotenz.", powStr(10, e), v, why, powSteps(10, e));
  if (k === 2)
    return C(
      "Schreibe als Zehnerpotenz.",
      fmt(v),
      powStr(10, e),
      [powStr(10, e + 1), powStr(10, e > 2 ? e - 1 : e + 2), "10 · " + e, powStr(e, 9)],
      why,
    );
  return C(
    "Schreibe " + powStr(10, e) + " als Zahl aus. Wie viele Nullen hat sie?",
    powStr(10, e),
    String(e),
    [String(e + 1), String(e - 1), String(e * 10)],
    why,
  );
}
function m5PairExp() {
  const r = mk(function () {
    const a = ri(2, 5),
      b = ri(2, 5),
      plus = chance(0.35);
    if (a === b) return null;
    return plus ? [A(a + 3, P(b, 2)), P(A(a + 3, b), 2)] : [M(a, P(b, 2)), P(M(a, b), 2)];
  });
  return [
    calcN(r[0], "Berechne. Achte auf die Hochzahl.", "Die Hochzahl gehört nur zu der Zahl direkt davor."),
    calcN(r[1], "Jetzt mit Klammern. Berechne.", "Mit Klammern gehört die Hochzahl zum Ergebnis der ganzen Klammer."),
  ];
}
function m5PairBracket() {
  const minus = chance(0.6),
    b = ri(2, 5),
    a = minus ? b + ri(2, 8) : ri(2, 7),
    o = minus ? "−" : "+";
  const t1 = P(O(o, a, b), 2),
    t2 = O(o, P(a, 2), P(b, 2));
  return [
    calcN(t1, "Berechne. Erst die Klammer, dann die Potenz."),
    calcN(
      t2,
      "Jetzt bekommt jede Zahl ihre eigene Hochzahl. Berechne.",
      "Die Hochzahl darfst du nicht auf beide Zahlen verteilen: " + str(t1) + " ist nicht " + str(t2) + ".",
    ),
  ];
}
/* At most one equation per topic, so that two options do not give each other away. */
function m5TrueFalse() {
  return mk(function () {
    const n = powPair(1000, 5),
      b = n.b,
      e = n.e,
      pw = powStr(b, e),
      a = ri(2, 5),
      c = ri(2, 5),
      x = ri(6, 12),
      y = ri(2, 5),
      z = ri(2, 5),
      g = ri(3, 9),
      h = ri(2, 6),
      m = powPair(300, 4);
    const topics = [
      [
        [pw + " = " + n.v, true],
        [pw + " = " + b * e, false],
      ],
      [
        [powStr(m.b, m.e) + " = " + prodStr(m.b, m.e), true],
        [powStr(m.b, m.e) + " = " + prodStr(m.e, m.b > 6 ? 2 : m.b), false],
      ],
      [
        [a + " · " + c + "² = " + a * c * c, true],
        [a + " · " + c + "² = " + a * c * a * c, false],
      ],
      [
        ["(" + x + " − " + y + ")² = " + (x - y) * (x - y), true],
        ["(" + x + " − " + y + ")² = " + (x * x - y * y), false],
      ],
      [
        ["10" + SUP[z] + " = " + Math.pow(10, z), true],
        ["10" + SUP[z] + " = " + 10 * z, false],
      ],
      [
        [g + "² = " + g + " · " + g, true],
        [g + "² = " + g + " · 2", false],
      ],
      [
        [h + " + " + c + "² = " + (h + c * c), true],
        [h + " + " + c + "² = " + (h + c) * (h + c), false],
      ],
      [
        ["2³ = 3²", false],
        ["2⁵ = 5²", false],
        ["2⁴ = 4²", true],
      ],
    ];
    const opts = sample(topics, 5).map(function (t) {
      return pick(t);
    });
    const nT = opts.filter(function (o) {
      return o[1];
    }).length;
    if (
      nT < 2 ||
      nT > 3 ||
      uniq(
        opts.map(function (o) {
          return o[0].split(" = ")[0];
        }),
      ).length < 5
    )
      return null;
    return MS(
      "Tippe alle richtigen Gleichungen an.",
      "Was stimmt?",
      opts,
      "Der Exponent sagt, wie oft die Basis als Faktor vorkommt. Er gehört nur zu der Zahl direkt davor.",
    );
  });
}

/* ================= m6 Error detective ================= */
const RULES4 = [
  "Klammern zuerst",
  "Potenzen vor Punkt- und Strichrechnung",
  "Punktrechnung vor Strichrechnung",
  "Bei gleicher Stufe von links nach rechts",
];
const RULEWHY = [
  "Klammern rechnest du zuerst aus.",
  "Potenzen kommen vor Punkt- und Strichrechnung.",
  "Punktrechnung kommt vor Strichrechnung.",
  "Bei gleicher Stufe rechnest du von links nach rechts.",
];
const ONLY_RESULT = " Ein Ergebnis allein beschreibt den Fehler nicht.";
/* Replaces the first number of the term (read from the left) with another subterm. */
function replaceFirst(x, node) {
  let done = false;
  const go = function (n) {
    if (done) return n;
    if (isNum(n)) {
      done = true;
      return node;
    }
    if (n.par !== undefined) return { par: go(n.par) };
    if (n.op === "^") return { op: "^", l: go(n.l), r: n.r };
    const l = go(n.l);
    return { op: n.op, l: l, r: go(n.r) };
  };
  return go(x);
}
function firstNum(x) {
  return isNum(x) ? x : firstNum(x.par !== undefined ? x.par : x.l);
}
/* A bracket with the value v, for example (17 + 8) or (31 − 6). */
function bracketFor(v, avoid) {
  return tryN(60, function () {
    const plus = v >= 7 && chance(0.6),
      q = plus ? ri(2, v - 2) : ri(2, 9),
      p = plus ? v - q : v + q;
    return p !== q && avoid.indexOf(p) < 0 && avoid.indexOf(q) < 0 ? K(O(plus ? "+" : "−", p, q)) : null;
  });
}
function numbersIn(x) {
  return toks(x)
    .filter(function (u) {
      return /^\d/.test(u.s);
    })
    .map(function (u) {
      return parseInt(u.s, 10);
    });
}
/* A calculation with exactly one mistake. kinds: pow-times, pow-plus, pow-def, pow-bracket, point, left, bracket, minusbracket.
   mode: "plain" mistake on line 2, "pre" one right step before it (mistake on line 3), "post" right steps after it. */
function errCalc(kind, who, mode) {
  return mk(function () {
    const a = ri(2, 9),
      b = ri(2, 6),
      c = ri(2, 9);
    let t,
      w,
      lines,
      desc,
      bad,
      alt,
      ruleIdx = -1,
      why,
      st,
      im = false,
      canPre = false,
      canPost = false;
    if (kind === "pow-times") {
      const x = ri(2, 5),
        y = ri(2, 5);
      if (x === y) return null;
      t = M(x, P(y, 2));
      w = P(M(x, y), 2);
      im = true;
      ruleIdx = 1;
      canPre = true;
      canPost = true;
      desc = who + " hat zuerst " + x + " · " + y + " gerechnet. Die Potenz kommt aber zuerst.";
      bad = who + " hat " + y + "² falsch ausgerechnet.";
      alt = who + " hat die Klammern vergessen.";
    } else if (kind === "pow-plus") {
      if (a === b) return null;
      t = A(a, P(b, 2));
      w = P(A(a, b), 2);
      im = true;
      ruleIdx = 1;
      canPre = true;
      canPost = true;
      desc = who + " hat zuerst " + a + " + " + b + " gerechnet. Die Potenz kommt aber zuerst.";
      bad = who + " hat " + b + "² falsch ausgerechnet.";
      alt = who + " hat von rechts nach links gerechnet.";
    } else if (kind === "pow-def") {
      const n = powPair(700, 5);
      t = P(n.b, n.e);
      w = M(n.b, n.e);
      lines = [str(t), "= " + str(w), "= " + n.b * n.e];
      st = powSteps(n.b, n.e);
      desc =
        who +
        " hat die Basis mit dem Exponenten multipliziert. " +
        str(t) +
        " bedeutet aber " +
        prodStr(n.b, n.e) +
        ".";
      bad = who + " hat Basis und Exponent vertauscht.";
      alt = who + " hat die Reihenfolge der Rechenschritte vertauscht.";
      why = "Eine Potenz ist ein Produkt aus gleichen Faktoren: " + str(t) + " = " + prodStr(n.b, n.e) + ".";
    } else if (kind === "pow-bracket") {
      const o = pick(["−", "+"]),
        y = ri(2, 5),
        x = o === "−" ? y + ri(2, 7) : ri(2, 7);
      if (x === y) return null;
      t = P(O(o, x, y), 2);
      w = O(o, P(x, 2), P(y, 2));
      ruleIdx = 0;
      lines = [str(t), "= " + str(w), "= " + x * x + " " + o + " " + y * y, "= " + val(w)];
      desc = who + " hat die Hochzahl auf beide Zahlen verteilt. Die Klammer kommt aber zuerst.";
      bad = who + " hat " + x + " " + o + " " + y + " falsch ausgerechnet.";
      alt = who + " hat zuerst die Klammer ausgerechnet. Die Potenz kommt aber zuerst.";
    } else if (kind === "point") {
      const v = ri(1, 4);
      if (v === 1) {
        t = S(b * c + ri(2, 30), M(b, c));
        w = regroup(t);
      } else if (v === 2) {
        t = A(a, M(b, c));
        w = regroup(t);
      } else if (v === 3) {
        t = A(a, D(b * c, c));
        w = regroup(t);
      } else {
        t = S(A(a, M(b, c)), ri(1, 9));
        w = S(M(A(a, b), c), t.r);
      }
      im = true;
      ruleIdx = 2;
      canPre = v < 4;
      canPost = v < 4;
      desc = who + " hat zuerst " + str(nextTok(w).n) + " gerechnet. Punktrechnung kommt aber vor Strichrechnung.";
      bad = who + " hat " + str(nextTok(t).n) + " falsch ausgerechnet.";
      alt = who + " hat von rechts nach links gerechnet.";
    } else if (kind === "left") {
      const v = ri(1, 3);
      if (v === 1) {
        const x = ri(30, 90),
          y = ri(5, 20),
          z = ri(3, 15);
        if (y === z) return null;
        t = A(S(x, y), z);
        w = S(x, A(y, z));
      } else if (v === 2) {
        const y = ri(2, 5),
          z = ri(2, 5),
          x = y * z * ri(2, 9);
        if (y === z) return null;
        t = M(D(x, y), z);
        w = D(x, M(y, z));
      } else {
        const x = ri(30, 90),
          y = ri(8, 25),
          z = ri(2, 7);
        if (y === 2 * z) return null;
        t = S(S(x, y), z);
        w = S(x, S(y, z));
      }
      im = true;
      ruleIdx = 3;
      canPre = true;
      canPost = v !== 2;
      desc =
        who +
        " hat zuerst " +
        str(nextTok(w).n) +
        " gerechnet. Bei gleicher Stufe rechnet man aber von links nach rechts.";
      bad = who + " hat " + str(nextTok(t).n) + " falsch ausgerechnet.";
      alt = who + " hat die Regel „Punkt vor Strich“ nicht beachtet.";
    } else if (kind === "bracket") {
      const o = pick(["+", "−"]),
        y = o === "+" ? ri(2, 9) : ri(8, 15),
        z = ri(2, 6);
      if (uniq([a, y, z]).length < 3) return null;
      t = M(a, O(o, y, z));
      w = O(o, M(a, y), z);
      im = true;
      ruleIdx = 0;
      canPost = true;
      desc = who + " hat die Klammer nicht beachtet und zuerst " + a + " · " + y + " gerechnet.";
      bad = who + " hat " + y + " " + o + " " + z + " falsch ausgerechnet.";
      alt = who + " hat von rechts nach links gerechnet.";
    } else {
      /* Minus bracket expanded wrongly. With "pre" there is a product in front that is worked out correctly first. */
      const y = ri(5, 20),
        z = ri(3, 12),
        x = mode === "pre" ? ri(4, 9) * ri(5, 9) : y + z + ri(3, 40);
      if (x <= y + z + 1 || y === z) return null;
      t = S(x, A(y, z));
      w = A(S(x, y), z);
      const res = brChainOf(x, y, z);
      lines = [str(t), "= " + str(w)].concat(steps(w).slice(1));
      if (mode === "pre") {
        const fs = divs(x, 4, 9).filter(function (f) {
          return x / f >= 5 && x / f <= 9 && f !== x / f;
        });
        if (!fs.length) return null;
        const f = pick(fs);
        lines = [f + " · " + x / f + " − (" + y + " + " + z + ")", "= " + str(t)].concat(lines.slice(1));
      }
      st = res;
      desc = who + " hat die Klammer weggelassen, ohne das Rechenzeichen in der Klammer umzudrehen.";
      bad = who + " hat " + y + " + " + z + " falsch ausgerechnet.";
      alt = who + " hat zuerst die Klammer ausgerechnet. Das darf man hier nicht.";
      why = "Steht ein Minus vor der Klammer, drehst du beim Auflösen die Rechenzeichen in der Klammer um.";
      if (!ok(t) || !ok(w)) return null;
      return {
        t: mode === "pre" ? null : t,
        q: lines[0],
        v: val(t),
        lines: lines,
        idx: mode === "pre" ? 2 : 1,
        desc: desc,
        wrong: [bad, "Das Ergebnis " + val(w) + " ist falsch.", alt],
        ruleIdx: -1,
        why: why,
        steps: mode === "pre" ? [lines[0], "= " + str(t)].concat(res.slice(1)) : res,
        who: who,
      };
    }
    if (!ok(t) || !ok(w) || val(t) === val(w) || val(w) > 999 || val(t) > 999) return null;
    let T = t,
      idx = 1;
    if (mode === "post" && canPost) {
      const c2 = ri(2, 20);
      if (numbersIn(t).indexOf(c2) >= 0) return null;
      T = A(t, c2);
      w = A(w, c2);
      lines = [str(T)].concat(steps(w).slice(1));
    } else if (mode === "pre" && canPre) {
      const kl = bracketFor(firstNum(t), numbersIn(t));
      if (!kl) return null;
      T = replaceFirst(t, kl);
      idx = 2;
      lines = [str(T), "= " + str(t)].concat(steps(w).slice(1));
      if (steps(T)[1] !== "= " + str(t)) return null;
    } else if (im) lines = [str(t)].concat(steps(w).slice(1));
    if (val(w) > 999 || val(T) === val(w)) return null;
    return {
      t: T,
      q: str(T),
      v: val(T),
      lines: lines,
      idx: idx,
      desc: desc,
      wrong: [bad, "Das Ergebnis " + val(w) + " ist falsch.", alt],
      ruleIdx: ruleIdx,
      why: why || RULEWHY[ruleIdx],
      steps: T === t && st ? st : steps(T),
      who: who,
    };
  });
}
/* Steps with a correctly expanded minus bracket: x − (y + z) = x − y − z = … */
function brChainOf(x, y, z) {
  const ch = [
    ["+", x],
    ["−", y],
    ["−", z],
  ];
  return [x + " − (" + y + " + " + z + ")", "= " + chStr(ch)].concat(chLines(ch));
}
/* The mistake is not in the first step. mode: "plain" line 3 of 4, "pre" line 4 of 5, "post" line 3 of 5. */
function errLate(who, mode) {
  return mk(function () {
    const a = ri(4, 12),
      b = ri(2, 5),
      c = ri(2, 6),
      d = ri(2, 9),
      v = mode === "pre" ? pick([1, 2, 4]) : ri(1, 4);
    let t;
    if (v === 1) t = A(a, M(b, P(c, 2)));
    else if (v === 2) {
      const x = pick([4, 6, 8, 10]);
      t = S(pick([100, 120, 150]), D(P(x, 2), pick([2, 4])));
    } else if (v === 3) t = S(M(b, A(c, d)), ri(2, 9));
    else t = A(S(b * c + d + ri(5, 40), M(b, c)), d);
    if (!ok(t)) return null;
    const used = numbersIn(t);
    if (uniq(used).length < used.length) return null;
    const t1 = stepOnce(t);
    if (isNum(t1) || isNum(t1.l) === isNum(t1.r)) return null;
    let w = regroup(t1);
    if (!ok(w) || val(w) === val(t) || val(w) > 999 || val(w) < 1) return null;
    const f = flat3(t1),
      same = prec(f.o[0]) === prec(f.o[1]),
      ruleIdx = same ? 3 : 2,
      first = innerOf(w);
    let T = t,
      lines,
      idx = 2;
    if (mode === "pre") {
      const kl = bracketFor(firstNum(t), used);
      if (!kl) return null;
      T = replaceFirst(t, kl);
      idx = 3;
      if (steps(T)[1] !== "= " + str(t)) return null;
      lines = [str(T), "= " + str(t), "= " + str(t1)].concat(steps(w).slice(1));
    } else if (mode === "post") {
      const e2 = ri(2, 20);
      if (used.indexOf(e2) >= 0) return null;
      T = A(t, e2);
      w = A(w, e2);
      lines = [str(T), "= " + str(A(t1, e2))].concat(steps(w).slice(1));
      if (steps(T)[1] !== lines[1]) return null;
    } else lines = [str(t), "= " + str(t1)].concat(steps(w).slice(1));
    const lineNo = ["", "ersten", "zweiten", "dritten", "vierten"];
    return {
      t: T,
      q: str(T),
      v: val(T),
      lines: lines,
      idx: idx,
      desc:
        who +
        " hat in der " +
        lineNo[idx + 1] +
        " Zeile zuerst " +
        str(first) +
        " gerechnet. " +
        (same
          ? "Bei gleicher Stufe rechnet man aber von links nach rechts."
          : "Punktrechnung kommt aber vor Strichrechnung."),
      wrong: [
        who + " hat in der " + lineNo[idx] + " Zeile " + str(nextTok(t).n) + " falsch ausgerechnet.",
        "Das Ergebnis " + val(w) + " ist falsch.",
        who + " hat in der letzten Zeile falsch gerechnet.",
      ],
      ruleIdx: ruleIdx,
      why: RULEWHY[ruleIdx],
      steps: steps(T),
      who: who,
    };
  });
}
function errTriple(e) {
  const scene = { k: "calc", who: e.who, lines: e.lines };
  return [
    F(e.who + " rechnet. Tippe die Zeile mit dem Fehler an.", "", e.lines, [e.idx], e.why, { rows: true }),
    C("Welcher Satz beschreibt den Fehler?", e.lines[0], e.desc, shuffle(e.wrong), e.why + ONLY_RESULT, {
      scene: scene,
    }),
    N("Rechne jetzt richtig.", e.q, e.v, e.why, e.steps, { scene: scene }),
  ];
}
function digs(n) {
  return String(n).split("").map(Number);
}
function subErr(len, kind) {
  return mk(function () {
    const lo = Math.pow(10, len - 1),
      a = ri(3 * lo, 10 * lo - 1),
      b = ri(lo, a - 2 * lo);
    const X = digs(a),
      Y = digs(b);
    if (Y.length !== len || X[0] - Y[0] < 2) return null;
    let borrow = 0,
      five = false;
    const res = X.map(function (x, i) {
      if (x < Y[i]) {
        borrow++;
        if (Y[i] - x === 5) five = true;
        return kind === "smaller" ? Y[i] - x : x + 10 - Y[i];
      }
      return x - Y[i];
    }).join("");
    if (five || borrow < (kind === "smaller" || len >= 5 ? 2 : 1) || (X[1] < Y[1] && len < 5 && chance(0.5)))
      return null;
    const good = String(a - b);
    if (good.length !== len || res === good) return null;
    const wrongIdx = [];
    for (let i = 0; i < len; i++) if (res[i] !== good[i]) wrongIdx.push(i);
    return { a: a, b: b, res: res, good: a - b, idx: wrongIdx, kind: kind, borrow: borrow };
  });
}
const WSUB =
  "Reicht die obere Ziffer nicht, rechnest du mit 10 mehr und schreibst eine kleine 1 unten in die nächste Spalte.";
function subTriple(len) {
  const who = kid(),
    e = subErr(len, pick(["smaller", "carry"])),
    scene = { k: "col", who: who, op: "−", a: e.a, b: e.b, res: e.res };
  const dK = who + " hat immer die kleinere Ziffer von der größeren abgezogen, auch wenn die größere unten steht.";
  const dU =
    who +
    " hat mit 10 mehr gerechnet, aber " +
    (e.kind === "carry" && e.borrow === 1
      ? "die kleine 1 in der nächsten Spalte"
      : "die kleinen Einsen in den nächsten Spalten") +
    " vergessen.";
  const why =
    e.kind === "smaller"
      ? "Reicht die obere Ziffer nicht, darfst du nicht einfach umdrehen. Du rechnest mit 10 mehr und schreibst eine kleine 1 unten in die nächste Spalte."
      : "Hast du mit 10 mehr gerechnet, steht eine kleine 1 unten in der nächsten Spalte. Dort ziehst du 1 mehr ab.";
  return [
    F(
      who + " hat schriftlich subtrahiert. Tippe eine falsche Ziffer im Ergebnis an.",
      e.a + " − " + e.b + " = " + e.res,
      e.res.split(""),
      e.idx,
      why,
      { scene: scene },
    ),
    C(
      "Welcher Satz beschreibt den Fehler?",
      e.a + " − " + e.b + " = " + e.res,
      e.kind === "smaller" ? dK : dU,
      [
        e.kind === "smaller" ? dU : dK,
        who + " hat addiert statt subtrahiert.",
        "Das Ergebnis " + e.res + " ist falsch.",
      ],
      why + ONLY_RESULT,
      { scene: scene },
    ),
    {
      t: "w",
      hint: "Rechne jetzt richtig. Tippe auch die Überträge an.",
      q: e.a + " − " + e.b,
      op: "−",
      a: e.a,
      b: e.b,
      why: WSUB,
      steps: [e.a + " − " + e.b, "= " + e.good],
      scene: scene,
    },
  ];
}
/* Three kinds of error: a 0 inside the result is missing, the 0 at the end is missing, one digit is wrong. */
function divErr(two) {
  return mk(function () {
    const d = two ? pick([12, 15, 16, 18, 24, 25]) : ri(3, 9),
      x = function () {
        return ri(1, 9);
      },
      flaw = pick(["middle", "middle", "end", "digit"]);
    let Q, wrong;
    if (flaw === "middle") {
      const qs = pick(["x0x", "xx0x", "x0xx"])
        .split("")
        .map(function (ch) {
          return ch === "0" ? 0 : x();
        });
      Q = Number(qs.join(""));
      wrong = Number(
        qs
          .filter(function (z) {
            return z !== 0;
          })
          .join(""),
      );
    } else if (flaw === "end") {
      wrong = Number(pick(["xx", "xxx"]).split("").map(x).join(""));
      Q = wrong * 10;
    } else {
      const qs = pick(two ? ["xx", "xxx"] : ["xxx", "xxxx"])
          .split("")
          .map(x),
        i = ri(0, qs.length - 1),
        ws = qs.slice();
      ws[i] = qs[i] === 9 ? 8 : qs[i] === 1 ? 2 : qs[i] + pick([-1, 1]);
      Q = Number(qs.join(""));
      wrong = Number(ws.join(""));
    }
    const a = Q * d;
    if (a > 99999 || a < 300 || (two && a < 10000 && chance(0.5))) return null;
    return { a: a, d: d, Q: Q, wrong: wrong, flaw: flaw };
  });
}
const WDIV = {
  middle:
    "Passt der Divisor nicht in die Zahl, schreibst du eine 0 ins Ergebnis und holst die nächste Ziffer herunter.",
  end: "Auch die letzte Ziffer musst du herunterholen. Ist nichts mehr zu verteilen, schreibst du eine 0 ins Ergebnis.",
  digit: "Prüfe jede Ziffer des Ergebnisses mit dem Einmaleins.",
};
function divTriple(two) {
  const who = kid(),
    e = divErr(two),
    text = e.a + " : " + e.d + " = " + e.wrong,
    scene = { k: "col", who: who, text: text };
  const descs = {
    middle: who + " hat eine 0 mitten im Ergebnis vergessen.",
    end: who + " hat die 0 am Ende des Ergebnisses vergessen.",
    digit: who + " hat eine Ziffer im Ergebnis falsch berechnet.",
  };
  const others = ["middle", "end", "digit"]
    .filter(function (k) {
      return k !== e.flaw;
    })
    .map(function (k) {
      return descs[k];
    });
  return [
    N(
      "Prüfe das Ergebnis mit der Probe. Rechne schriftlich auf Papier.",
      e.wrong + " · " + e.d,
      e.wrong * e.d,
      "Die Probe ergibt " + e.wrong * e.d + " und nicht " + e.a + ". Das Ergebnis " + e.wrong + " stimmt also nicht.",
      [e.wrong + " · " + e.d, "= " + e.wrong * e.d],
      { scene: scene },
    ),
    C(
      "Welcher Satz beschreibt den Fehler?",
      text,
      descs[e.flaw],
      others.concat(["Das Ergebnis " + e.wrong + " ist falsch."]),
      WDIV[e.flaw] + ONLY_RESULT,
      { scene: scene },
    ),
    N(
      "Rechne jetzt richtig. Rechne schriftlich auf Papier.",
      e.a + " : " + e.d,
      e.Q,
      WDIV[e.flaw] + " Probe: " + e.Q + " · " + e.d + " = " + e.a + ".",
      [e.a + " : " + e.d, "= " + e.Q],
      { scene: scene },
    ),
  ];
}
const ERR_ALL = ["pow-times", "pow-plus", "pow-def", "pow-bracket", "point", "left", "bracket", "minusbracket"];
function pickMode() {
  return pick(["plain", "pre", "pre", "post"]);
}
function m6RightWrong() {
  const who = kid();
  if (chance(0.5)) {
    const t = pick([
      tPoint,
      tLeft,
      tBracket,
      function () {
        return tPower(false, true);
      },
    ])();
    return CK(
      "Hat " + who + " richtig gerechnet?",
      str(t),
      ["Ja, alles stimmt.", "Nein, da steckt ein Fehler."],
      0,
      whyFirst(t) + " " + who + " hat alles richtig gemacht.",
      { scene: { k: "calc", who: who, lines: steps(t) } },
    );
  }
  const e = chance(0.3) ? errLate(who, "plain") : errCalc(pick(ERR_ALL), who, pickMode());
  return CK(
    "Hat " + who + " richtig gerechnet?",
    e.lines[0],
    ["Ja, alles stimmt.", "Nein, da steckt ein Fehler."],
    1,
    e.desc,
    { scene: { k: "calc", who: who, lines: e.lines } },
  );
}
function m6WhichRule() {
  const who = kid(),
    e = chance(0.25)
      ? errLate(who, pick(["plain", "pre"]))
      : errCalc(pick(["pow-times", "pow-plus", "pow-bracket", "point", "left", "bracket"]), who, pickMode());
  return CK(
    "Gegen welche Regel hat " + who + " verstoßen?",
    e.lines[0],
    RULES4,
    e.ruleIdx,
    "Verletzt wurde die Regel „" + RULES4[e.ruleIdx] + "“. Richtig ist: " + e.steps.join(" ") + ".",
    { scene: { k: "calc", who: who, lines: e.lines } },
  );
}
/* The mistake is on line 2, 3 or 4. */
function m6WrongLine() {
  const who = kid(),
    v = ri(1, 3),
    e =
      v === 1
        ? mk(function () {
            const c = errCalc(pick(["pow-times", "pow-plus", "point", "bracket"]), who, "post");
            return c.lines.length >= 4 ? c : null;
          })
        : errLate(who, v === 2 ? "plain" : "pre");
  return F(
    who + " rechnet. Tippe die Zeile mit dem Fehler an.",
    "",
    e.lines,
    [e.idx],
    e.why + " Richtig ist: " + e.steps.join(" ") + ".",
    { rows: true },
  );
}

/* ================= m7 Swapping and regrouping ================= */
const LAWS = {
  ka: {
    name: "Kommutativgesetz der Addition",
    vars: "a, b",
    f: "a + b = b + a",
    l: "a + b",
    r: "b + a",
    bad: "a + b = b · a",
    less: "a",
    rw: ["a + b", "a · b", "b − a"],
    why: "Beim Kommutativgesetz der Addition werden die Summanden vertauscht.",
  },
  km: {
    name: "Kommutativgesetz der Multiplikation",
    vars: "a, b",
    f: "a · b = b · a",
    l: "a · b",
    r: "b · a",
    bad: "a · b = b + a",
    less: "a",
    rw: ["a · b", "b + a", "b : a"],
    why: "Beim Kommutativgesetz der Multiplikation werden die Faktoren vertauscht.",
  },
  aa: {
    name: "Assoziativgesetz der Addition",
    vars: "a, b, c",
    f: "(a + b) + c = a + (b + c) = a + b + c",
    l: "(a + b) + c",
    r: "a + (b + c)",
    tail: " = a + b + c",
    less: "a, b",
    rw: ["a + (b · c)", "(a − b) + c", "a · (b + c)"],
    hard: ["(a + b) + c = a + (b · c) = a + b + c", "(a + b) + c = a + (b + c) = a + b · c"],
    why: "Beim Assoziativgesetz bleiben die Zahlen an ihrem Platz. Nur die Klammern werden versetzt.",
  },
  am: {
    name: "Assoziativgesetz der Multiplikation",
    vars: "a, b, c",
    f: "(a · b) · c = a · (b · c) = a · b · c",
    l: "(a · b) · c",
    r: "a · (b · c)",
    tail: " = a · b · c",
    less: "a, b",
    rw: ["a · (b + c)", "(a + b) · c", "a + (b · c)"],
    hard: ["(a · b) · c = a · (b + c) = a · b · c", "(a · b) · c = a · (b · c) = a · b + c"],
    why: "Beim Assoziativgesetz bleiben die Zahlen an ihrem Platz. Nur die Klammern werden versetzt.",
  },
  na: {
    name: "Neutrales Element der Addition",
    vars: "a",
    f: "a + 0 = 0 + a = a",
    l: "a + 0 = 0 + a",
    r: "a",
    bad: "a + 0 = 0 + a = 0",
    less: null,
    rw: ["0", "1", "a + 1"],
    why: "Addierst du 0, bleibt die Zahl gleich. 0 ist das neutrale Element der Addition.",
  },
  nm: {
    name: "Neutrales Element der Multiplikation",
    vars: "a",
    f: "a · 1 = 1 · a = a",
    l: "a · 1 = 1 · a",
    r: "a",
    bad: "a · 1 = 1 · a = 1",
    less: null,
    rw: ["1", "0", "a + 1"],
    why: "Multiplizierst du mit 1, bleibt die Zahl gleich. 1 ist das neutrale Element der Multiplikation.",
  },
};
function lawExample(k) {
  const a = ri(31, 48),
    b = ri(13, 29),
    c = ri(2, 11),
    x = ri(11, 25),
    y = ri(6, 9),
    z = ri(2, 5);
  if (k === "ka") return a + " + " + (b === a ? b + 1 : b) + " = " + (b === a ? b + 1 : b) + " + " + a;
  if (k === "km") return x + " · " + (y === x ? y + 1 : y) + " = " + (y === x ? y + 1 : y) + " · " + x;
  if (k === "aa") return "(" + a + " + " + b + ") + " + c + " = " + a + " + (" + b + " + " + c + ")";
  if (k === "am") return "(" + x + " · " + y + ") · " + z + " = " + x + " · (" + y + " · " + z + ")";
  if (k === "na") return chance(0.5) ? a + " + 0 = " + a : "0 + " + a + " = " + a;
  return chance(0.5) ? a + " · 1 = " + a : "1 · " + a + " = " + a;
}
function m7RecogniseLaw() {
  const k = pick(["ka", "km", "aa", "am", "ka", "km", "aa", "am", "na", "nm"]),
    L = LAWS[k];
  const others =
    k[0] === "n"
      ? [LAWS[k === "na" ? "nm" : "na"].name, LAWS[k === "na" ? "ka" : "km"].name, LAWS[k === "na" ? "aa" : "am"].name]
      : ["ka", "km", "aa", "am"]
          .filter(function (x) {
            return x !== k;
          })
          .map(function (x) {
            return LAWS[x].name;
          });
  return C("Welches Gesetz passt zu dieser Gleichung?", lawExample(k), L.name, others, L.why);
}
function m7FindLaw() {
  const k = pick(["ka", "km", "aa", "am"]),
    L = LAWS[k];
  return C(
    "Wähle die passende Umformung.",
    "Wo wurde das " + L.name + " benutzt?",
    lawExample(k),
    ["ka", "km", "aa", "am"]
      .filter(function (x) {
        return x !== k;
      })
      .map(lawExample),
    L.why,
  );
}
function lawTitle(k) {
  const L = LAWS[k];
  return k[0] === "n"
    ? k === "na"
      ? "0 ist das neutrale Element der Addition"
      : "1 ist das neutrale Element der Multiplikation"
    : L.name;
}
function m7Formula(hard) {
  const k = hard ? pick(["aa", "am"]) : pick(["ka", "km", "aa", "am", "na", "nm"]),
    L = LAWS[k];
  const right = "Für alle " + L.vars + " ∈ ℕ gilt: " + L.f;
  /* Every distractor is the full form with exactly the one intended mistake. */
  const exists = "Für alle " + L.vars + " ∈ ℕ gibt es: " + L.f,
    withoutBr = L.less ? "Für alle " + L.less + " ∈ ℕ gilt: " + L.f : null;
  let wrong;
  /* Boss: always includes an equation in which only one operator is wrong. */
  if (hard)
    wrong = ["Für alle " + L.vars + " ∈ ℕ gilt: " + pick(L.hard)].concat(
      sample([exists, withoutBr, "Für alle " + L.less + " ∈ ℕ gibt es: " + L.f], 2),
    );
  else if (k[0] === "a") wrong = [exists, withoutBr, "Für alle " + L.less + " ∈ ℕ gibt es: " + L.f];
  else {
    wrong = [exists, "Für alle " + L.vars + " ∈ ℕ gilt: " + L.bad, "Für manche " + L.vars + " ∈ ℕ gilt: " + L.f];
    if (withoutBr) wrong.push(withoutBr);
    wrong = shuffle(wrong);
  }
  return C(
    "Welche Schreibweise ist richtig und vollständig?",
    lawTitle(k),
    right,
    wrong,
    "Ein Gesetz beginnt mit „Für alle " + L.vars + " ∈ ℕ gilt:“. Alle Buchstaben werden genannt, und es heißt „gilt“.",
  );
}
function m7FormulaGap() {
  const k = pick(["ka", "km", "aa", "am", "na", "nm"]),
    L = LAWS[k],
    v = ri(1, 3);
  if (v === 1)
    return C(
      "Welches Wort fehlt?",
      "Für alle " + L.vars + " ∈ ℕ … " + L.f,
      "gilt:",
      ["gibt es:", "ist:", "heißt:"],
      "In der Mathematik sagt man: Ein Gesetz gilt. Es heißt „Für alle … gilt:“.",
    );
  if (v === 2) {
    const w =
      L.vars === "a, b, c"
        ? ["a, b", "a", "a, c"]
        : L.vars === "a, b"
          ? ["a", "a, b, c", "b"]
          : ["a, b", "a, b, c", "0"];
    return C(
      "Welche Buchstaben fehlen?",
      "Für alle … ∈ ℕ gilt: " + L.f,
      L.vars,
      w,
      "Nenne jeden Buchstaben, der in der Gleichung vorkommt: " + L.vars + ".",
    );
  }
  return C(
    "Wie geht die Gleichung weiter? (" + lawTitle(k) + ")",
    "Für alle " + L.vars + " ∈ ℕ gilt: " + L.l + " = …" + (L.tail || ""),
    L.r,
    L.rw,
    L.why,
  );
}
function m7Words() {
  const commut = pick(["Addition", "Multiplikation"]),
    nk = pick(["Subtraktion", "Division", "Potenzieren"]);
  const Q = [
    [
      "Was bedeutet „kommutativ“?",
      "vertauschbar",
      ["verbindbar", "teilbar", "umkehrbar"],
      "Kommutativ heißt vertauschbar. Das Wort kommt vom lateinischen „commutare“: vertauschen.",
    ],
    [
      "Was darfst du nach dem Kommutativgesetz der Addition?",
      "die Summanden vertauschen",
      ["die Rechenzeichen umdrehen", "Minuend und Subtrahend vertauschen", "ein Plus durch ein Mal ersetzen"],
      LAWS.ka.why,
    ],
    [
      "Was darfst du nach dem Kommutativgesetz der Multiplikation?",
      "die Faktoren vertauschen",
      ["Dividend und Divisor vertauschen", "die Rechenzeichen umdrehen", "Basis und Exponent vertauschen"],
      LAWS.km.why,
    ],
    [
      "Was darfst du nach dem Assoziativgesetz?",
      "Klammern beliebig setzen, versetzen oder weglassen",
      [
        "die Rechenzeichen in der Klammer umdrehen",
        "ein Minus in ein Plus ändern",
        "Punktrechnung und Strichrechnung vertauschen",
      ],
      "In reinen Summen und in reinen Produkten darfst du Klammern beliebig setzen, versetzen oder weglassen.",
    ],
    [
      "Welche Rechenart ist kommutativ?",
      commut,
      ["Subtraktion", "Division", "Potenzieren"],
      "Kommutativ sind nur die Addition und die Multiplikation.",
    ],
    [
      "Welche Rechenart ist nicht kommutativ?",
      nk,
      ["Addition", "Multiplikation"],
      "Subtraktion, Division und Potenzieren sind nicht kommutativ.",
    ],
    [
      "Für welche Rechenarten gilt das Assoziativgesetz?",
      "für die Addition und die Multiplikation",
      ["für die Subtraktion und die Division", "für alle vier Rechenarten", "nur für die Addition"],
      "Das Assoziativgesetz gilt für die Addition und für die Multiplikation.",
    ],
    [
      "Wie zeigst du, dass eine Rechenart nicht kommutativ ist?",
      "mit einem Gegenbeispiel",
      ["mit einem Rechenbaum", "mit einem Überschlag", "mit drei Beispielen, die stimmen"],
      "Ein einziges vollständiges Gegenbeispiel reicht, um zu zeigen, dass ein Gesetz nicht gilt.",
    ],
    ["Welche Zahl ist das neutrale Element der Addition?", "0", ["1", "10", "2"], LAWS.na.why],
    ["Welche Zahl ist das neutrale Element der Multiplikation?", "1", ["0", "10", "2"], LAWS.nm.why],
    [
      "Was ist ein Gegenbeispiel?",
      "ein Beispiel, bei dem die Regel nicht stimmt",
      [
        "ein Beispiel, bei dem die Regel stimmt",
        "eine Rechnung mit Klammern",
        "eine Aufgabe mit dem umgekehrten Rechenzeichen",
      ],
      "Ein Gegenbeispiel ist ein Beispiel, bei dem die Regel nicht stimmt.",
    ],
    [
      "Was passiert, wenn du eine Zahl mit 0 multiplizierst?",
      "Das Ergebnis ist immer 0.",
      ["Die Zahl bleibt gleich.", "Das Ergebnis ist immer 1.", "Das darf man nicht rechnen."],
      "Multiplizierst du mit 0, ist das Ergebnis immer 0.",
    ],
    [
      "Was bedeutet „Für alle a, b ∈ ℕ“?",
      "Die Gleichung stimmt für alle natürlichen Zahlen.",
      [
        "Die Gleichung stimmt nur für die Zahlen a und b.",
        "Die Gleichung stimmt für manche Zahlen.",
        "a und b müssen verschieden sein.",
      ],
      "ℕ ist die Menge der natürlichen Zahlen. „Für alle“ heißt: für jede natürliche Zahl.",
    ],
  ];
  const q = pick(Q);
  return C("Wähle die richtige Antwort.", q[0], q[1], q[2], q[3]);
}
function m7Holds() {
  const v = ri(1, 12),
    a = ri(12, 60),
    b = ri(3, 11),
    c = ri(2, 5),
    RF = ["Richtig", "Falsch"];
  const mkI = function (eq, good, why) {
    return CK("Richtig oder falsch?", eq, RF, good ? 0 : 1, why);
  };
  if (v === 1)
    return mkI(a + " + " + b + " = " + b + " + " + a, true, "Das stimmt. Es ist das Kommutativgesetz der Addition.");
  if (v === 2)
    return mkI(
      a + " · " + b + " = " + b + " · " + a,
      true,
      "Das stimmt. Es ist das Kommutativgesetz der Multiplikation.",
    );
  if (v === 3)
    return mkI(
      "(" + a + " + " + b + ") + " + c + " = " + a + " + (" + b + " + " + c + ")",
      true,
      "Das stimmt. Es ist das Assoziativgesetz der Addition.",
    );
  if (v === 4) {
    const x = ri(3, 15);
    return mkI(
      "(" + x + " · " + b + ") · " + c + " = " + x + " · (" + b + " · " + c + ")",
      true,
      "Das stimmt. Es ist das Assoziativgesetz der Multiplikation.",
    );
  }
  if (v === 5)
    return mkI(
      a + " − " + b + " = " + b + " − " + a,
      false,
      "Die Subtraktion ist nicht kommutativ: " +
        a +
        " − " +
        b +
        " = " +
        (a - b) +
        ", aber " +
        b +
        " − " +
        a +
        " geht in ℕ nicht.",
    );
  if (v === 6) {
    const x = b * c;
    return mkI(
      x + " : " + b + " = " + b + " : " + x,
      false,
      "Die Division ist nicht kommutativ: " +
        x +
        " : " +
        b +
        " = " +
        c +
        ", aber " +
        b +
        " : " +
        x +
        " geht in ℕ nicht.",
    );
  }
  if (v === 7) {
    const y = b + c + ri(1, 5),
      a = y + c + ri(1, 30);
    return mkI(
      "(" + a + " − " + y + ") − " + c + " = " + a + " − (" + y + " − " + c + ")",
      false,
      "Die Subtraktion ist nicht assoziativ: (" +
        a +
        " − " +
        y +
        ") − " +
        c +
        " = " +
        (a - y - c) +
        ", aber " +
        a +
        " − (" +
        y +
        " − " +
        c +
        ") = " +
        (a - y + c) +
        ".",
    );
  }
  if (v === 8) {
    const m = ri(2, 4),
      k = ri(1, 4),
      y = c * m,
      x = y * c * k;
    return mkI(
      "(" + x + " : " + y + ") : " + c + " = " + x + " : (" + y + " : " + c + ")",
      false,
      "Die Division ist nicht assoziativ: (" +
        x +
        " : " +
        y +
        ") : " +
        c +
        " = " +
        k +
        ", aber " +
        x +
        " : (" +
        y +
        " : " +
        c +
        ") = " +
        x / m +
        ".",
    );
  }
  if (v === 9) {
    const p = pick([
      [2, 3],
      [2, 5],
      [3, 4],
      [2, 6],
      [3, 5],
    ]);
    return mkI(
      powStr(p[0], p[1]) + " = " + powStr(p[1], p[0]),
      false,
      "Potenzieren ist nicht kommutativ: " +
        powStr(p[0], p[1]) +
        " = " +
        Math.pow(p[0], p[1]) +
        ", aber " +
        powStr(p[1], p[0]) +
        " = " +
        Math.pow(p[1], p[0]) +
        ".",
    );
  }
  if (v === 10) return mkI(a + " · 0 = " + a, false, "Multiplizierst du mit 0, ist das Ergebnis immer 0.");
  if (v === 11) return mkI(a + " + 0 = " + a, true, LAWS.na.why);
  return mkI("1 · " + a + " = " + a, true, LAWS.nm.why);
}
function m7Counterexample(hard) {
  const kind = hard ? pick(["sa", "da"]) : pick(["sk", "dk", "pk", "sa", "da"]);
  const why = "Ein vollständiges Gegenbeispiel zeigt beide Rechnungen. Man sieht: Es kommt nicht dasselbe heraus.";
  const hint = "Welches Gegenbeispiel ist vollständig und richtig?";
  if (kind === "sk") {
    const b = ri(3, 12),
      a = b + ri(2, 15);
    return C(
      hint,
      "Die Subtraktion ist nicht kommutativ.",
      a + " − " + b + " = " + (a - b) + ", aber " + b + " − " + a + " geht in ℕ nicht.",
      [
        a + " − " + b + " = " + (a - b),
        a + " + " + b + " = " + b + " + " + a,
        a + " − " + b + " = " + (a - b) + ", aber " + b + " − " + a + " = " + (a - b) + ".",
      ],
      why,
    );
  }
  if (kind === "dk") {
    const b = ri(2, 9),
      k = ri(2, 9),
      a = b * k;
    return C(
      hint,
      "Die Division ist nicht kommutativ.",
      a + " : " + b + " = " + k + ", aber " + b + " : " + a + " geht in ℕ nicht.",
      [
        a + " : " + b + " = " + k,
        a + " · " + b + " = " + b + " · " + a,
        a + " : " + b + " = " + k + ", aber " + b + " : " + a + " = " + k + ".",
      ],
      why,
    );
  }
  if (kind === "pk") {
    const p = pick([
        [2, 3],
        [2, 5],
        [3, 4],
        [2, 6],
        [3, 5],
        [2, 7],
      ]),
      x = powStr(p[0], p[1]),
      y = powStr(p[1], p[0]),
      vx = Math.pow(p[0], p[1]),
      vy = Math.pow(p[1], p[0]);
    return C(
      hint,
      "Potenzieren ist nicht kommutativ.",
      x + " = " + vx + ", aber " + y + " = " + vy + ".",
      [
        x + " = " + vx,
        p[0] + " · " + p[1] + " = " + p[1] + " · " + p[0],
        x + " = " + p[0] * p[1] + ", aber " + y + " = " + vy + ".",
      ],
      why,
    );
  }
  let a, b, c, x, y, L, Rr, o, zero;
  if (kind === "sa") {
    c = ri(2, 6);
    b = c + ri(2, 8);
    a = b + c + ri(1, 12);
    x = a - b - c;
    y = a - b + c;
    o = "−";
    zero = 0;
  } else {
    c = ri(2, 3);
    const m = ri(2, 4),
      k = ri(1, 4);
    b = c * m;
    a = b * c * k;
    x = k;
    y = a / m;
    o = ":";
    zero = 1;
  }
  L = "(" + a + " " + o + " " + b + ") " + o + " " + c;
  Rr = a + " " + o + " (" + b + " " + o + " " + c + ")";
  const opName = kind === "sa" ? "Subtraktion" : "Division";
  if (hard) {
    const z = kind === "sa" ? a - b : a / b;
    return C(
      "Wähle die richtige und vollständige Antwort.",
      "Ist die " + opName + " assoziativ?",
      "Nein. Gegenbeispiel: " + L + " = " + x + ", aber " + Rr + " = " + y + ".",
      [
        "Nein. Gegenbeispiel: " + L + " = " + x + ".",
        "Nein. Gegenbeispiel: " + L + " = " + y + ", aber " + Rr + " = " + x + ".",
        "Ja, denn (" +
          a +
          " " +
          o +
          " " +
          b +
          ") " +
          o +
          " " +
          zero +
          " = " +
          z +
          " und " +
          a +
          " " +
          o +
          " (" +
          b +
          " " +
          o +
          " " +
          zero +
          ") = " +
          z +
          ".",
      ],
      "Ein richtig gerechnetes Gegenbeispiel reicht. Ein Beispiel, das zufällig stimmt, beweist dagegen nichts.",
    );
  }
  const plus = kind === "sa" ? "+" : "·";
  return C(
    hint,
    "Die " + opName + " ist nicht assoziativ.",
    L + " = " + x + ", aber " + Rr + " = " + y + ".",
    [
      L + " = " + x,
      L + " = " + x + ", aber " + Rr + " = " + x + ".",
      "(" +
        a +
        " " +
        plus +
        " " +
        b +
        ") " +
        plus +
        " " +
        c +
        " = " +
        a +
        " " +
        plus +
        " (" +
        b +
        " " +
        plus +
        " " +
        c +
        ")",
    ],
    why,
  );
}
function m7Neutral() {
  const a = ri(12, 99),
    v = ri(1, 12),
    BOX = "□";
  const f = [
    [a + " + " + BOX + " = " + a, 0, 0],
    [BOX + " + " + a + " = " + a, 0, 0],
    [a + " · " + BOX + " = " + a, 1, 1],
    [BOX + " · " + a + " = " + a, 1, 1],
    [a + " · " + BOX + " = 0", 0, 2],
    [a + " · 1 = " + BOX, 2, 1],
    [a + " · 0 = " + BOX, 0, 2],
    [a + " + 0 = " + BOX, 2, 0],
    ["0 · " + a + " = " + BOX, 0, 2],
    ["1 · " + a + " = " + BOX, 2, 1],
    [a + " − " + BOX + " = " + a, 0, 3],
    [a + " : " + BOX + " = " + a, 1, 4],
  ][v - 1];
  const whys = [
    LAWS.na.why,
    LAWS.nm.why,
    "Multiplizierst du mit 0, ist das Ergebnis immer 0.",
    "Subtrahierst du 0, bleibt die Zahl gleich.",
    "Dividierst du durch 1, bleibt die Zahl gleich.",
  ];
  return CK("Welche Zahl gehört in das Kästchen?", f[0], ["0", "1", String(a), String(a + 1)], f[1], whys[f[2]]);
}
function m7ZeroProduct() {
  const a = ri(12, 99),
    b = ri(12, 99),
    v = ri(1, 8);
  const t =
    v === 1
      ? M(a, M(b, 0))
      : v === 2
        ? M(M(a, b), 0)
        : v === 3
          ? A(a, M(0, b))
          : v === 4
            ? M(M(1, a), 1)
            : v === 5
              ? A(M(a, 1), 0)
              : v === 6
                ? S(a, M(b, 0))
                : v === 7
                  ? M(0, A(a, b))
                  : A(M(a, 0), M(b, 1));
  const uses0 = v !== 4 && v !== 5;
  const st = v === 2 ? [str(t), "= " + a + " · (" + b + " · 0)", "= " + a + " · 0", "= 0"] : steps(t);
  return N(
    "Berechne. Schau genau hin, bevor du rechnest.",
    str(t),
    val(t),
    v === 8
      ? "Multiplizierst du mit 0, ist das Ergebnis 0. Multiplizierst du mit 1, bleibt die Zahl gleich."
      : uses0
        ? "Multiplizierst du mit 0, ist das Ergebnis immer 0."
        : "Multiplizierst du mit 1, bleibt die Zahl gleich.",
    st,
  );
}
const HELPERS = [
  [4, 25, 100],
  [8, 125, 1000],
  [2, 50, 100],
  [5, 20, 100],
  [2, 5, 10],
];
const ODD = [7, 9, 11, 13, 17, 19, 21, 23, 27, 31, 37, 43];
function m7AssocCalc() {
  const why = "Assoziativgesetz: Du darfst die Klammern versetzen. So entsteht eine runde Zahl.";
  if (chance(0.55)) {
    let h = pick(HELPERS);
    if (chance(0.5)) h = [h[1], h[0], h[2]];
    const x = pick(ODD),
      first = chance(0.5);
    const q = first ? "(" + x + " · " + h[0] + ") · " + h[1] : h[0] + " · (" + h[1] + " · " + x + ")";
    const st = first
      ? [q, "= " + x + " · (" + h[0] + " · " + h[1] + ")", "= " + x + " · " + h[2], "= " + x * h[2]]
      : [q, "= (" + h[0] + " · " + h[1] + ") · " + x, "= " + h[2] + " · " + x, "= " + x * h[2]];
    return N("Versetze die Klammern und rechne geschickt.", q, x * h[2], why, st);
  }
  const first = chance(0.5);
  /* The given bracket must not be round yet, otherwise there is nothing to regroup. */
  const nn = mk(function () {
    const Sm = pick([100, 100, 200]),
      p = nonRound(11, Sm - 11),
      q2 = Sm - p,
      x = nonRound(13, 88);
    return x !== p && x !== q2 && (x + p) % 10 && (x + q2) % 10 ? [Sm, p, q2, x] : null;
  });
  const Sm = nn[0],
    p = nn[1],
    q2 = nn[2],
    x = nn[3];
  const q = first ? "(" + x + " + " + p + ") + " + q2 : p + " + (" + q2 + " + " + x + ")";
  const st = first
    ? [q, "= " + x + " + (" + p + " + " + q2 + ")", "= " + x + " + " + Sm, "= " + (x + Sm)]
    : [q, "= (" + p + " + " + q2 + ") + " + x, "= " + Sm + " + " + x, "= " + (x + Sm)];
  return N("Versetze die Klammern und rechne geschickt.", q, x + Sm, why, st);
}
function nonRound(lo, hi) {
  return mk(function () {
    const x = ri(lo, hi);
    return x % 5 ? x : null;
  });
}
function m7Chain() {
  const mult = chance(0.5),
    o = mult ? "·" : "+";
  let h1, h2, x;
  if (mult) {
    const h = pick(HELPERS.slice(0, 4));
    h1 = h[0];
    h2 = h[1];
    x = pick(ODD);
  } else {
    h1 = nonRound(11, 89);
    h2 = 100 - h1;
    x = mk(function () {
      const v = nonRound(13, 78);
      return v !== h1 && v !== h2 ? v : null;
    });
  }
  const B2 = function (l, r) {
      return "(" + l + " " + o + " " + r + ")";
    },
    J = function (l, r) {
      return l + " " + o + " " + r;
    };
  const form = ri(0, 2);
  const q =
    form === 0
      ? J(B2(h1, x), h2) + " = " + J(B2(x, h1), h2) + " = " + J(x, B2(h1, h2))
      : form === 1
        ? J(B2(x, h1), h2) + " = " + J(x, B2(h1, h2)) + " = " + J(B2(h1, h2), x)
        : J(B2(h1, x), h2) + " = " + J(B2(x, h1), h2) + " = " + J(h2, B2(x, h1));
  const opts = [
    "erst das Kommutativgesetz, dann das Assoziativgesetz",
    "erst das Assoziativgesetz, dann das Kommutativgesetz",
    "zweimal das Kommutativgesetz",
    "zweimal das Assoziativgesetz",
  ];
  return C(
    "Welche Gesetze wurden nacheinander benutzt?",
    q,
    opts[form],
    opts.filter(function (s, i) {
      return i !== form;
    }),
    "Beim Kommutativgesetz werden Zahlen vertauscht. Beim Assoziativgesetz werden nur die Klammern versetzt.",
  );
}

/* ================= m8 Rearranging rule ================= */
/* A chain is a list of [operator, number]. The first number has an invisible plus. */
function chStr(ch) {
  return ch
    .map(function (t, i) {
      return i ? t[0] + " " + t[1] : (t[0] === "−" ? "− " : "") + t[1];
    })
    .join(" ");
}
function chTiles(ch) {
  return ch
    .map(function (t, i) {
      return i ? t[0] + " " + t[1] : String(t[1]);
    })
    .join("|");
}
function chVal(ch) {
  if (ch[0][0] === "−") return -1;
  let v = 0;
  for (let i = 0; i < ch.length; i++) {
    v = ch[i][0] === "+" ? v + ch[i][1] : v - ch[i][1];
    if (v < 0) return -1;
  }
  return v;
}
/* Work out from left to right, line by line */
function chLines(ch) {
  const out = [];
  let cur = ch.slice();
  while (cur.length > 1) {
    const v = cur[1][0] === "+" ? cur[0][1] + cur[1][1] : cur[0][1] - cur[1][1];
    cur = [["+", v]].concat(cur.slice(2));
    out.push("= " + chStr(cur));
  }
  return out;
}
function perms(a) {
  if (a.length <= 1) return [a];
  const o = [];
  a.forEach(function (x, i) {
    perms(a.slice(0, i).concat(a.slice(i + 1))).forEach(function (p) {
      o.push([x].concat(p));
    });
  });
  return o;
}
function flip(t) {
  return [t[0] === "+" ? "−" : "+", t[1]];
}
/* An order is clever if a round or small number appears on the way. */
function cleverTerm(ch) {
  let v = ch[0][1];
  for (let i = 1; i < ch.length - 1; i++) {
    v = ch[i][0] === "+" ? v + ch[i][1] : v - ch[i][1];
    if (v > 0 && (v % 10 === 0 || (v < 40 && ch[0][1] >= 100))) return true;
  }
  return false;
}
/* type 1 to 5. The given order is never easy already: the first step does not give a round number. */
function sumChain(type, small) {
  return mk(function () {
    let orig, clever, st, tim, lost;
    if (type === 1) {
      const S0 = small ? pick([50, 60, 80, 100]) : pick([100, 100, 200, 200, 300, 400, 500]),
        a = nonRound(S0 / 2 + 3, S0 - 12),
        c = S0 - a,
        b = nonRound(13, a - 8);
      if (uniq([a, b, c]).length < 3) return null;
      orig = [
        ["+", a],
        ["−", b],
        ["+", c],
      ];
      clever = [orig[0], orig[2], orig[1]];
      tim = [
        ["+", a],
        ["−", c],
        ["+", b],
      ];
      lost = b;
      st = [chStr(orig), "= " + chStr(clever)].concat(chLines(clever));
    } else if (type === 2) {
      const a = nonRound(120, 950),
        c = a - ri(2, 15),
        b = nonRound(23, 280);
      if (uniq([a, b, c]).length < 3) return null;
      orig = [
        ["+", a],
        ["+", b],
        ["−", c],
      ];
      clever = [orig[0], orig[2], orig[1]];
      tim = [
        ["+", a],
        ["+", c],
        ["−", b],
      ];
      lost = c;
      st = [chStr(orig), "= " + chStr(clever)].concat(chLines(clever));
    } else if (type === 3) {
      const m = ri(4, 38),
        a = nonRound(240, 880),
        c = a - m,
        d = pick([100, 100, 200]) - m,
        b = nonRound(110, 390);
      if (d % 10 === 0 || uniq([a, b, c, d]).length < 4) return null;
      orig = [
        ["+", a],
        ["+", b],
        ["−", c],
        ["+", d],
      ];
      clever = [orig[0], orig[2], orig[1], orig[3]];
      tim = [
        ["+", a],
        ["+", c],
        ["−", b],
        ["+", d],
      ];
      lost = c;
      st = [
        chStr(orig),
        "= " + chStr(clever),
        "= " + m + " + " + b + " + " + d,
        "= " + m + " + " + d + " + " + b,
        "= " + (m + d) + " + " + b,
        "= " + (m + d + b),
      ];
    } else {
      const m = ri(2, 9),
        a = nonRound(130, 480),
        d = a - m,
        b = nonRound(23, 95),
        r = 10 * ri(4, 20),
        c = b + r,
        e = type === 5 ? nonRound(12, 88) : 0;
      if (uniq([a, b, c, d, e]).length < 5) return null;
      orig = [
        ["+", a],
        ["−", b],
        ["+", c],
        ["−", d],
      ];
      clever = [orig[0], orig[3], orig[2], orig[1]];
      tim = [
        ["+", a],
        ["−", d],
        ["+", b],
        ["−", c],
      ];
      lost = b;
      st = [
        chStr(orig),
        "= " + chStr(clever),
        "= (" + a + " − " + d + ") + (" + c + " − " + b + ")",
        "= " + m + " + " + r,
        "= " + (m + r),
      ];
      if (type === 5) {
        /* five numbers: one more summand in the middle */
        orig = [
          ["+", a],
          ["−", b],
          ["+", e],
          ["+", c],
          ["−", d],
        ];
        clever = [orig[0], orig[4], orig[3], orig[1], orig[2]];
        st = [
          chStr(orig),
          "= " + chStr(clever),
          "= (" + a + " − " + d + ") + (" + c + " − " + b + ") + " + e,
          "= " + m + " + " + r + " + " + e,
          "= " + (m + r + e),
        ];
      }
    }
    const v = chVal(orig),
      first = orig[1][0] === "+" ? orig[0][1] + orig[1][1] : orig[0][1] - orig[1][1];
    if (v < 0 || chVal(clever) !== v || first % 10 === 0 || cleverTerm(orig) || !cleverTerm(clever)) return null;
    /* Accepted is every rearrangement that works out and gives a round or small number on the way. */
    const os = chTiles(orig),
      cs = chTiles(clever);
    const ans = [cs].concat(
      perms(orig.slice(1))
        .map(function (p) {
          return [orig[0]].concat(p);
        })
        .filter(function (p) {
          return chVal(p) === v && cleverTerm(p);
        })
        .map(chTiles)
        .filter(function (x) {
          return x !== os && x !== cs;
        }),
    );
    const fl = orig
      .slice(1)
      .filter(function (t) {
        return t[1] === clever[1][1] || t[1] === lost || t[0] !== clever[1][0];
      })
      .slice(0, 2)
      .map(flip);
    return {
      orig: orig,
      clever: clever,
      q: chStr(orig),
      v: v,
      steps: st,
      ans: uniq(ans),
      extra: fl
        .map(function (t) {
          return t[0] + " " + t[1];
        })
        .join("|"),
      tim: tim,
      lost: lost,
      why: "Das Rechenzeichen vor einer Zahl wandert mit: " + chStr(clever) + ".",
    };
  });
}
function rearrangeB(k, hint) {
  return B(hint || "Stelle geschickt um. Jede Zahl nimmt ihr Rechenzeichen mit.", k.q, k.ans, k.extra, k.why, {
    steps: k.steps,
  });
}
function m8Calculate(type) {
  const k = sumChain(type || pick([1, 2, 3]));
  return N("Stelle geschickt um und berechne.", k.q, k.v, k.why, k.steps);
}
function m8RightlyRearranged() {
  const k = sumChain(pick([1, 1, 2, 3])),
    good = chance(0.5);
  return CK(
    "Wurde hier richtig umgestellt?",
    k.q + " = " + chStr(good ? k.clever : k.tim),
    ["Richtig umgestellt", "Falsch umgestellt"],
    good ? 0 : 1,
    good
      ? "Jede Zahl hat ihr Rechenzeichen mitgenommen."
      : "Das Minus ist nicht mit der " + k.lost + " mitgewandert. Richtig ist: " + chStr(k.clever) + ".",
  );
}
function m8MinusFirst() {
  const k = sumChain(1),
    a = k.orig[0][1],
    b = k.orig[1][1],
    c = k.orig[2][1];
  return C(
    "Welche Umstellung ist erlaubt und richtig?",
    k.q,
    chStr(k.clever),
    ["− " + b + " + " + a + " + " + c, b + " − " + a + " + " + c, chStr(k.tim)],
    "Eine Zahl mit Minus darf nicht an den Anfang. Jede Zahl behält ihr Rechenzeichen.",
  );
}
function m8Sign() {
  const k = sumChain(pick([1, 2, 3, 4])),
    i = ri(0, k.orig.length - 1),
    t = k.orig[i];
  return CK(
    "Welches Rechenzeichen gehört zur Zahl " + t[1] + "?",
    k.q,
    ["+", "−"],
    t[0] === "+" ? 0 : 1,
    i === 0
      ? "Vor der ersten Zahl steht ein unsichtbares Plus."
      : "Zu jeder Zahl gehört das Rechenzeichen, das direkt vor ihr steht.",
  );
}
function m8Rule() {
  const k = sumChain(1),
    who = kid();
  const Q = [
    [
      "Was wandert beim Umstellen mit der Zahl mit?",
      "das Rechenzeichen vor der Zahl",
      ["das Rechenzeichen hinter der Zahl", "kein Rechenzeichen", "immer ein Plus"],
      "Das Rechenzeichen vor einer Zahl wandert immer mit.",
    ],
    [
      "Was steht vor der ersten Zahl eines Terms?",
      "ein unsichtbares Plus",
      ["ein unsichtbares Minus", "ein unsichtbares Geteilt", "ein unsichtbares Mal"],
      "Vor der ersten Zahl steht ein unsichtbares Plus.",
    ],
    [
      "Welche Zahl darf beim Umstellen nicht an den Anfang?",
      "eine Zahl mit Minus davor",
      ["eine Zahl mit Plus davor", "die größte Zahl", "die kleinste Zahl"],
      "Eine Zahl mit Minus darf nicht an den Anfang. Sonst kannst du in ℕ nicht rechnen.",
    ],
    [
      "Wo gilt die Umstellungsregel?",
      "in Summen und Differenzen",
      ["in Potenzen", "nur in Klammern", "bei jeder Division"],
      "In Summen und Differenzen darfst du die Zahlen umstellen.",
    ],
    [
      "Wozu stellst du um?",
      "damit du leichter rechnen kannst, zum Beispiel mit runden Zahlen",
      [
        "damit das Ergebnis größer wird",
        "damit kein Minus mehr vorkommt",
        "weil die größte Zahl immer vorn stehen muss",
      ],
      "Umstellen ändert den Wert nicht. Es macht das Rechnen leichter.",
    ],
    [
      who + " stellt " + k.q + " zu " + chStr(k.tim) + " um. Was ist passiert?",
      "Das Minus ist nicht mit der " + k.lost + " mitgewandert.",
      [
        "Alles ist richtig.",
        "Das Plus ist nicht mit der " + k.orig[0][1] + " mitgewandert.",
        who + " hat eine Zahl vergessen.",
      ],
      "Das Rechenzeichen vor einer Zahl wandert immer mit.",
    ],
    [
      "Wie heißt die Regel? " + k.q + " = " + chStr(k.clever),
      "Umstellungsregel",
      ["Minusklammerregel", "Plusklammerregel", "Assoziativgesetz"],
      "Umstellungsregel: In Summen und Differenzen darfst du die Zahlen mit ihrem Rechenzeichen umstellen.",
    ],
    [
      "Ändert sich der Wert des Terms, wenn du richtig umstellst?",
      "Nein, der Wert bleibt gleich.",
      ["Ja, er wird größer.", "Ja, er wird kleiner.", "Das weiß man vorher nicht."],
      "Richtiges Umstellen ändert den Wert nicht.",
    ],
  ];
  const q = pick(Q);
  return C("Wähle die richtige Antwort.", q[0], q[1], q[2], q[3]);
}
function m8Tim(big) {
  const who = kid(),
    k = sumChain(big ? 3 : 1),
    lines = [k.q, "= " + chStr(k.tim)].concat(chLines(k.tim));
  const first = k.tim[0][1] + " " + k.tim[1][0] + " " + k.tim[1][1];
  const why = "Beim Umstellen wandert das Rechenzeichen vor einer Zahl immer mit.";
  return [
    C(
      who + " stellt um und rechnet. Welcher Satz beschreibt den Fehler?",
      k.q,
      "Das Minus ist nicht mit der " + k.lost + " mitgewandert.",
      ["Das Ergebnis " + chVal(k.tim) + " ist falsch."].concat(
        sample(
          [
            who + " hat " + first + " falsch ausgerechnet.",
            "Hier darf man gar nicht umstellen.",
            who + " hat eine Zahl mit Minus an den Anfang gestellt.",
          ],
          2,
        ),
      ),
      why + ONLY_RESULT,
      { scene: { k: "calc", who: who, lines: lines } },
    ),
    rearrangeB(k, "Stelle jetzt richtig und geschickt um."),
    N("Rechne jetzt richtig.", k.q, k.v, k.why, k.steps),
  ];
}
function m8TillStory() {
  const bus = chance(0.25),
    k = mk(function () {
      const x = sumChain(1, true);
      return !bus || x.orig[0][1] <= 50 ? x : null;
    }),
    a = k.orig[0][1],
    b = k.orig[1][1],
    c = k.orig[2][1];
  const g = bus
    ? ["Im Bus sitzen " + a + " Personen. An der Haltestelle steigen " + b + " aus und " + c + " ein.", "Personen"]
    : pick([
        [
          "In der Klassenkasse sind " +
            a +
            " €. " +
            b +
            " € werden für den Ausflug ausgegeben, " +
            c +
            " € werden eingesammelt.",
          "€",
        ],
        [
          "In der Bücherei stehen " +
            a +
            " Comics im Regal. " +
            b +
            " werden ausgeliehen, " +
            c +
            " werden zurückgebracht.",
          "Comics",
        ],
        ["Du hast " + a + " Sammelkarten. Du verschenkst " + b + " und bekommst " + c + " neue.", "Karten"],
      ]);
  return [
    C(
      "Welcher Term passt zur Geschichte?",
      g[0],
      k.q,
      [a + " + " + b + " − " + c, a + " − " + b + " − " + c, a + " + " + b + " + " + c],
      "Was weggeht, wird subtrahiert. Was dazukommt, wird addiert.",
    ),
    rearrangeB(k),
    N("Berechne geschickt.", k.q, k.v, k.why, k.steps, { unit: g[1] }),
  ];
}
function m8Verdict() {
  return mk(function () {
    const a = nonRound(110, 190),
      b = nonRound(21, 59),
      c = nonRound(61, 99),
      d = nonRound(11, 49);
    if (uniq([a, b, c, d]).length < 4) return null;
    const orig = [
        ["+", a],
        ["−", b],
        ["+", c],
        ["−", d],
      ],
      v = chVal(orig);
    const good = [
      [orig[0], orig[2], orig[1], orig[3]],
      [orig[0], orig[3], orig[2], orig[1]],
      [orig[2], orig[1], orig[0], orig[3]],
      [orig[0], orig[1], orig[3], orig[2]],
      [orig[2], orig[0], orig[3], orig[1]],
    ]
      .filter(function (p) {
        return chVal(p) === v;
      })
      .map(chStr);
    const bad = [
      a + " − " + c + " + " + b + " − " + d,
      a + " + " + b + " − " + c + " − " + d,
      "− " + b + " + " + a + " + " + c + " − " + d,
      a + " − " + b + " + " + d + " − " + c,
      a + " + " + c + " + " + b + " − " + d,
    ];
    const nG = ri(2, 3);
    if (good.length < nG) return null;
    const opts = sample(good, nG)
      .map(function (s) {
        return [s, true];
      })
      .concat(
        sample(bad, 5 - nG).map(function (s) {
          return [s, false];
        }),
      );
    return MS(
      "Tippe alle richtigen Umstellungen an.",
      chStr(orig),
      opts,
      "Richtig ist jede Umstellung, bei der jede Zahl ihr Rechenzeichen behält und keine Zahl mit Minus am Anfang steht.",
    );
  });
}

/* ================= m9 Plus and minus brackets ================= */
const KWHY = {
  "−": "Minusklammerregel: Steht ein Minus vor der Klammer, drehst du die Rechenzeichen in der Klammer um.",
  "+": "Plusklammerregel: Steht ein Plus vor der Klammer, bleiben die Rechenzeichen in der Klammer gleich.",
};
/* kind: two signs, in front of the bracket and inside it */
function brNums(kind) {
  return mk(function () {
    const b = ri(8, 40),
      c = ri(3, 25),
      a = b + c + ri(2, 50);
    return b > c + 1 && uniq([a, b, c]).length === 3 ? { a: a, b: b, c: c } : null;
  });
}
function brTerm(kind, n) {
  return n.a + " " + kind[0] + " (" + n.b + " " + kind[1] + " " + n.c + ")";
}
function brResults(kind) {
  return [kind[0], kind[0] === "−" ? (kind[1] === "+" ? "−" : "+") : kind[1]];
}
function brChain(kind, n, wrong) {
  const r = brResults(kind);
  return [
    ["+", n.a],
    [r[0], n.b],
    [wrong ? (r[1] === "+" ? "−" : "+") : r[1], n.c],
  ];
}
const KINDS = ["−+", "−−", "+−", "++"];
function m9Expand(kinds) {
  const kind = pick(kinds),
    n = brNums(kind),
    right = chStr(brChain(kind, n));
  const all = ["−−", "−+", "+−", "++"].map(function (s) {
    return n.a + " " + s[0] + " " + n.b + " " + s[1] + " " + n.c;
  });
  return C(
    "Löse die Klammer auf.",
    brTerm(kind, n),
    right,
    [chStr(brChain(kind, n, true))].concat(shuffle(all)),
    KWHY[kind[0]],
  );
}
function m9ExpandTiles() {
  const kind = pick(["−+", "−−", "−+", "−−", "+−"]),
    n = brNums(kind),
    ch = brChain(kind, n),
    v = chVal(ch);
  const ans = perms(ch.slice(1))
    .map(function (p) {
      return [ch[0]].concat(p);
    })
    .filter(function (p) {
      return chVal(p) === v;
    })
    .map(chTiles);
  return B(
    "Löse die Klammer auf. Baue den Term aus den Kacheln.",
    brTerm(kind, n),
    ans,
    ch
      .slice(1)
      .map(flip)
      .map(function (t) {
        return t[0] + " " + t[1];
      })
      .join("|"),
    KWHY[kind[0]],
    { steps: [brTerm(kind, n), "= " + chStr(ch)].concat(chLines(ch)) },
  );
}
function brTree(kind, n) {
  return O(kind[0], n.a, O(kind[1], n.b, n.c));
}
function m9Compare() {
  const kind = pick(["−+", "−−"]),
    n = brNums(kind),
    t = brTree(kind, n),
    w = brChain(kind, n, true);
  return [
    calcN(t, "Berechne. Rechne zuerst die Klammer aus.", "Klammern rechnest du zuerst aus."),
    N(
      "Jetzt wurde die Klammer einfach weggelassen. Berechne trotzdem.",
      chStr(w),
      chVal(w),
      "Lässt du die Klammer einfach weg, kommt etwas anderes heraus. Richtig aufgelöst heißt es " +
        chStr(brChain(kind, n)) +
        ".",
      [chStr(w)].concat(chLines(w)),
    ),
  ];
}
function m9RuleName() {
  const n = brNums("−+"),
    a = n.a,
    b = n.b,
    c = n.c,
    v = ri(1, 6);
  const names = ["Plusklammerregel", "Minusklammerregel", "Umstellungsregel", "Kommutativgesetz", "Assoziativgesetz"];
  const E = [
    [a + " + (" + b + " − " + c + ") = " + a + " + " + b + " − " + c, 0, KWHY["+"]],
    [a + " − (" + b + " + " + c + ") = " + a + " − " + b + " − " + c, 1, KWHY["−"]],
    [a + " − (" + b + " − " + c + ") = " + a + " − " + b + " + " + c, 1, KWHY["−"]],
    [
      a + " − " + b + " + " + c + " = " + a + " + " + c + " − " + b,
      2,
      "Umstellungsregel: Die Zahlen werden umgestellt. Jede Zahl nimmt ihr Rechenzeichen mit.",
    ],
    [c + 2 + " · " + (c + 9) + " = " + (c + 9) + " · " + (c + 2), 3, LAWS.km.why],
    ["(" + a + " + " + b + ") + " + c + " = " + a + " + (" + b + " + " + c + ")", 4, LAWS.aa.why],
  ][v - 1];
  return C(
    "Welche Regel wurde hier benutzt?",
    E[0],
    names[E[1]],
    shuffle(
      names.filter(function (x, i) {
        return i !== E[1];
      }),
    ),
    E[2],
  );
}
function m9RuleWords() {
  const v = ri(1, 13),
    SG = ["+", "−"];
  const law = function (t, f) {
    return { scene: { k: "law", title: t, formula: f } };
  };
  if (v === 1)
    return C(
      "Ergänze die Regel.",
      "Steht ein Minus vor der Klammer, dann werden die Rechenzeichen in der Klammer beim Auflösen …",
      "umgedreht.",
      ["nicht verändert.", "weggelassen.", "alle zu einem Plus."],
      KWHY["−"],
    );
  if (v === 2)
    return C(
      "Ergänze die Regel.",
      "Steht ein Plus vor der Klammer, dann bleiben die Rechenzeichen in der Klammer beim Auflösen …",
      "gleich.",
      ["nicht gleich, sie werden umgedreht.", "nicht stehen, sie fallen weg.", "nur beim ersten Mal gleich."],
      KWHY["+"],
    );
  if (v === 3)
    return CK(
      "Vor der Klammer steht ein Minus. Du löst die Klammer auf.",
      "Was wird aus einem + in der Klammer?",
      SG,
      1,
      KWHY["−"],
    );
  if (v === 4)
    return CK(
      "Vor der Klammer steht ein Minus. Du löst die Klammer auf.",
      "Was wird aus einem − in der Klammer?",
      SG,
      0,
      KWHY["−"],
    );
  if (v === 5)
    return CK(
      "Vor der Klammer steht ein Plus. Du löst die Klammer auf.",
      "Was wird aus einem − in der Klammer?",
      SG,
      1,
      KWHY["+"],
    );
  if (v === 6)
    return CK(
      "Vor der Klammer steht ein Plus. Du löst die Klammer auf.",
      "Was wird aus einem + in der Klammer?",
      SG,
      0,
      KWHY["+"],
    );
  if (v <= 10) {
    const kind = KINDS[v - 7],
      r = brResults(kind);
    return CK(
      "Welches Rechenzeichen fehlt in der Regel?",
      "a " + kind[0] + " (b " + kind[1] + " c) = a " + r[0] + " b … c",
      SG,
      r[1] === "+" ? 0 : 1,
      KWHY[kind[0]],
    );
  }
  if (v === 11)
    return C(
      "Lies die Regelkarte.",
      "Wie heißt diese Regel?",
      "Minusklammerregel",
      ["Plusklammerregel", "Umstellungsregel", "Assoziativgesetz"],
      KWHY["−"],
      law("Regel", pick(["a − (b + c) = a − b − c", "a − (b − c) = a − b + c"])),
    );
  if (v === 12)
    return C(
      "Lies die Regelkarte.",
      "Wie heißt diese Regel?",
      "Plusklammerregel",
      ["Minusklammerregel", "Umstellungsregel", "Kommutativgesetz"],
      KWHY["+"],
      law("Regel", pick(["a + (b + c) = a + b + c", "a + (b − c) = a + b − c"])),
    );
  return C(
    "Wähle die richtige Antwort.",
    "Was bedeutet „Klammern auflösen“?",
    "die Plus- oder Minusklammerregel anwenden",
    [
      "die Klammer einfach weglassen",
      "die Zahlen in der Klammer vertauschen",
      "die Klammer an eine andere Stelle setzen",
    ],
    "Klammern auflösen bedeutet: die Plus- oder Minusklammerregel anwenden.",
  );
}
/* Two things with plausible prices: the more expensive one first, then the cheaper one. */
const PURCHASES = [
  ["ein Buch", 9, 16, "einen Kalender", 5, 8],
  ["ein Spiel", 14, 24, "ein Heft", 2, 4],
  ["einen Ball", 9, 15, "eine Trinkflasche", 5, 8],
  ["ein Puzzle", 11, 18, "einen Comic", 4, 7],
  ["eine Mütze", 10, 14, "einen Malblock", 3, 6],
  ["einen Schal", 12, 17, "eine Stiftebox", 5, 9],
];
function m9Story() {
  const v = ri(1, 3),
    kf = pick(PURCHASES);
  let n, kind, text, why;
  if (v === 1) {
    n = mk(function () {
      const b = ri(kf[1], kf[2]),
        c = ri(kf[4], kf[5]),
        a = pick([20, 30, 40, 50]);
      return c < b && b + c < a ? { a: a, b: b, c: c } : null;
    });
    kind = "−+";
    text = "Du hast " + n.a + " €. Du kaufst " + kf[0] + " für " + n.b + " € und " + kf[3] + " für " + n.c + " €.";
    why = "Beide Preise zusammen werden abgezogen: " + brTerm(kind, n);
  } else if (v === 2) {
    n = mk(function () {
      const b = ri(kf[1], kf[2]),
        c = ri(2, Math.floor(b / 2)),
        a = pick([20, 30, 40, 50]);
      return b + 2 < a ? { a: a, b: b, c: c } : null;
    });
    kind = "−−";
    text =
      "Du hast " +
      n.a +
      " €. Du kaufst " +
      kf[0] +
      " für " +
      n.b +
      " €. An der Kasse löst du einen Gutschein über " +
      n.c +
      " € ein.";
    why = "Vom Preis geht der Gutschein ab. Nur der Rest wird abgezogen: " + brTerm(kind, n);
  } else {
    n = mk(function () {
      const Sm = pick([100, 200]),
        a = nonRound(Sm / 2 + 5, Sm - 15),
        b = Sm - a,
        c = nonRound(11, b - 3);
      return { a: a, b: b, c: c };
    });
    kind = "+−";
    text = "Du hast " + n.a + " €. Du bekommst " + n.b + " € geschenkt und gibst davon " + n.c + " € aus.";
    why = "Dazu kommt das Geschenk ohne das, was du davon ausgibst: " + brTerm(kind, n);
  }
  const ch = brChain(kind, n);
  return [
    C(
      "Welcher Term passt zur Geschichte?",
      text,
      brTerm(kind, n),
      shuffle(
        KINDS.filter(function (k) {
          return k !== kind;
        }).map(function (k) {
          return brTerm(k, n);
        }),
      ),
      why,
    ),
    N(
      "Löse die Klammer auf und berechne, wie viel Geld du jetzt hast.",
      brTerm(kind, n),
      chVal(ch),
      KWHY[kind[0]],
      [brTerm(kind, n), "= " + chStr(ch)].concat(chLines(ch)),
      { unit: "€" },
    ),
  ];
}
function cleverBrackets() {
  const v = ri(1, 3);
  return mk(function () {
    let kind, n;
    if (v === 1) {
      const a = nonRound(210, 890),
        b = a - 100 * ri(1, 2);
      if (b < 11) return null;
      kind = "−+";
      n = { a: a, b: b, c: nonRound(13, 95) };
    } else if (v === 2) {
      const a = nonRound(210, 890),
        b = a - 100 * ri(1, 2);
      if (b < 60) return null;
      kind = "−−";
      n = { a: a, b: b, c: nonRound(12, 55) };
    } else {
      const Sm = pick([100, 200, 300]),
        a = nonRound(Sm / 2 + 5, Sm - 15),
        b = Sm - a;
      kind = "+−";
      n = { a: a, b: b, c: nonRound(11, b - 3) };
    }
    const ch = brChain(kind, n);
    if (chVal(ch) < 0 || uniq([n.a, n.b, n.c]).length < 3) return null;
    return {
      q: brTerm(kind, n),
      v: chVal(ch),
      steps: [brTerm(kind, n), "= " + chStr(ch)].concat(chLines(ch)),
      why: KWHY[kind[0]],
    };
  });
}
function m9Clever() {
  const g = cleverBrackets();
  return N("Löse die Klammer auf und rechne geschickt.", g.q, g.v, g.why, g.steps);
}
function m9BracketBack() {
  const kind = pick(KINDS),
    n = brNums(kind),
    ch = brChain(kind, n);
  return CK(
    "Welches Rechenzeichen gehört in das Kästchen?",
    chStr(ch) + " = " + n.a + " " + kind[0] + " (" + n.b + " □ " + n.c + ")",
    ["+", "−"],
    kind[1] === "+" ? 0 : 1,
    kind[0] === "−"
      ? "Vor der Klammer steht ein Minus. In der Klammer steht deshalb das umgedrehte Rechenzeichen."
      : "Vor der Klammer steht ein Plus. Das Rechenzeichen in der Klammer bleibt gleich.",
  );
}
function combined() {
  return mk(function () {
    const T0 = pick([50, 100, 100, 200]),
      b = nonRound(12, T0 - 12),
      c = T0 - b,
      a = nonRound(T0 + 12, T0 + 380);
    /* a − b must not be round already, otherwise there would be a second easy way. */
    return b !== c && (a - b) % 10 !== 0
      ? {
          q: a + " − " + b + " − " + c,
          v: a - T0,
          steps: [
            a + " − " + b + " − " + c,
            "= " + a + " − (" + b + " + " + c + ")",
            "= " + a + " − " + T0,
            "= " + (a - T0),
          ],
        }
      : null;
  });
}
function m9Combine() {
  const z = combined();
  return N(
    "Fasse geschickt zusammen und berechne.",
    z.q,
    z.v,
    "Minusklammerregel rückwärts: Zwei Zahlen nacheinander abziehen ist dasselbe, wie ihre Summe abzuziehen.",
    z.steps,
  );
}
function m9Error() {
  const who = kid(),
    kind = pick(KINDS),
    n = brNums(kind),
    good = chance(0.45),
    ch = brChain(kind, n, !good),
    right = brChain(kind, n);
  if (chVal(ch) < 0) return m9Error();
  const lines = [brTerm(kind, n), "= " + chStr(ch)].concat(chLines(ch));
  return CK(
    "Hat " + who + " die Klammer richtig aufgelöst?",
    brTerm(kind, n),
    ["Ja, alles stimmt.", "Nein, da steckt ein Fehler."],
    good ? 0 : 1,
    good
      ? KWHY[kind[0]] + " " + who + " hat alles richtig gemacht."
      : (kind[0] === "−"
          ? "Steht ein Minus vor der Klammer, werden die Rechenzeichen in der Klammer umgedreht."
          : "Steht ein Plus vor der Klammer, bleiben die Rechenzeichen in der Klammer gleich.") +
          " Richtig ist: " +
          chStr(right) +
          ".",
    { scene: { k: "calc", who: who, lines: lines } },
  );
}
function m9Boss1() {
  return mk(function () {
    const k1 = pick(KINDS.slice(0, 3)),
      k2 = pick(k1[0] === "−" ? KINDS : ["−+", "−−"]);
    const b = ri(12, 40),
      c = ri(3, 11),
      d = ri(13, 45),
      e = ri(2, 12),
      a = ri(110, 240);
    if (uniq([a, b, c, d, e]).length < 5 || b <= c || d <= e) return null;
    const r1 = brResults(k1),
      r2 = brResults(k2);
    const ch = [
        ["+", a],
        [r1[0], b],
        [r1[1], c],
        [r2[0], d],
        [r2[1], e],
      ],
      v = chVal(ch);
    if (v < 1) return null;
    const q =
      a + " " + k1[0] + " (" + b + " " + k1[1] + " " + c + ") " + k2[0] + " (" + d + " " + k2[1] + " " + e + ")";
    const ans = perms(ch.slice(1))
      .map(function (p) {
        return [ch[0]].concat(p);
      })
      .filter(function (p) {
        return chVal(p) === v;
      })
      .map(chTiles);
    ans.splice(ans.indexOf(chTiles(ch)), 1);
    ans.unshift(chTiles(ch));
    const extra = [ch[2], ch[4], ch[1]]
      .map(flip)
      .map(function (t) {
        return t[0] + " " + t[1];
      })
      .join("|");
    return B(
      "Löse beide Klammern auf. Baue den Term aus den Kacheln.",
      q,
      ans,
      extra,
      "Nach einem Minus drehst du die Rechenzeichen in der Klammer um. Nach einem Plus bleiben sie gleich.",
      { steps: [q, "= " + chStr(ch)].concat(chLines(ch)) },
    );
  });
}
function m9Boss2() {
  return mk(function () {
    /* a + c is round, b + d is a multiple of ten (not always 100), so the result cannot be guessed */
    const a = nonRound(120, 480),
      c = 100 - (a % 100),
      T0 = pick([40, 60, 70, 80, 90, 110, 120, 130, 140, 150]),
      b = nonRound(Math.max(c + 4, T0 / 2 + 3), T0 - 12),
      d = T0 - b;
    if (d < 11 || c >= b - 3 || a <= b + 5 || uniq([a, b, c, d]).length < 4) return null;
    const q = a + " − (" + b + " − " + c + ") − " + d,
      Sm = a + c;
    return N(
      "Löse die Klammer auf und rechne geschickt.",
      q,
      Sm - T0,
      "Erst die Minusklammerregel, dann geschickt umstellen und zusammenfassen.",
      [
        q,
        "= " + a + " − " + b + " + " + c + " − " + d,
        "= " + a + " + " + c + " − " + b + " − " + d,
        "= " + Sm + " − (" + b + " + " + d + ")",
        "= " + Sm + " − " + T0,
        "= " + (Sm - T0),
      ],
    );
  });
}
function m9Boss3() {
  const kf = pick(PURCHASES);
  const n = mk(function () {
    const b = ri(kf[1], kf[2]),
      c = ri(kf[4], kf[5]),
      d = ri(2, Math.min(c - 1, 6)),
      a = pick([30, 40, 50, 60]);
    return a > b + c + 2 && uniq([b, c, d]).length === 3 ? { a: a, b: b, c: c, d: d } : null;
  });
  const q = n.a + " − (" + n.b + " + " + n.c + " − " + n.d + ")",
    ch = [
      ["+", n.a],
      ["−", n.b],
      ["−", n.c],
      ["+", n.d],
    ];
  return [
    C(
      "Welcher Term passt zur Geschichte?",
      "Du hast " +
        n.a +
        " €. Du kaufst " +
        kf[0] +
        " für " +
        n.b +
        " € und " +
        kf[3] +
        " für " +
        n.c +
        " €. An der Kasse löst du einen Gutschein über " +
        n.d +
        " € ein.",
      q,
      [
        n.a + " − (" + n.b + " + " + n.c + " + " + n.d + ")",
        n.a + " − " + n.b + " + " + n.c + " − " + n.d,
        n.a + " + (" + n.b + " + " + n.c + " − " + n.d + ")",
      ],
      "Von beiden Preisen zusammen geht der Gutschein ab. Nur das wird von deinem Geld abgezogen: " + q,
    ),
    N(
      "Löse die Klammer auf und berechne, wie viel Geld du jetzt hast.",
      q,
      chVal(ch),
      KWHY["−"],
      [q, "= " + chStr(ch)].concat(chLines(ch)),
      { unit: "€" },
    ),
  ];
}

/* ================= m10 Clever calculation ================= */
function roundPairs(nums, mod) {
  let k = 0;
  for (let i = 0; i < nums.length; i++)
    for (let j = i + 1; j < nums.length; j++) if ((nums[i] + nums[j]) % mod === 0) k++;
  return k;
}
function sumPair() {
  const S0 = pick([50, 60, 70, 80, 90, 100, 100, 100, 200, 300]),
    a = nonRound(S0 > 100 ? S0 - 95 : 11, S0 - 11);
  return { a: a, b: S0 - a, S: S0 };
}
function m10PairPlus() {
  return mk(function () {
    const p = sumPair(),
      n = chance(0.6) ? 1 : 2,
      rest = [];
    for (let i = 0; i < n; i++) rest.push(nonRound(12, 98));
    const nums = shuffle([p.a, p.b].concat(rest));
    if (uniq(nums).length !== nums.length || roundPairs(nums, 10) !== 1) return null;
    return MS(
      "Tippe die zwei Zahlen an, die zusammen eine runde Zahl ergeben.",
      nums.join(" + "),
      nums.map(function (z) {
        return [z, z === p.a || z === p.b];
      }),
      p.a + " + " + p.b + " = " + p.S + ". Mit runden Zahlen rechnest du leichter.",
      null,
      true,
    );
  });
}
function m10PairTimes() {
  return mk(function () {
    let h = pick(HELPERS);
    const others = sample(ODD, chance(0.65) ? 1 : 2);
    const nums = shuffle([h[0], h[1]].concat(others));
    return MS(
      "Tippe die zwei Faktoren an, deren Produkt 10, 100 oder 1000 ist.",
      nums.join(" · "),
      nums.map(function (z) {
        return [z, z === h[0] || z === h[1]];
      }),
      h[0] + " · " + h[1] + " = " + h[2] + ". Das ist ein Helferpaar.",
      null,
      true,
    );
  });
}
function m10Helpers() {
  const h = pick(HELPERS.slice(0, 4)),
    v = ri(1, 3),
    BOX = "□";
  const q =
    v === 1
      ? h[0] + " · " + h[1] + " = " + BOX
      : v === 2
        ? h[0] + " · " + BOX + " = " + h[2]
        : BOX + " · " + h[1] + " = " + h[2];
  const right = v === 1 ? h[2] : v === 2 ? h[1] : h[0];
  const pool = v === 1 ? [10, 100, 1000, 50, 200, 500] : [2, 4, 5, 8, 20, 25, 50, 125, 250];
  return C(
    "Welche Zahl gehört in das Kästchen?",
    q,
    String(right),
    shuffle(
      pool.filter(function (x) {
        return x !== right;
      }),
    ).map(String),
    "Merke dir die Helferpaare: 2 · 5 = 10, 4 · 25 = 100, 5 · 20 = 100, 2 · 50 = 100, 8 · 125 = 1000.",
  );
}
function m10FirstStep() {
  if (chance(0.5)) {
    return mk(function () {
      const p = sumPair(),
        x = nonRound(12, 98),
        nums = pick([
          [p.a, x, p.b],
          [x, p.a, p.b],
        ]);
      if (uniq(nums).length !== 3 || roundPairs(nums, 10) !== 1) return null;
      const pr = function (i, j) {
          return nums[i] + " + " + nums[j];
        },
        right = p.a + " + " + p.b;
      return C(
        "Was rechnest du zuerst, damit es leicht wird?",
        nums.join(" + "),
        right,
        [pr(0, 1), pr(0, 2), pr(1, 2)],
        p.a + " + " + p.b + " = " + p.S + ". Das ist eine runde Zahl. Danach ist der Rest leicht.",
      );
    });
  }
  const h = pick(HELPERS),
    x = pick(ODD),
    nums = pick([
      [h[0], x, h[1]],
      [x, h[0], h[1]],
      [h[1], x, h[0]],
    ]);
  const pr = function (i, j) {
    return nums[i] + " · " + nums[j];
  };
  const right = nums.indexOf(h[0]) < nums.indexOf(h[1]) ? h[0] + " · " + h[1] : h[1] + " · " + h[0];
  return C(
    "Was rechnest du zuerst, damit es leicht wird?",
    nums.join(" · "),
    right,
    [pr(0, 1), pr(0, 2), pr(1, 2)],
    right + " = " + h[2] + ". Das ist eine runde Zahl. Danach ist der Rest leicht.",
  );
}
function fourTerm() {
  return mk(function () {
    const p = sumPair(),
      q = sumPair(),
      nums = [p.a, q.a, p.b, q.b];
    return uniq(nums).length === 4 && roundPairs(nums, 10) === 2 && p.S + q.S <= 500
      ? { nums: nums, p: p, q: q }
      : null;
  });
}
function m10Partner() {
  const f = fourTerm(),
    i = ri(0, 3),
    x = f.nums[i],
    partner = f.nums[(i + 2) % 4],
    Sm = x + partner;
  return C(
    "Welche Zahl ergänzt die " + x + " zu einer runden Zahl?",
    f.nums.join(" + "),
    String(partner),
    f.nums
      .filter(function (z) {
        return z !== x && z !== partner;
      })
      .map(String),
    x + " + " + partner + " = " + Sm + ". Solche Paare suchst du beim geschickten Rechnen zuerst.",
  );
}
const GWHY = "Vertauschen und Verbinden ändern den Wert nicht. Mit runden Zahlen rechnest du leichter.";
function sum3() {
  return mk(function () {
    const p = sumPair(),
      x = nonRound(12, 98),
      far = chance(0.6),
      nums = far ? [p.a, x, p.b] : [x, p.a, p.b];
    if (uniq(nums).length !== 3 || roundPairs(nums, 10) !== 1) return null;
    const q = nums.join(" + "),
      r = p.S + x;
    return {
      q: q,
      v: r,
      steps: far
        ? [q, "= (" + p.a + " + " + p.b + ") + " + x, "= " + p.S + " + " + x, "= " + r]
        : [q, "= " + x + " + (" + p.a + " + " + p.b + ")", "= " + x + " + " + p.S, "= " + r],
    };
  });
}
function sum4() {
  const f = fourTerm(),
    q = f.nums.join(" + "),
    r = f.p.S + f.q.S;
  return {
    q: q,
    v: r,
    steps: [
      q,
      "= (" + f.p.a + " + " + f.p.b + ") + (" + f.q.a + " + " + f.q.b + ")",
      "= " + f.p.S + " + " + f.q.S,
      "= " + r,
    ],
  };
}
function product3() {
  let h = pick(HELPERS);
  if (chance(0.5)) h = [h[1], h[0], h[2]];
  const x = pick(ODD.concat([12, 14, 16, 18, 19, 43, 52, 76])),
    far = chance(0.6),
    q = far ? h[0] + " · " + x + " · " + h[1] : x + " · " + h[0] + " · " + h[1],
    r = h[2] * x;
  return {
    q: q,
    v: r,
    steps: far
      ? [q, "= (" + h[0] + " · " + h[1] + ") · " + x, "= " + h[2] + " · " + x, "= " + r]
      : [q, "= " + x + " · (" + h[0] + " · " + h[1] + ")", "= " + x + " · " + h[2], "= " + r],
  };
}
function product4() {
  return mk(function () {
    if (chance(0.3)) {
      const hs = sample([HELPERS[0], HELPERS[2], HELPERS[3], HELPERS[4]], 2),
        h = hs[0],
        g = hs[1];
      if (uniq([h[0], h[1], g[0], g[1]]).length < 4) return null;
      const q = [h[0], g[0], h[1], g[1]].join(" · ");
      return {
        q: q,
        v: h[2] * g[2],
        steps: [
          q,
          "= (" + h[0] + " · " + h[1] + ") · (" + g[0] + " · " + g[1] + ")",
          "= " + h[2] + " · " + g[2],
          "= " + h[2] * g[2],
        ],
      };
    }
    const h = pick(HELPERS),
      x = pick([3, 7, 9, 11]),
      y = pick([3, 7, 9]);
    if (x === y) return null;
    const q = [h[0], x, h[1], y].join(" · ");
    return {
      q: q,
      v: h[2] * x * y,
      steps: [
        q,
        "= (" + h[0] + " · " + h[1] + ") · (" + x + " · " + y + ")",
        "= " + h[2] + " · " + x * y,
        "= " + h[2] * x * y,
      ],
    };
  });
}
/* Boss: five factors, two helper pairs and one number in between */
function product5() {
  return mk(function () {
    const hs = sample([HELPERS[0], HELPERS[2], HELPERS[3], HELPERS[4]], 2),
      h = chance(0.5) ? hs[0] : [hs[0][1], hs[0][0], hs[0][2]],
      g = hs[1];
    const x = h[2] * g[2] >= 10000 ? pick([3, 7, 9]) : pick([3, 7, 9, 11, 13, 17, 19]);
    if (uniq([h[0], h[1], g[0], g[1]]).length < 4) return null;
    const q = pick([
        [h[0], g[0], x, h[1], g[1]],
        [g[0], h[0], x, g[1], h[1]],
        [h[0], x, g[0], h[1], g[1]],
      ]).join(" · "),
      r = h[2] * g[2] * x;
    return {
      q: q,
      v: r,
      steps: [
        q,
        "= (" + h[0] + " · " + h[1] + ") · (" + g[0] + " · " + g[1] + ") · " + x,
        "= " + h[2] + " · " + g[2] + " · " + x,
        "= " + h[2] * g[2] + " · " + x,
        "= " + r,
      ],
    };
  });
}
const CLEVER_HINT = "Rechne geschickt. Schreibe den Rechenweg auf Papier und tippe das Ergebnis ein.";
function cleverN(g, hint) {
  return N(hint || CLEVER_HINT, g.q, g.v, g.why || GWHY, g.steps);
}
function m10Chain() {
  const k = sumChain(pick([3, 3, 1, 2]));
  return N("Rechne geschickt. Stelle zuerst um.", k.q, k.v, k.why, k.steps);
}
function m10CleverBrackets() {
  if (chance(0.4)) {
    const g = cleverBrackets();
    return N("Rechne geschickt. Löse zuerst die Klammer auf.", g.q, g.v, g.why, g.steps);
  }
  let h = pick(HELPERS.slice(0, 4));
  if (chance(0.5)) h = [h[1], h[0], h[2]];
  const x = pick(ODD.concat([52, 76, 63, 18])),
    t = chance(0.5) ? M(x, M(h[0], h[1])) : M(K(M(h[0], h[1])), x);
  return calcN(
    t,
    "Rechne geschickt. Die Klammer hilft dir.",
    "In der Klammer steht ein Helferpaar: " + h[0] + " · " + h[1] + " = " + h[2] + ".",
  );
}
function m10Five() {
  return mk(function () {
    const p = sumPair(),
      q = sumPair(),
      e = nonRound(12, 98),
      nums = [p.a, q.a, e, p.b, q.b];
    if (uniq(nums).length !== 5 || roundPairs(nums, 10) !== 2 || p.S + q.S > 400) return null;
    const s = nums.join(" + "),
      r = p.S + q.S + e;
    return N(CLEVER_HINT, s, r, GWHY, [
      s,
      "= (" + p.a + " + " + p.b + ") + (" + q.a + " + " + q.b + ") + " + e,
      "= " + p.S + " + " + q.S + " + " + e,
      "= " + r,
    ]);
  });
}

/* ================= m11 Written calculation ================= */
function carries(a, b, op) {
  const n = Math.max(String(a).length, String(b).length),
    X = digs(a),
    Y = digs(b);
  while (X.length < n) X.unshift(0);
  while (Y.length < n) Y.unshift(0);
  let c = 0,
    k = 0;
  for (let i = n - 1; i >= 0; i--) {
    c = op === "+" ? (X[i] + Y[i] + c >= 10 ? 1 : 0) : X[i] < Y[i] + c ? 1 : 0;
    k += c;
  }
  return k;
}
function W(op, a, b, hint, why) {
  return {
    t: "w",
    hint: hint,
    q: a + " " + op + " " + b,
    op: op,
    a: a,
    b: b,
    why: why,
    steps: [a + " " + op + " " + b, "= " + (op === "+" ? a + b : a - b)],
  };
}
const WPLUS = "Ergibt eine Spalte 10 oder mehr, schreibst du den Übertrag unter die nächste Spalte.";
const WMINUS =
  "Reicht die obere Ziffer nicht, rechnest du mit 10 mehr und schreibst eine kleine 1 unten in die nächste Spalte.";
function m11Plus() {
  const n = mk(function () {
    const a = ri(1200, 89999),
      b = ri(1100, a - 1);
    return a + b <= 99999 && carries(a, b, "+") >= 2 ? [a, b] : null;
  });
  return W("+", n[0], n[1], "Addiere schriftlich. Tippe auch die Überträge an.", WPLUS);
}
/* zero: at least one zero in the minuend that a carry passes through. five (boss): five digits, two zeros, at least three carries. */
function m11Minus(zero, five) {
  const n = mk(function () {
    const a = five ? ri(20000, 99999) : ri(2000, 99999),
      b = ri(five ? 10000 : 1100, a - 100);
    if (carries(a, b, "−") < (five ? 3 : 2)) return null;
    if (zero) {
      const X = digs(a),
        Y = digs(b);
      while (Y.length < X.length) Y.unshift(0);
      const nul = X.filter(function (x, i) {
        return i > 0 && x === 0 && Y[i] > 0;
      }).length;
      if (nul < (five ? 2 : 1)) return null;
    }
    return [a, b];
  });
  return W("−", n[0], n[1], "Subtrahiere schriftlich. Tippe auch die Überträge an.", WMINUS);
}
function lead(n) {
  const p = Math.pow(10, String(n).length - 1);
  return Math.round(n / p) * p;
}
function lead2(n) {
  const p = Math.pow(10, Math.max(0, String(n).length - 2));
  return Math.round(n / p) * p;
}
const ON_PAPER = "Rechne schriftlich auf Papier.";
/* Partial products by place value: 2446 · 7 = 2000 · 7 + 400 · 7 + 40 · 7 + 6 · 7 */
function partialProducts(a, d) {
  const ds = String(a).split(""),
    partialList = [];
  ds.forEach(function (z, i) {
    if (z !== "0") partialList.push(Number(z) * Math.pow(10, ds.length - 1 - i));
  });
  return [
    a + " · " + d,
    "= " +
      partialList
        .map(function (t) {
          return t + " · " + d;
        })
        .join(" + "),
    "= " +
      partialList
        .map(function (t) {
          return t * d;
        })
        .join(" + "),
    "= " + a * d,
  ];
}
function m11Times1() {
  const a = mk(function () {
      const x = ri(123, 4899);
      return x % 100 ? x : null;
    }),
    d = ri(3, 9);
  return N(
    ON_PAPER,
    a + " · " + d,
    a * d,
    "Überschlag: " + lead2(a) + " · " + d + " = " + lead2(a) * d + ". Das passt zu " + a * d + ".",
    partialProducts(a, d),
  );
}
/* hard (boss): three-digit number with a zero in the middle, second factor from 34 */
function mal2(hard) {
  return mk(function () {
    const a = hard ? ri(3, 9) * 100 + ri(2, 9) : ri(112, 689),
      b = hard ? ri(34, 89) : ri(12, 59),
      z = Math.floor(b / 10) * 10,
      e = b % 10;
    if (!e || a % 10 === 0) return null;
    return N(
      ON_PAPER,
      a + " · " + b,
      a * b,
      "Multipliziere zuerst mit den Zehnern, dann mit den Einern. Addiere beide Ergebnisse.",
      [a + " · " + b, "= " + a + " · " + z + " + " + a + " · " + e, "= " + a * z + " + " + a * e, "= " + a * b],
    );
  });
}
function divN(a, d, ruleIdx) {
  return N(
    ON_PAPER,
    a + " : " + d,
    a / d,
    (ruleIdx ? ruleIdx + " " : "") + "Probe: " + a / d + " · " + d + " = " + a + ".",
    [a + " : " + d, "= " + a / d],
  );
}
function m11Div1() {
  const d = ri(3, 9),
    Q = mk(function () {
      const q = ri(112, 1899);
      return String(q).indexOf("0") < 0 ? q : null;
    });
  return divN(Q * d, d);
}
function m11Div2() {
  const d = pick([12, 14, 15, 16, 18, 21, 24, 25, 32, 36, 45, 48, 52]),
    Q = ri(12, 68);
  return divN(Q * d, d);
}
function m11DivZero(two) {
  const r = mk(function () {
    const d = two ? pick([12, 15, 16, 18, 24, 25, 48]) : ri(2, 9),
      x = function () {
        return ri(1, 9);
      };
    const Q = Number(
      pick(["x0x", "xx0x", "x0xx", "xx0", "x00x", "x0x0"])
        .split("")
        .map(function (ch) {
          return ch === "0" ? 0 : x();
        })
        .join(""),
    );
    return Q * d <= 99999 ? [Q * d, d, Q] : null;
  });
  return divN(r[0], r[1], r[2] % 10 === 0 && String(r[2]).replace(/0+$/, "").indexOf("0") < 0 ? WDIV.end : WDIV.middle);
}
function m11Estimate(kind) {
  return mk(function () {
    let q,
      R,
      est,
      wrong,
      why,
      rough = null;
    if (kind === "times") {
      const a = ri(112, 889),
        b = ri(12, 89);
      R = a * b;
      est = lead(a) * lead(b);
      q = a + " · " + b;
      if (Math.abs(lead(a) - a) > 0.2 * a || Math.abs(lead(b) - b) > 0.2 * b) return null;
      const len = String(R).length,
        p = Math.pow(10, len - 1);
      wrong = [Math.round(R / 10) + ri(1, 8), R * 10 + ri(11, 98), R + Math.ceil((0.6 * R) / p) * p];
      why = "Überschlag: " + lead(a) + " · " + lead(b) + " = " + est + ". Nur " + R + " liegt in der Nähe.";
    } else if (kind === "divide") {
      /* rounded so that the estimate works out: divisor to tens, dividend to a multiple of that */
      const d = ri(12, 58),
        Q = ri(21, 89),
        a = Q * d,
        rd = lead(d),
        k = Math.round(a / rd / 5) * 5;
      R = Q;
      q = a + " : " + d;
      est = k;
      if (k < 10 || Math.abs(rd * k - a) > 0.12 * a || Math.abs(rd - d) > 0.2 * d) return null;
      wrong = [Q * 10 + ri(1, 9), Math.max(2, Math.round(Q / 10)), Q * 3 + ri(1, 5)];
      rough = lead(a) / lead(d);
      why = "Überschlag: " + rd * k + " : " + rd + " = " + k + ". Nur " + Q + " liegt in der Nähe.";
    } else {
      /* The wrong results are 3000 apart, so even a rough estimate decides. */
      const plus = chance(0.5),
        a = ri(2100, 8899),
        b = ri(1100, a - 600),
        ra = Math.round(a / 100) * 100,
        rb = Math.round(b / 100) * 100;
      if (plus && a + b > 9999) return null;
      R = plus ? a + b : a - b;
      est = plus ? ra + rb : ra - rb;
      q = a + (plus ? " + " : " − ") + b;
      wrong = [R + 3000, R + 6000].concat(R > 3300 ? [R - 3000] : [R + 9000]);
      why = "Überschlag: " + ra + (plus ? " + " : " − ") + rb + " = " + est + ". Nur " + R + " liegt in der Nähe.";
    }
    const dR = Math.abs(R - est);
    if (
      uniq(wrong.concat([R])).length < 4 ||
      wrong.some(function (w) {
        return Math.abs(w - est) < 3 * dR + 0.2 * est;
      })
    )
      return null;
    if (
      rough !== null &&
      wrong.some(function (w) {
        return Math.abs(w - rough) <= 1.5 * Math.abs(R - rough);
      })
    )
      return null;
    return C("Überschlag: Welches Ergebnis kann stimmen?", q, String(R), shuffle(wrong.map(String)), why);
  });
}

/* ================= m12 Newspaper detective ================= */
const PAPER = "Die Lagunen-Post";
const DISCL = "Der Artikel ist erfunden. Die Zahlen sind ausgedacht.";
function artDate() {
  const d = pick([
    [30, "November"],
    [7, "Dezember"],
    [14, "Dezember"],
  ]);
  return "Montag, " + d[0] + ". " + d[1];
}
/* Limit for a claim "more than X". yes: the claim is true. */
function claim(v, step, yes) {
  const X = yes ? Math.floor((v - 1) / step) * step : Math.ceil((v + 1) / step) * step;
  return X > 0 && X !== v ? X : null;
}
/* Both claims are chosen so that a trap from the article flips the verdict:
   for the sales the prepared amount (too much) or the amount of the first hour (too little),
   for the costs the income of somebody else's stall (added or subtracted). */
function commonNums(c, o) {
  const cap = pick(c.cap),
    nb = ri(c.nb[0], c.nb[1]),
    T = cap * nb;
  const p = pick(c.p),
    Sv = nonRound(c.S[0], c.S[1]),
    Mv = nonRound(Math.round(Sv * 0.35), Math.round(Sv * 0.7));
  let V = Math.ceil(Sv / c.Vstep) * c.Vstep;
  if (V - Sv < 40) V += c.Vstep;
  const yes = chance(0.5),
    X = claim(Sv * p, c.Xstep, yes);
  if (!X || Math.abs(Sv * p - X) < 15 || (yes ? Mv * p >= X : V * p <= X)) return null;
  const Cs = pick(c.Csum),
    c1 = c.Cstep * ri(2, Cs / c.Cstep - 2),
    c2 = Cs - c1,
    c3 = c.c3step * ri(c.c3[0], c.c3[1]),
    Nn = ri(c.N[0], c.N[1]),
    z = 10 * ri(c.z[0], c.z[1]);
  const rest = o.I - Cs - c3,
    yes2 = chance(0.5),
    Y = rest > z ? claim(rest, c.Ystep, yes2) : null,
    h = c.h();
  if (!Y || Math.abs(rest - Y) < 20 || (yes2 ? rest - z >= Y : rest + z <= Y)) return null;
  if (c1 === c2 || c3 % 100 === 0 || z % 50 === 0 || (c3 % c.Cstep === 0 && c.Cstep > 10)) return null;
  Object.assign(o, {
    cap: cap,
    nb: nb,
    T: T,
    p: p,
    S: Sv,
    V: V,
    M: Mv,
    X: X,
    trapB: yes ? Mv * p : V * p,
    c1: c1,
    c2: c2,
    c3: c3,
    Cs: Cs,
    N: Nn,
    z: z,
    rest: rest,
    Y: Y,
    trapK: yes2 ? rest - z : rest + z,
    h: h,
  });
  return o;
}
function fullNums(c) {
  return mk(function () {
    const E = c.step * ri(c.E[0], c.E[1]),
      Kk = c.step * ri(c.K[0], c.K[1]),
      G = E + Kk,
      pE = pick(c.pE),
      pK = pick(c.pK);
    const o = commonNums(c, { E: E, K: Kk, G: G, pE: pE, pK: pK, I: E * pE + Kk * pK });
    if (!o || E === Kk || pK >= pE || (c.TinG && o.T >= G - 50)) return null;
    /* chairs: at least as many as guests */
    if (c.TgeG) {
      o.nb = Math.ceil(G / o.cap) + ri(0, 3);
      o.T = o.cap * o.nb;
    }
    const all = [
      G,
      E,
      Kk,
      pE,
      pK,
      o.T,
      o.cap,
      o.nb,
      o.V,
      o.S,
      o.M,
      o.p,
      o.X,
      o.c1,
      o.c2,
      o.c3,
      o.Cs,
      o.N,
      o.z,
      o.I,
      o.Y,
      o.rest,
      o.S * o.p,
    ].concat(o.h.nums);
    return uniq(all).length === all.length ? o : null;
  });
}
function wkNums(c) {
  return mk(function () {
    const sum = pick(c.sum),
      d = c.dstep * (2 * ri(c.d[0], c.d[1]) + 1),
      sw = chance(0.5);
    const a = sw ? sum / 2 + d : sum / 2 - d,
      b = sum - a;
    const o = commonNums(c, { A: a, B: b, sum: sum, I: c.Istep * ri(c.I[0], c.I[1]) });
    if (!o || o.T >= Math.min(a, b)) return null;
    const all = [
      a,
      b,
      sum,
      Math.abs(a - b),
      o.T,
      o.cap,
      o.nb,
      o.V,
      o.S,
      o.M,
      o.p,
      o.X,
      o.c1,
      o.c2,
      o.c3,
      o.Cs,
      o.N,
      o.z,
      o.I,
      o.Y,
      o.rest,
      o.S * o.p,
    ].concat(o.h.nums);
    return uniq(all).length === all.length ? o : null;
  });
}
const f = fmt;
const SKINS = [
  {
    full: true,
    cfg: {
      step: 50,
      E: [12, 36],
      K: [16, 48],
      pE: [9, 10, 12, 14],
      pK: [4, 5, 6, 7],
      cap: [36, 45, 48, 52, 54],
      nb: [12, 29],
      TinG: true,
      S: [620, 1480],
      Vstep: 500,
      p: [2, 3, 4],
      Xstep: 100,
      Csum: [2000, 3000],
      Cstep: 250,
      c3step: 10,
      c3: [22, 68],
      N: [12, 38],
      z: [42, 96],
      Ystep: 1000,
      h: function () {
        const a = pick([16, 17]),
          b = pick([21, 22]);
        return { nums: [a, b], a: a, b: b };
      },
    },
    make: function (n) {
      return {
        head: "Laternennacht im Wildpark begeistert Familien",
        paras: [
          "Kranichtal. Bei der Laternennacht im Wildpark war am Samstag viel los: " +
            f(n.G) +
            " Gäste kamen, davon " +
            f(n.E) +
            " Erwachsene. Die übrigen Gäste waren Kinder. Erwachsene zahlten " +
            n.pE +
            " Euro Eintritt, Kinder " +
            n.pK +
            " Euro. Der Wildpark war an diesem Abend von " +
            n.h.a +
            " bis " +
            n.h.b +
            " Uhr geöffnet.",
          "Mit dem Bus in den Wald. Insgesamt " +
            f(n.T) +
            " Gäste kamen mit Bussen. In jeden Bus passen " +
            n.cap +
            " Personen, alle Busse waren voll.",
          "Futter für die Rehe. Besonders beliebt waren die Futterbecher für die Rehe. Die Tierpflegerinnen hatten " +
            f(n.V) +
            " Becher vorbereitet. Verkauft wurden " +
            f(n.S) +
            " Becher zu je " +
            n.p +
            " Euro, davon " +
            f(n.M) +
            " schon in der ersten Stunde.",
          "Was hat der Abend gekostet? Für die Beleuchtung zahlte der Wildpark " +
            f(n.c1) +
            " Euro, für die Musik " +
            f(n.c2) +
            " Euro und für das Extra-Heu für die " +
            n.N +
            " Rehe " +
            f(n.c3) +
            " Euro. Der Waffelstand einer Bäckerei nahm an diesem Abend " +
            f(n.z) +
            " Euro ein. Die Leiterin des Wildparks sagt: „Vom Eintritt bleiben nach Abzug dieser Kosten mehr als " +
            f(n.Y) +
            " Euro übrig.“",
        ],
        F: {
          G: f(n.G) + " Gäste",
          E: f(n.E) + " Erwachsene",
          pE: n.pE + " Euro Eintritt für Erwachsene",
          pK: n.pK + " Euro Eintritt für Kinder",
          h: "geöffnet von " + n.h.a + " bis " + n.h.b + " Uhr",
          T: f(n.T) + " Gäste in Bussen",
          cap: n.cap + " Personen pro Bus",
          V: f(n.V) + " vorbereitete Becher",
          S: f(n.S) + " verkaufte Becher",
          p: n.p + " Euro je Becher",
          c1: f(n.c1) + " Euro für die Beleuchtung",
          c2: f(n.c2) + " Euro für die Musik",
          c3: f(n.c3) + " Euro für das Extra-Heu",
          N: n.N + " Rehe",
          M: f(n.M) + " Becher in der ersten Stunde",
          Z: f(n.z) + " Euro vom Waffelstand",
        },
        rest: {
          q: "Wie viele Kinder waren bei der Laternennacht?",
          a: function (v) {
            return "Bei der Laternennacht waren " + v + " Kinder.";
          },
          u: function (v) {
            return "Die Kinder zahlten zusammen " + v + " Euro.";
          },
          unit: "Kinder",
          sig: "Von allen werden die Erwachsenen weggenommen. Übrig bleiben die Kinder. Also subtrahierst du.",
        },
        income: {
          q: "Wie viel Geld hat der Wildpark mit dem Eintritt eingenommen?",
          a: function (v) {
            return "Der Wildpark hat mit dem Eintritt " + v + " Euro eingenommen.";
          },
          u: function (v) {
            return "Zur Laternennacht kamen " + v + " Gäste.";
          },
          was: "Der Eintritt",
        },
        share: {
          q: "Wie viele Busse kamen zum Wildpark?",
          a: function (v) {
            return "Zum Wildpark kamen " + v + " Busse.";
          },
          u: function (v) {
            return "In jeden Bus passen " + v + " Personen.";
          },
          unit: "Busse",
          was: "Gäste",
          pro: "Bus",
          altogether: true,
        },
        claimQ: { who: "Eine Tierpflegerin", pron: "sie", withBr: "Mit den Futterbechern", pl: "Becher" },
        costs: {
          who: "Die Leiterin des Wildparks",
          pron: "sie",
          quote: "Vom Eintritt bleiben nach Abzug dieser Kosten mehr als " + f(n.Y) + " Euro übrig.",
          nq: "Wie viel Geld bleibt vom Eintritt nach Abzug der Kosten übrig?",
        },
      };
    },
  },
  {
    full: true,
    cfg: {
      step: 10,
      E: [24, 60],
      K: [30, 80],
      pE: [4, 5, 6],
      pK: [2, 3],
      cap: [12, 15, 16, 18, 24],
      nb: [23, 58],
      S: [310, 780],
      Vstep: 250,
      p: [2, 3],
      Xstep: 100,
      Csum: [500, 1000],
      Cstep: 50,
      c3step: 5,
      c3: [13, 39],
      N: [12, 38],
      z: [12, 38],
      Ystep: 100,
      h: function () {
        const a = pick([10, 11]),
          b = pick([16, 17]);
        return { nums: [a, b], a: a, b: b };
      },
    },
    make: function (n) {
      return {
        head: "Adventsbasar in der Schule lockt viele Gäste an",
        paras: [
          "Muschelstadt. Beim Adventsbasar in der Schule war am Samstag viel los: " +
            f(n.G) +
            " Gäste kamen, davon " +
            f(n.E) +
            " Erwachsene. Die übrigen Gäste waren Kinder. Erwachsene zahlten " +
            n.pE +
            " Euro Eintritt, Kinder " +
            n.pK +
            " Euro. Der Basar dauerte von " +
            n.h.a +
            " bis " +
            n.h.b +
            " Uhr.",
          "Plätzchen aus der Schulküche. Die Back-AG hat insgesamt " +
            f(n.T) +
            " Plätzchen gebacken und in Tüten gepackt. In jede Tüte kamen " +
            n.cap +
            " Plätzchen, alle Tüten wurden voll.",
          "Lose für die Tombola. Besonders beliebt war die Tombola. Die Schülervertretung hatte " +
            f(n.V) +
            " Lose vorbereitet. Verkauft wurden " +
            f(n.S) +
            " Lose zu je " +
            n.p +
            " Euro, davon " +
            f(n.M) +
            " schon in der ersten Stunde.",
          "Was hat der Basar gekostet? Für die Bühne zahlte die Schule " +
            f(n.c1) +
            " Euro, für die Technik " +
            f(n.c2) +
            " Euro und für den Punsch für die " +
            n.N +
            " Helfer " +
            f(n.c3) +
            " Euro. Der Bücherstand der Stadtbücherei nahm " +
            f(n.z) +
            " Euro ein. Die Schulleiterin sagt: „Vom Eintritt bleiben nach Abzug dieser Kosten mehr als " +
            f(n.Y) +
            " Euro übrig.“",
        ],
        F: {
          G: f(n.G) + " Gäste",
          E: f(n.E) + " Erwachsene",
          pE: n.pE + " Euro Eintritt für Erwachsene",
          pK: n.pK + " Euro Eintritt für Kinder",
          h: "Basar von " + n.h.a + " bis " + n.h.b + " Uhr",
          T: f(n.T) + " Plätzchen",
          cap: n.cap + " Plätzchen pro Tüte",
          V: f(n.V) + " vorbereitete Lose",
          S: f(n.S) + " verkaufte Lose",
          p: n.p + " Euro je Los",
          c1: f(n.c1) + " Euro für die Bühne",
          c2: f(n.c2) + " Euro für die Technik",
          c3: f(n.c3) + " Euro für den Punsch",
          N: n.N + " Helfer",
          M: f(n.M) + " Lose in der ersten Stunde",
          Z: f(n.z) + " Euro vom Bücherstand",
        },
        rest: {
          q: "Wie viele Kinder waren beim Adventsbasar?",
          a: function (v) {
            return "Beim Adventsbasar waren " + v + " Kinder.";
          },
          u: function (v) {
            return "Die Kinder zahlten zusammen " + v + " Euro.";
          },
          unit: "Kinder",
          sig: "Von allen werden die Erwachsenen weggenommen. Übrig bleiben die Kinder. Also subtrahierst du.",
        },
        income: {
          q: "Wie viel Geld hat die Schule mit dem Eintritt eingenommen?",
          a: function (v) {
            return "Die Schule hat mit dem Eintritt " + v + " Euro eingenommen.";
          },
          u: function (v) {
            return "Zum Adventsbasar kamen " + v + " Gäste.";
          },
          was: "Der Eintritt",
        },
        share: {
          q: "Wie viele Tüten hat die Back-AG gepackt?",
          a: function (v) {
            return "Die Back-AG hat " + v + " Tüten gepackt.";
          },
          u: function (v) {
            return "In jede Tüte kamen " + v + " Plätzchen.";
          },
          unit: "Tüten",
          was: "Plätzchen",
          pro: "Tüte",
          altogether: true,
        },
        claimQ: { who: "Ein Schülersprecher", pron: "er", withBr: "Mit den Losen", pl: "Lose" },
        costs: {
          who: "Die Schulleiterin",
          pron: "sie",
          quote: "Vom Eintritt bleiben nach Abzug dieser Kosten mehr als " + f(n.Y) + " Euro übrig.",
          nq: "Wie viel Geld bleibt vom Eintritt nach Abzug der Kosten übrig?",
        },
      };
    },
  },
  {
    full: true,
    cfg: {
      step: 20,
      E: [20, 60],
      K: [15, 50],
      pE: [8, 10, 12],
      pK: [3, 4, 5],
      cap: [24, 25, 32, 36, 45, 48],
      nb: [12, 28],
      TinG: true,
      S: [410, 960],
      Vstep: 500,
      p: [2, 3],
      Xstep: 100,
      Csum: [1000, 2000],
      Cstep: 50,
      c3step: 10,
      c3: [12, 48],
      N: [13, 38],
      z: [26, 48],
      Ystep: 500,
      h: function () {
        const a = pick([3, 4, 5]);
        return { nums: [a], a: a };
      },
    },
    make: function (n) {
      return {
        head: "Nikolauslauf: Rote Mützen im Stadtpark",
        paras: [
          "Neuwellen. Beim Nikolauslauf im Stadtpark war am Sonntag viel los: " +
            f(n.G) +
            " Läuferinnen und Läufer gingen an den Start, davon " +
            f(n.E) +
            " Erwachsene. Die übrigen waren Kinder. Erwachsene zahlten " +
            n.pE +
            " Euro Startgeld, Kinder " +
            n.pK +
            " Euro. Die Strecke war " +
            n.h.a +
            " Kilometer lang.",
          "Start in Gruppen. Beim Hauptlauf wurden " +
            f(n.T) +
            " Läuferinnen und Läufer in Gruppen aufgeteilt. In jeder Gruppe liefen " +
            n.cap +
            " Personen, alle Gruppen waren voll.",
          "Heißer Punsch im Ziel. Besonders beliebt war der Kinderpunsch im Ziel. Der Sportverein hatte " +
            f(n.V) +
            " Becher vorbereitet. Verkauft wurden " +
            f(n.S) +
            " Becher zu je " +
            n.p +
            " Euro, davon " +
            f(n.M) +
            " schon in der ersten Stunde.",
          "Was hat der Lauf gekostet? Für die Zeitmessung zahlte der Sportverein " +
            f(n.c1) +
            " Euro, für die Absperrungen " +
            f(n.c2) +
            " Euro und für die Mützen der " +
            n.N +
            " Helfer " +
            f(n.c3) +
            " Euro. Der Würstchenstand der Feuerwehr nahm " +
            f(n.z) +
            " Euro ein. Der Kassenwart sagt: „Vom Startgeld bleiben nach Abzug dieser Kosten mehr als " +
            f(n.Y) +
            " Euro übrig.“",
        ],
        F: {
          G: f(n.G) + " Läuferinnen und Läufer",
          E: f(n.E) + " Erwachsene",
          pE: n.pE + " Euro Startgeld für Erwachsene",
          pK: n.pK + " Euro Startgeld für Kinder",
          h: n.h.a + " Kilometer Strecke",
          T: f(n.T) + " Personen im Hauptlauf",
          cap: n.cap + " Personen pro Gruppe",
          V: f(n.V) + " vorbereitete Becher",
          S: f(n.S) + " verkaufte Becher",
          p: n.p + " Euro je Becher",
          c1: f(n.c1) + " Euro für die Zeitmessung",
          c2: f(n.c2) + " Euro für die Absperrungen",
          c3: f(n.c3) + " Euro für die Mützen",
          N: n.N + " Helfer",
          M: f(n.M) + " Becher in der ersten Stunde",
          Z: f(n.z) + " Euro vom Würstchenstand",
        },
        rest: {
          q: "Wie viele Kinder liefen beim Nikolauslauf mit?",
          a: function (v) {
            return "Beim Nikolauslauf liefen " + v + " Kinder mit.";
          },
          u: function (v) {
            return "Die Kinder zahlten zusammen " + v + " Euro.";
          },
          unit: "Kinder",
          sig: "Von allen werden die Erwachsenen weggenommen. Übrig bleiben die Kinder. Also subtrahierst du.",
        },
        income: {
          q: "Wie viel Startgeld hat der Sportverein eingenommen?",
          a: function (v) {
            return "Der Sportverein hat " + v + " Euro Startgeld eingenommen.";
          },
          u: function (v) {
            return "Beim Nikolauslauf starteten " + v + " Personen.";
          },
          was: "Das Startgeld",
        },
        share: {
          q: "Wie viele Gruppen starteten beim Hauptlauf?",
          a: function (v) {
            return "Beim Hauptlauf starteten " + v + " Gruppen.";
          },
          u: function (v) {
            return "In jeder Gruppe liefen " + v + " Personen.";
          },
          unit: "Gruppen",
          was: "Läuferinnen und Läufer",
          pro: "Gruppe",
        },
        claimQ: { who: "Die Vorsitzende des Sportvereins", pron: "sie", withBr: "Mit dem Kinderpunsch", pl: "Becher" },
        costs: {
          who: "Der Kassenwart",
          pron: "er",
          quote: "Vom Startgeld bleiben nach Abzug dieser Kosten mehr als " + f(n.Y) + " Euro übrig.",
          nq: "Wie viel Geld bleibt vom Startgeld nach Abzug der Kosten übrig?",
        },
      };
    },
  },
  {
    full: true,
    cfg: {
      step: 10,
      E: [35, 90],
      K: [20, 60],
      pE: [12, 14, 15, 18],
      pK: [6, 7, 8, 9],
      cap: [24, 28, 32, 36, 42],
      nb: [13, 29],
      TgeG: true,
      S: [210, 680],
      Vstep: 250,
      p: [2, 3],
      Xstep: 100,
      Csum: [2000, 3000],
      Cstep: 250,
      c3step: 10,
      c3: [22, 68],
      N: [16, 38],
      z: [42, 96],
      Ystep: 1000,
      h: function () {
        const a = pick([90, 100, 110, 120]);
        return { nums: [a], a: a };
      },
    },
    make: function (n) {
      return {
        head: "Wintermusical füllt die Stadthalle",
        paras: [
          "Nebelhafen. Das Wintermusical der Musikschule war am Samstag gut besucht: " +
            f(n.G) +
            " Gäste kamen in die Stadthalle, davon " +
            f(n.E) +
            " Erwachsene. Die übrigen Gäste waren Kinder. Erwachsene zahlten " +
            n.pE +
            " Euro Eintritt, Kinder " +
            n.pK +
            " Euro. Die Vorstellung dauerte " +
            n.h.a +
            " Minuten.",
          "Stühle in langen Reihen. Im großen Saal stellten Helfer insgesamt " +
            f(n.T) +
            " Stühle auf. In jeder Reihe standen " +
            n.cap +
            " Stühle, alle Reihen waren gleich lang.",
          "Programmhefte zum Mitnehmen. Besonders beliebt waren die bunten Programmhefte. Die Musikschule hatte " +
            f(n.V) +
            " Hefte drucken lassen. Verkauft wurden " +
            f(n.S) +
            " Hefte zu je " +
            n.p +
            " Euro, davon " +
            f(n.M) +
            " schon in der Pause.",
          "Was hat der Abend gekostet? Für die Saalmiete zahlte die Musikschule " +
            f(n.c1) +
            " Euro, für die Technik " +
            f(n.c2) +
            " Euro und für die Kostüme der " +
            n.N +
            " Kinder im Chor " +
            f(n.c3) +
            " Euro. Das Café in der Stadthalle nahm an diesem Abend " +
            f(n.z) +
            " Euro ein. Die Leiterin der Musikschule sagt: „Vom Eintritt bleiben nach Abzug dieser Kosten mehr als " +
            f(n.Y) +
            " Euro übrig.“",
        ],
        F: {
          G: f(n.G) + " Gäste",
          E: f(n.E) + " Erwachsene",
          pE: n.pE + " Euro Eintritt für Erwachsene",
          pK: n.pK + " Euro Eintritt für Kinder",
          h: n.h.a + " Minuten Vorstellung",
          T: f(n.T) + " Stühle im großen Saal",
          cap: n.cap + " Stühle pro Reihe",
          V: f(n.V) + " gedruckte Hefte",
          S: f(n.S) + " verkaufte Hefte",
          p: n.p + " Euro je Heft",
          c1: f(n.c1) + " Euro Saalmiete",
          c2: f(n.c2) + " Euro für die Technik",
          c3: f(n.c3) + " Euro für die Kostüme",
          N: n.N + " Kinder im Chor",
          M: f(n.M) + " Hefte in der Pause",
          Z: f(n.z) + " Euro vom Café",
        },
        rest: {
          q: "Wie viele Kinder sahen das Wintermusical?",
          a: function (v) {
            return v + " Kinder sahen das Wintermusical.";
          },
          u: function (v) {
            return "Die Kinder zahlten zusammen " + v + " Euro.";
          },
          unit: "Kinder",
          sig: "Von allen werden die Erwachsenen weggenommen. Übrig bleiben die Kinder. Also subtrahierst du.",
        },
        income: {
          q: "Wie viel Geld hat die Musikschule mit dem Eintritt eingenommen?",
          a: function (v) {
            return "Die Musikschule hat mit dem Eintritt " + v + " Euro eingenommen.";
          },
          u: function (v) {
            return "Zum Wintermusical kamen " + v + " Gäste.";
          },
          was: "Der Eintritt",
        },
        share: {
          q: "Wie viele Stuhlreihen standen im großen Saal?",
          a: function (v) {
            return "Im großen Saal standen " + v + " Stuhlreihen.";
          },
          u: function (v) {
            return "In jeder Reihe standen " + v + " Stühle.";
          },
          unit: "Reihen",
          was: "Stühle",
          pro: "Reihe",
          altogether: true,
        },
        claimQ: { who: "Ein Musiklehrer", pron: "er", withBr: "Mit den Programmheften", pl: "Hefte" },
        costs: {
          who: "Die Leiterin der Musikschule",
          pron: "sie",
          quote: "Vom Eintritt bleiben nach Abzug dieser Kosten mehr als " + f(n.Y) + " Euro übrig.",
          nq: "Wie viel Geld bleibt vom Eintritt nach Abzug der Kosten übrig?",
        },
      };
    },
  },
  {
    full: false,
    cfg: {
      sum: [6000, 8000, 10000, 12000],
      dstep: 50,
      d: [2, 14],
      cap: [12, 14, 16, 18, 24],
      nb: [13, 38],
      S: [410, 960],
      Vstep: 500,
      p: [3, 4, 5],
      Xstep: 100,
      Istep: 100,
      I: [90, 240],
      Csum: [3000, 4000, 5000],
      Cstep: 250,
      c3step: 10,
      c3: [22, 68],
      N: [13, 28],
      z: [42, 96],
      Ystep: 1000,
      h: function () {
        const a = pick([16, 17, 18]);
        return { nums: [a], a: a };
      },
    },
    make: function (n) {
      return {
        head: "Lichterfest am Stausee lockt Tausende an",
        paras: [
          "Silbersund am See. Das Lichterfest am Stausee hat am Wochenende viele Gäste angelockt. Am Samstag kamen " +
            f(n.A) +
            " Gäste, am Sonntag " +
            f(n.B) +
            ". An beiden Tagen begann das Fest um " +
            n.h.a +
            " Uhr.",
          "Mit dem Boot über den See. " +
            f(n.T) +
            " Gäste fuhren mit dem Lichterboot über den See. In das Boot passen bei jeder Fahrt " +
            n.cap +
            " Personen, alle Plätze waren besetzt.",
          "Laternen zum Selberbasteln. Besonders beliebt waren die Bastel-Laternen. Der Förderverein hatte " +
            f(n.V) +
            " Laternen vorbereitet. Verkauft wurden " +
            f(n.S) +
            " Laternen zu je " +
            n.p +
            " Euro, davon " +
            f(n.M) +
            " schon am Samstag.",
          "Was bleibt in der Kasse? Die Gemeinde nahm an beiden Tagen zusammen " +
            f(n.I) +
            " Euro ein. Das Feuerwerk kostete " +
            f(n.c1) +
            " Euro, die Bühne " +
            f(n.c2) +
            " Euro und die Schwimmwesten für die " +
            n.N +
            " Helfer " +
            f(n.c3) +
            " Euro. Der Waffelstand eines Cafés nahm " +
            f(n.z) +
            " Euro ein. Der Bürgermeister sagt: „Nach Abzug dieser Kosten bleiben mehr als " +
            f(n.Y) +
            " Euro übrig.“",
        ],
        F: {
          A: f(n.A) + " Gäste am Samstag",
          B: f(n.B) + " Gäste am Sonntag",
          h: "Beginn um " + n.h.a + " Uhr",
          T: f(n.T) + " Gäste im Lichterboot",
          cap: n.cap + " Personen pro Fahrt",
          V: f(n.V) + " vorbereitete Laternen",
          S: f(n.S) + " verkaufte Laternen",
          p: n.p + " Euro je Laterne",
          I: f(n.I) + " Euro Einnahmen",
          c1: f(n.c1) + " Euro für das Feuerwerk",
          c2: f(n.c2) + " Euro für die Bühne",
          c3: f(n.c3) + " Euro für die Schwimmwesten",
          N: n.N + " Helfer",
          M: f(n.M) + " Laternen am Samstag",
          Z: f(n.z) + " Euro vom Waffelstand",
        },
        total2: {
          q: "Wie viele Gäste kamen am Wochenende insgesamt zum Lichterfest?",
          a: function (v) {
            return "Am Wochenende kamen insgesamt " + v + " Gäste zum Lichterfest.";
          },
          unit: "Gäste",
        },
        difference: {
          q: "Wie groß ist der Unterschied zwischen den Gästezahlen am Samstag und am Sonntag?",
          a: function (v) {
            return "Der Unterschied zwischen Samstag und Sonntag beträgt " + v + " Gäste.";
          },
          unit: "Gäste",
        },
        share: {
          q: "Wie viele Fahrten machte das Lichterboot?",
          a: function (v) {
            return "Das Lichterboot machte " + v + " Fahrten.";
          },
          u: function (v) {
            return "In das Boot passen bei jeder Fahrt " + v + " Personen.";
          },
          unit: "Fahrten",
          was: "Gäste",
          pro: "Fahrt",
        },
        claimQ: { who: "Die Vorsitzende des Fördervereins", pron: "sie", withBr: "Mit den Laternen", pl: "Laternen" },
        costs: {
          who: "Der Bürgermeister",
          pron: "er",
          quote: "Nach Abzug dieser Kosten bleiben mehr als " + f(n.Y) + " Euro übrig.",
          nq: "Wie viel Geld bleibt nach Abzug der Kosten übrig?",
        },
      };
    },
  },
  {
    full: false,
    cfg: {
      sum: [2000, 3000, 4000],
      dstep: 10,
      d: [3, 22],
      cap: [12, 18, 24, 36, 48],
      nb: [14, 39],
      S: [215, 590],
      Vstep: 250,
      p: [4, 5, 6],
      Xstep: 100,
      Istep: 50,
      I: [70, 190],
      Csum: [1000, 2000],
      Cstep: 50,
      c3step: 10,
      c3: [12, 48],
      N: [23, 68],
      z: [26, 48],
      Ystep: 500,
      h: function () {
        return { nums: [] };
      },
    },
    make: function (n) {
      return {
        head: "Adventsmarkt im Tierheim: Viele Gäste, viele Spenden",
        paras: [
          "Sonnwinkel. Beim Adventsmarkt im Tierheim war am Wochenende viel los. Am Samstag kamen " +
            f(n.A) +
            " Gäste, am Sonntag " +
            f(n.B) +
            ". Zurzeit leben " +
            n.N +
            " Hunde und Katzen im Tierheim.",
          "Futter in Kisten. Viele Gäste brachten Futterdosen mit. Die Helfer zählten insgesamt " +
            f(n.T) +
            " Dosen und packten sie in Kisten. In jede Kiste passen " +
            n.cap +
            " Dosen, alle Kisten wurden voll.",
          "Kalender mit Tierfotos. Besonders beliebt war der neue Tierkalender. Das Tierheim hatte " +
            f(n.V) +
            " Kalender drucken lassen. Verkauft wurden " +
            f(n.S) +
            " Kalender zu je " +
            n.p +
            " Euro, davon " +
            f(n.M) +
            " schon am Samstag.",
          "Was bleibt für die Tiere? An beiden Tagen zusammen nahm das Tierheim " +
            f(n.I) +
            " Euro ein. Für die Zelte zahlte es " +
            f(n.c1) +
            " Euro, für die Heizung " +
            f(n.c2) +
            " Euro und für die Würstchen am Grill " +
            f(n.c3) +
            " Euro. Der Stand einer Imkerei nahm " +
            f(n.z) +
            " Euro ein. Die Leiterin des Tierheims sagt: „Nach Abzug dieser Kosten bleiben mehr als " +
            f(n.Y) +
            " Euro für die Tiere übrig.“",
        ],
        F: {
          A: f(n.A) + " Gäste am Samstag",
          B: f(n.B) + " Gäste am Sonntag",
          h: n.N + " Hunde und Katzen",
          T: f(n.T) + " Futterdosen",
          cap: n.cap + " Dosen pro Kiste",
          V: f(n.V) + " gedruckte Kalender",
          S: f(n.S) + " verkaufte Kalender",
          p: n.p + " Euro je Kalender",
          I: f(n.I) + " Euro Einnahmen",
          c1: f(n.c1) + " Euro für die Zelte",
          c2: f(n.c2) + " Euro für die Heizung",
          c3: f(n.c3) + " Euro für die Würstchen",
          N: n.N + " Hunde und Katzen",
          M: f(n.M) + " Kalender am Samstag",
          Z: f(n.z) + " Euro vom Stand der Imkerei",
        },
        total2: {
          q: "Wie viele Gäste kamen am Wochenende insgesamt zum Adventsmarkt?",
          a: function (v) {
            return "Am Wochenende kamen insgesamt " + v + " Gäste zum Adventsmarkt.";
          },
          unit: "Gäste",
        },
        difference: {
          q: "Wie groß ist der Unterschied zwischen den Gästezahlen am Samstag und am Sonntag?",
          a: function (v) {
            return "Der Unterschied zwischen Samstag und Sonntag beträgt " + v + " Gäste.";
          },
          unit: "Gäste",
        },
        share: {
          q: "Wie viele Kisten wurden gepackt?",
          a: function (v) {
            return "Es wurden " + v + " Kisten gepackt.";
          },
          u: function (v) {
            return "In jede Kiste passen " + v + " Dosen.";
          },
          unit: "Kisten",
          was: "Dosen",
          pro: "Kiste",
          altogether: true,
        },
        claimQ: { who: "Eine Tierpflegerin", pron: "sie", withBr: "Mit den Kalendern", pl: "Kalender" },
        costs: {
          who: "Die Leiterin des Tierheims",
          pron: "sie",
          quote: "Nach Abzug dieser Kosten bleiben mehr als " + f(n.Y) + " Euro für die Tiere übrig.",
          nq: "Wie viel Geld bleibt nach Abzug der Kosten für die Tiere übrig?",
        },
      };
    },
  },
];
function lcFirst(s) {
  return s.charAt(0).toLowerCase() + s.slice(1);
}
/* Per article: what the division asks for, what the income is called, the words for both traps and the name of the other stall. */
const EXTRA = [
  {
    vg: "Anzahl der Busse",
    vf: "Personen pro Bus",
    ew: "Eintritt",
    prep: "vorbereiteten",
    fr: "aus der ersten Stunde",
    otherStall: "Der Waffelstand",
  },
  {
    vg: "Anzahl der Tüten",
    vf: "Plätzchen pro Tüte",
    ew: "Eintritt",
    prep: "vorbereiteten",
    fr: "aus der ersten Stunde",
    otherStall: "Der Bücherstand",
  },
  {
    vg: "Anzahl der Gruppen",
    vf: "Personen pro Gruppe",
    ew: "Startgeld",
    prep: "vorbereiteten",
    fr: "aus der ersten Stunde",
    otherStall: "Der Würstchenstand",
  },
  {
    vg: "Anzahl der Stuhlreihen",
    vf: "Stühle pro Reihe",
    ew: "Eintritt",
    prep: "gedruckten",
    fr: "aus der Pause",
    otherStall: "Das Café",
  },
  {
    vg: "Anzahl der Fahrten",
    vf: "Personen pro Fahrt",
    prep: "vorbereiteten",
    fr: "vom Samstag",
    otherStall: "Der Waffelstand",
  },
  {
    vg: "Anzahl der Kisten",
    vf: "Dosen pro Kiste",
    prep: "gedruckten",
    fr: "vom Samstag",
    otherStall: "Der Stand der Imkerei",
  },
];
/* Every question gets: need (required facts), wanted, wantedWrong, term, wrong (wrong calculations), sig (what happens to the numbers). */
function article(i) {
  const def = SKINS[i],
    X = EXTRA[i],
    n = def.full ? fullNums(def.cfg) : wkNums(def.cfg),
    s = def.make(n),
    Q = {};
  const scene = { k: "read", paper: PAPER, date: artDate(), head: s.head, text: s.paras.concat([DISCL]).join("\n\n") };
  if (def.full) {
    Q.rest = {
      q: s.rest.q,
      need: ["G", "E"],
      lure: ["pE", "pK", "T", "h", "cap"],
      wanted: "Anzahl der Kinder",
      wantedWrong: "Anzahl der Erwachsenen",
      term: S(n.G, n.E),
      wrong: [n.G + " + " + n.E, n.G + " − " + n.T, n.E + " − " + n.G],
      sig: s.rest.sig,
      unit: s.rest.unit,
      rw: "Vom Ganzen ziehst du den bekannten Teil ab.",
      a: s.rest.a(f(n.K)),
      wrongAns: [f(n.K), s.rest.a(f(n.G + n.E)), s.rest.u(f(n.K))],
    };
    Q.income = {
      q: s.income.q + " Es waren " + f(n.K) + " Kinder.",
      need: ["E", "pE", "pK"],
      givenExtra: [f(n.K) + " Kinder"],
      lure: ["cap", "p", "N", "T"],
      wanted: "Einnahmen aus dem " + X.ew,
      wantedWrong: "Anzahl aller Gäste",
      term: A(M(n.E, n.pE), M(n.K, n.pK)),
      wrong: [
        n.E + " + " + n.pE + " + " + n.K + " + " + n.pK,
        n.E + " · " + n.pK + " + " + n.K + " · " + n.pE,
        "(" + n.E + " + " + n.K + ") · (" + n.pE + " + " + n.pK + ")",
      ],
      sig: "Mehrmals derselbe Preis: Anzahl mal Preis, einmal für die Erwachsenen und einmal für die Kinder. Danach legst du beide Beträge zusammen.",
      unit: "€",
      rw: "Punktrechnung kommt vor Strichrechnung: erst beide Produkte, dann die Summe.",
      a: s.income.a(f(n.I)),
      wrongAns: [f(n.I), s.income.a(f(n.E + n.pE + n.K + n.pK)), s.income.u(f(n.I))],
    };
  } else {
    const big = Math.max(n.A, n.B),
      small = Math.min(n.A, n.B),
      tip =
        (n.A % 1000) + (n.B % 1000) === 1000
          ? "Geschickt: " + (n.A % 1000) + " und " + (n.B % 1000) + " ergeben zusammen 1000."
          : "Addiere stellenweise.";
    Q.total2 = {
      q: s.total2.q,
      need: ["A", "B"],
      lure: ["T", "S", "N", "V"],
      wanted: "Gäste an beiden Tagen zusammen",
      wantedWrong: "Unterschied zwischen Samstag und Sonntag",
      term: A(n.A, n.B),
      wrong: [n.A + " + " + n.B + " + " + n.T, n.A + " · 2", big + " − " + small],
      sig: "Die Gäste von beiden Tagen werden zusammengelegt. Also addierst du.",
      unit: s.total2.unit,
      rw: tip,
      a: s.total2.a(f(n.sum)),
      wrongAns: [f(n.sum), s.total2.a(f(big - small)), s.difference.a(f(n.sum))],
    };
    Q.difference = {
      q: s.difference.q,
      need: ["A", "B"],
      lure: ["T", "S", "N", "V"],
      wanted: "Unterschied zwischen Samstag und Sonntag",
      wantedWrong: "Gäste an beiden Tagen zusammen",
      term: S(big, small),
      wrong: [big + " − " + n.T, small + " − " + big, n.A + " + " + n.B],
      sig: "Zwei Zahlen werden verglichen. Der Unterschied ist die größere Zahl minus die kleinere. Also subtrahierst du.",
      unit: s.difference.unit,
      rw: "Der Unterschied ist die Differenz: größere Zahl minus kleinere Zahl.",
      a: s.difference.a(f(big - small)),
      wrongAns: [f(big - small), s.difference.a(f(n.sum)), s.total2.a(f(big - small))],
    };
  }
  Q.share = {
    q: s.share.q,
    need: ["T", "cap"],
    lure: ["N", "p", "V", def.full ? "pE" : "c3"],
    wanted: X.vg,
    wantedWrong: X.vf,
    term: D(n.T, n.cap),
    wrong: [n.T + " − " + n.cap, n.T + " + " + n.cap, n.T + " · " + n.cap],
    unit: s.share.unit,
    paper: true,
    sig:
      "Die " +
      s.share.was +
      " werden in gleich große Gruppen geteilt: " +
      n.cap +
      " pro " +
      s.share.pro +
      ". Also dividierst du." +
      (s.share.altogether ? " „Insgesamt“ nennt hier nur die Gesamtzahl." : ""),
    rw: "Probe: " + n.nb + " · " + n.cap + " = " + n.T + ".",
    a: s.share.a(n.nb),
    wrongAns: [String(n.nb), s.share.a(f(n.T - n.cap)), s.share.u(n.nb)],
  };
  Q.claimQ = {
    q:
      s.claimQ.who +
      " sagt: „" +
      s.claimQ.withBr +
      " haben wir mehr als " +
      f(n.X) +
      " Euro eingenommen.“ Hat " +
      s.claimQ.pron +
      " recht?",
    need: ["S", "p"],
    lure: ["V", "M", "N", "cap"],
    wanted: "Einnahmen " + lcFirst(s.claimQ.withBr),
    wantedWrong: "Anzahl der verkauften " + s.claimQ.pl,
    term: M(n.S, n.p),
    wrong: [n.V + " · " + n.p, n.M + " · " + n.p, n.S + " + " + n.p],
    sig:
      "Mehrmals derselbe Preis: Anzahl mal Preis. Also multiplizierst du. Es zählen alle verkauften " +
      s.claimQ.pl +
      ": nicht die " +
      X.prep +
      " und nicht nur die " +
      X.fr +
      ".",
    unit: "€",
    rw: "Anzahl mal Preis ergibt die Einnahmen.",
    verdict: [n.S * n.p, n.X, n.trapB],
    nq: "Wie viel Geld wurde " + lcFirst(s.claimQ.withBr) + " eingenommen?",
  };
  const ih = def.full ? " Rechne mit " + f(n.I) + " Euro " + X.ew + "." : "";
  Q.costs = {
    q: s.costs.who + " sagt: „" + s.costs.quote + "“ Hat " + s.costs.pron + " recht?" + ih,
    need: (def.full ? [] : ["I"]).concat(["c1", "c2", "c3"]),
    givenExtra: def.full ? [f(n.I) + " Euro " + X.ew] : [],
    lure: ["Z", "N", "p", "S"],
    wanted: "Geld, das nach Abzug der Kosten übrig bleibt",
    wantedWrong: "alle Kosten zusammen",
    term: S(n.I, A(A(n.c1, n.c2), n.c3)),
    wrong: [
      n.I + " − " + n.c1 + " + " + n.c2 + " + " + n.c3,
      n.I + " − (" + n.c1 + " + " + n.c2 + " + " + n.c3 + " + " + n.z + ")",
      n.c1 + " + " + n.c2 + " + " + n.c3,
    ],
    sig:
      "Vom Geld werden alle drei Kosten weggenommen. Also subtrahierst du. Die Klammer fasst die Kosten zusammen. " +
      X.otherStall +
      " gehört nicht dazu.",
    unit: "€",
    hintR: "Rechnen: Rechne geschickt.",
    rw: "Geschickt: " + n.c1 + " + " + n.c2 + " = " + n.Cs + ". Das ist eine runde Zahl.",
    verdict: [n.rest, n.Y, n.trapK],
    nq: s.costs.nq + ih,
  };
  return { scene: scene, F: s.F, Q: Q, n: n, s: s, full: def.full, X: X };
}
/* „Gegeben: …“ the way it should be written down: the required facts from the article and values from the question. */
function givenText(story, Q) {
  return (
    "Gegeben: " +
    (Q.givenExtra || [])
      .concat(
        Q.need.map(function (id) {
          return story.F[id];
        }),
      )
      .join(", ") +
    "."
  );
}
function givenWanted(story, Q) {
  return givenText(story, Q) + " Gesucht: " + Q.wanted + ".";
}
const ON_PAPER_FULL = "Schreibe auf Papier Gegeben, Gesucht, Rechnung und Antwort auf.";
function verdictItem(Q, sc, hint) {
  const v = Q.verdict[0],
    X = Q.verdict[1],
    trap = Q.verdict[2],
    more = v > X;
  const st = function (ja, val, gt) {
    return (
      (ja ? "Ja" : "Nein") + ", denn " + f(val) + " Euro sind " + (gt ? "mehr" : "weniger") + " als " + f(X) + " Euro."
    );
  };
  const wrong = [st(!more, v, !more), st(trap > X, trap, trap > X), more ? "Ja." : "Nein.", st(!more, v, more)];
  return C(
    hint || "Antworten: Welche Antwort ist richtig und vollständig?",
    Q.q,
    st(more, v, more),
    wrong,
    "Vergleiche dein Ergebnis mit der Behauptung. Begründe mit beiden Zahlen.",
    { scene: sc },
  );
}
/* Read (tap the given facts), organise (given facts are shown; choose wanted and calculation), calculate, answer. */
function articleSteps(story, Q) {
  const sc = story.scene,
    F = story.F;
  const need = Q.need.map(function (id) {
    return F[id];
  });
  const lures = uniq(
    sample(Q.lure, Q.need.length >= 4 ? 2 : 3).map(function (id) {
      return F[id];
    }),
  ).filter(function (l) {
    return need.indexOf(l) < 0;
  });
  const L = MS(
    "Lesen: Was ist gegeben? Tippe alle Angaben an, die du für diese Frage brauchst.",
    Q.q,
    need
      .map(function (l) {
        return [l, true];
      })
      .concat(
        lures.map(function (l) {
          return [l, false];
        }),
      ),
    "Markiere im Artikel nur die Angaben, die zur Frage gehören. Sie stehen später bei „Gegeben“. Die anderen lenken ab.",
    { scene: sc },
  );
  const opt = function (g, t) {
    return "Gesucht: " + g + ". Rechnung: " + t;
  };
  const Oo = C(
    "Ordnen: Was ist gesucht, und was passiert mit den Zahlen?",
    Q.q + " " + givenText(story, Q),
    opt(Q.wanted, str(Q.term)),
    [opt(Q.wanted, Q.wrong[0]), opt(Q.wanted, Q.wrong[1]), opt(Q.wantedWrong, Q.wrong[2])],
    Q.sig,
    { scene: sc },
  );
  const Rr = N(
    Q.paper ? "Rechnen: " + ON_PAPER : Q.hintR || "Rechnen: Berechne.",
    str(Q.term),
    val(Q.term),
    Q.rw,
    steps(Q.term),
    { unit: Q.unit, scene: sc },
  );
  const Aa = Q.verdict
    ? verdictItem(Q, sc)
    : C(
        "Antworten: Welcher Antwortsatz ist richtig und vollständig?",
        Q.q,
        Q.a,
        Q.wrongAns,
        "Ein Antwortsatz nennt die Zahl mit der richtigen Einheit und passt zur Frage.",
        { scene: sc },
      );
  return [L, Oo, Rr, Aa];
}
const FULL = [0, 1, 2, 3],
  WK = [4, 5],
  ALLA = [0, 1, 2, 3, 4, 5];
function m12Steps(kind) {
  if (kind === "total2") {
    const a = article(pick(WK));
    return articleSteps(a, a.Q.total2);
  }
  if (kind === "rest") {
    const a = article(pick(ALLA));
    return articleSteps(a, a.full ? a.Q.rest : a.Q.difference);
  }
  if (kind === "income") {
    const a = article(pick(FULL));
    return articleSteps(a, a.Q.income);
  }
  const a = article(pick(ALLA));
  return articleSteps(a, a.Q[kind]);
}
function m12Boss1() {
  const a = article(pick(FULL)),
    n = a.n,
    sc = a.scene;
  return [
    N(
      "Berechne. Schreibe auf Papier Rechnung und Antwortsatz auf.",
      a.s.rest.q,
      n.K,
      givenWanted(a, a.Q.rest) + " " + a.Q.rest.sig,
      steps(a.Q.rest.term),
      { unit: a.s.rest.unit, scene: sc },
    ),
    N(
      ON_PAPER_FULL + " Du brauchst dein Ergebnis von eben.",
      a.s.income.q,
      n.I,
      givenWanted(a, a.Q.income) + " " + a.Q.income.sig,
      steps(a.Q.income.term),
      { unit: "€", scene: sc },
    ),
    C(
      "Welcher Antwortsatz ist richtig und vollständig?",
      a.s.income.q,
      a.Q.income.a,
      a.Q.income.wrongAns,
      "Ein Antwortsatz nennt die Zahl mit der richtigen Einheit und passt zur Frage.",
      { scene: sc },
    ),
  ];
}
function m12Boss2() {
  const a = article(pick(ALLA)),
    n = a.n,
    sc = a.scene;
  return [
    N(
      ON_PAPER + " " + ON_PAPER_FULL,
      a.Q.share.q,
      n.nb,
      givenWanted(a, a.Q.share) + " " + a.Q.share.sig,
      steps(a.Q.share.term),
      { unit: a.Q.share.unit, scene: sc },
    ),
    N(
      ON_PAPER_FULL,
      a.Q.claimQ.nq,
      n.S * n.p,
      givenWanted(a, a.Q.claimQ) + " " + a.Q.claimQ.sig,
      steps(a.Q.claimQ.term),
      { unit: "€", scene: sc },
    ),
    verdictItem(a.Q.claimQ, sc, "Welche Antwort ist richtig und vollständig?"),
  ];
}
function m12Boss3() {
  const a = article(pick(ALLA)),
    n = a.n,
    sc = a.scene,
    Fa = a.F;
  return [
    N(
      "Rechne geschickt. " + ON_PAPER_FULL,
      a.Q.costs.nq,
      n.rest,
      givenWanted(a, a.Q.costs) + " " + a.Q.costs.rw,
      steps(a.Q.costs.term),
      { unit: "€", scene: sc },
    ),
    verdictItem(a.Q.costs, sc, "Welche Antwort ist richtig und vollständig?"),
    chance(0.5)
      ? C(
          "Welche Angabe hast du für diese Rechnung nicht gebraucht?",
          a.Q.costs.nq,
          Fa.N,
          [Fa.c1, Fa.c2, Fa.c3],
          "Für die Rechnung zählen nur die Kosten. Die Angabe „" + Fa.N + "“ lenkt nur ab.",
          { scene: sc },
        )
      : C(
          "Welche Angabe ist bei dieser Rechnung eine Falle?",
          a.Q.costs.nq,
          Fa.Z,
          [Fa.c1, Fa.c2, Fa.c3],
          a.X.otherStall + " gehört nicht dazu. Die Angabe „" + Fa.Z + "“ ist eine Falle.",
          { scene: sc },
        ),
  ];
}
function m12Signal() {
  const a = 10 * ri(42, 180),
    b = 10 * ri(21, 40),
    p = ri(2, 6),
    nn = ri(120, 480),
    c = pick([12, 24, 36, 48]),
    T = c * ri(12, 28),
    d = ri(4, 8),
    g = 50 * ri(8, 30),
    k = ri(2, 4),
    h = ri(12, 38);
  const PL = "Zwei Mengen werden zusammengelegt. Also addierst du.",
    JE = "„Je“ und „jede“ gibt es bei „mal“ und bei „geteilt“. ";
  const Q = [
    ["Am Samstag kamen " + f(a) + " Gäste, am Sonntag " + b + ". Wie viele Gäste kamen insgesamt?", 0, PL],
    [
      "Team Türkis sammelt " +
        b +
        " Euro, Team Orange " +
        (b + 30) +
        " Euro. Wie viel Geld haben beide Teams zusammen?",
      0,
      PL,
    ],
    [
      "Von " + f(a) + " Losen wurden " + b + " verkauft. Wie viele Lose sind übrig?",
      1,
      "Von den Losen wird etwas weggenommen. Also subtrahierst du.",
    ],
    [
      "Die Klasse hat " +
        f(a) +
        " Plätzchen gebacken. " +
        b +
        " wurden schon verkauft. Wie viele Plätzchen sind noch da?",
      1,
      "Von den Plätzchen wird etwas weggenommen. Der Rest bleibt. Also subtrahierst du.",
    ],
    [
      "Am Samstag kamen " + f(a) + " Gäste, am Sonntag " + b + ". Wie groß ist der Unterschied?",
      1,
      "Zwei Zahlen werden verglichen. Also subtrahierst du.",
    ],
    [
      "Am Samstag kamen " + f(a) + " Gäste, am Sonntag " + b + ". Wie viel mehr Gäste kamen am Samstag?",
      1,
      "Zwei Zahlen werden verglichen. „Wie viel mehr“ fragt nach dem Unterschied. Also subtrahierst du.",
    ],
    [
      "Eine Futtertüte kostet " +
        p +
        " Euro. Verkauft wurden insgesamt " +
        nn +
        " Tüten. Wie viel Geld brachten die Tüten ein?",
      2,
      "Mehrmals derselbe Preis: Anzahl mal Preis. Also multiplizierst du. „Insgesamt“ nennt hier nur die Anzahl.",
    ],
    [
      nn + " Kinder laufen je " + k + " Runden. Wie viele Runden sind das?",
      2,
      JE + "Hier wird es mehr. Also multiplizierst du.",
    ],
    [
      "Jeder der " + h + " Helfer bekommt " + k + " Würstchen. Wie viele Würstchen braucht man?",
      2,
      "Mehrmals dasselbe: " + h + " mal " + k + " Würstchen. Es wird mehr. Also multiplizierst du.",
    ],
    [
      "Verkauft wurden " + nn + " Lose zu je " + p + " Euro. Wie viel Geld wurde eingenommen?",
      2,
      "Mehrmals derselbe Preis: Anzahl mal Preis. Also multiplizierst du.",
    ],
    [
      "An jedem der " + d + " Tage kommen " + f(g) + " Gäste. Wie viele Gäste kommen in dieser Zeit?",
      2,
      "Mehrmals dasselbe: " + d + " mal " + f(g) + " Gäste. Es wird mehr. Also multiplizierst du.",
    ],
    [
      "Insgesamt " +
        f(T) +
        " Gäste fahren mit Bussen. In jeden Bus passen " +
        c +
        " Personen. Wie viele Busse braucht man?",
      3,
      "Die Gäste werden in gleich große Gruppen geteilt: " +
        c +
        " pro Bus. Also dividierst du. „Insgesamt“ nennt hier nur die Gesamtzahl.",
    ],
    [
      "Die Klasse hat zusammen " +
        f(T) +
        " Plätzchen gebacken. In jede Tüte kommen " +
        c +
        " Plätzchen. Wie viele Tüten werden voll?",
      3,
      "Die Plätzchen werden in gleich große Gruppen geteilt: " + c + " pro Tüte. Also dividierst du.",
    ],
    [
      f(T) + " Stühle stehen in Reihen mit je " + c + " Stühlen. Wie viele Reihen sind es?",
      3,
      JE + "Hier wird aufgeteilt. Also dividierst du.",
    ],
    [
      f(T) + " Dosen werden in Kisten gepackt. In jede Kiste passen " + c + " Dosen. Wie viele Kisten werden voll?",
      3,
      "Die Dosen werden in gleich große Gruppen geteilt: " + c + " pro Kiste. Also dividierst du.",
    ],
    [
      c * d + " Äpfel werden gleichmäßig an " + d + " Klassen verteilt. Wie viele Äpfel bekommt jede Klasse?",
      3,
      JE + "Hier wird aufgeteilt. Also dividierst du.",
    ],
  ];
  const q = pick(Q);
  return CK(
    "Was passiert mit den Zahlen? Wähle die Rechenart.",
    q[0],
    [
      "zusammenlegen: addieren (+)",
      "wegnehmen oder vergleichen: subtrahieren (−)",
      "mehrmals dasselbe: multiplizieren (·)",
      "in gleich große Gruppen teilen: dividieren (:)",
    ],
    q[1],
    q[2],
  );
}
function m12Trap() {
  const Sv = nonRound(620, 1480),
    V = Math.ceil(Sv / 500) * 500 + 500,
    p = ri(2, 4),
    E = 50 * ri(12, 30),
    G = E + 50 * ri(16, 40),
    c1 = 250 * ri(3, 7),
    c3 = 10 * ri(22, 68),
    Nn = ri(12, 38);
  const cap = pick([36, 45, 48, 52]),
    T = cap * ri(12, 28),
    mins = pick([15, 25, 35]),
    x = 10 * ri(34, 88),
    kk = ri(11, 19),
    r = ri(3, 5),
    kids = 10 * ri(12, 48),
    pE = pick([10, 12, 14]),
    pK = pick([5, 6, 7]),
    deg = ri(2, 4);
  const a = 10 * ri(122, 288),
    b = 10 * ri(131, 299),
    days = ri(5, 9),
    g = 50 * ri(12, 40),
    age = pick([12, 15, 18, 25]),
    h1 = pick([10, 11]),
    h2 = pick([18, 19]),
    pf = pick([1, 2]);
  const Tt = [
    [
      "Futtertüten für die Ziegen",
      "Im Tierpark gab es am Sonntag Futtertüten für die Ziegen. Die Tierpfleger hatten " +
        f(V) +
        " Tüten vorbereitet. Verkauft wurden " +
        f(Sv) +
        " Tüten zu je " +
        p +
        " Euro.",
      "Wie viel Geld brachten die Futtertüten ein?",
      f(V) + " vorbereitete Tüten",
      [f(Sv) + " verkaufte Tüten", p + " Euro je Tüte"],
      "Geld bringen nur die verkauften Tüten. Die vorbereiteten Tüten sind eine Falle.",
    ],
    [
      "Viel los auf dem Weihnachtsmarkt",
      "Der Weihnachtsmarkt war am Samstag von " +
        h1 +
        " bis " +
        h2 +
        " Uhr geöffnet. Es kamen " +
        f(G) +
        " Gäste, davon " +
        f(E) +
        " Erwachsene. Die übrigen Gäste waren Kinder.",
      "Wie viele Kinder kamen?",
      "geöffnet von " + h1 + " bis " + h2 + " Uhr",
      [f(G) + " Gäste", f(E) + " Erwachsene"],
      "Für die Zahl der Kinder brauchst du nur die Gäste und die Erwachsenen. Die Uhrzeit lenkt ab.",
    ],
    [
      "Was das Fest gekostet hat",
      "Für die Musik zahlte der Tierpark " +
        f(c1) +
        " Euro. Der Extra-Fisch für die " +
        Nn +
        " Pinguine kostete " +
        c3 +
        " Euro.",
      "Wie viel zahlte der Tierpark für Musik und Fisch zusammen?",
      Nn + " Pinguine",
      [f(c1) + " Euro für die Musik", c3 + " Euro für den Fisch"],
      "Gefragt sind nur die Kosten. Die Zahl der Pinguine brauchst du nicht.",
    ],
    [
      "Eisbahn auf dem Marktplatz",
      "Die Stadt verkaufte an der Eisbahn " +
        f(Sv) +
        " Eintrittskarten zu je " +
        p +
        " Euro. Der Kakaostand einer Bäckerei nahm am selben Tag " +
        x +
        " Euro ein.",
      "Wie viel Geld nahm die Stadt ein?",
      x + " Euro vom Kakaostand",
      [f(Sv) + " Eintrittskarten", p + " Euro je Karte"],
      "Der Kakaostand gehört nicht der Stadt. Seine Einnahmen sind eine Falle.",
    ],
    [
      "Sponsorenlauf am Sportplatz",
      "Zum " +
        kk +
        ". Mal fand der Sponsorenlauf statt. " +
        kids +
        " Kinder liefen je " +
        r +
        " Runden um den Sportplatz.",
      "Wie viele Runden liefen alle Kinder zusammen?",
      "zum " + kk + ". Mal",
      [kids + " Kinder", r + " Runden je Kind"],
      "Wie oft der Lauf schon stattfand, ist für die Runden egal.",
    ],
    [
      "Mit dem Bus zum Fest",
      f(T) +
        " Gäste fuhren mit Bussen zum Fest. In jeden Bus passen " +
        cap +
        " Personen, alle Busse waren voll. Die Fahrt dauerte " +
        mins +
        " Minuten.",
      "Wie viele Busse fuhren zum Fest?",
      mins + " Minuten Fahrzeit",
      [f(T) + " Gäste in Bussen", cap + " Personen pro Bus"],
      "Für die Zahl der Busse ist die Fahrzeit egal.",
    ],
    [
      "Schulklassen im Museum",
      "Erwachsene zahlten " +
        pE +
        " Euro Eintritt, Kinder " +
        pK +
        " Euro. Am Vormittag kamen " +
        kids +
        " Kinder mit ihren Klassen.",
      "Wie viel Eintritt zahlten diese Kinder zusammen?",
      pE + " Euro für Erwachsene",
      [pK + " Euro für Kinder", kids + " Kinder"],
      "Gefragt ist nur nach den Kindern. Der Preis für Erwachsene lenkt ab.",
    ],
    [
      "Punsch am Stand der Schulband",
      "Ein Becher Kinderpunsch kostete " +
        (p + 1) +
        " Euro. Dazu kam ein Pfand von " +
        pf +
        " Euro, das man bei der Rückgabe wiederbekam. Verkauft wurden " +
        kids +
        " Becher, alle Becher kamen zurück.",
      "Wie viel Geld blieb dem Stand vom Punsch?",
      pf + " Euro Pfand",
      [p + 1 + " Euro je Becher", kids + " verkaufte Becher"],
      "Das Pfand bekommen die Gäste zurück. Es bleibt nicht beim Stand.",
    ],
    [
      "Rodelbahn gut besucht",
      "Bei " +
        deg +
        " Grad kamen am Samstag " +
        f(a) +
        " Gäste auf die Rodelbahn. Am Sonntag waren es " +
        f(b) +
        " Gäste.",
      "Wie viele Gäste kamen an beiden Tagen zusammen?",
      deg + " Grad",
      [f(a) + " Gäste am Samstag", f(b) + " Gäste am Sonntag"],
      "Die Temperatur brauchst du für die Rechnung nicht.",
    ],
    [
      "Eisbahn feiert Geburtstag",
      "Die " +
        age +
        " Jahre alte Eisbahn hatte in den Ferien an " +
        days +
        " Tagen geöffnet. An jedem Tag kamen " +
        f(g) +
        " Gäste.",
      "Wie viele Gäste kamen in den Ferien insgesamt?",
      age + " Jahre alt",
      [days + " Tage", f(g) + " Gäste pro Tag"],
      "Das Alter der Eisbahn brauchst du für die Rechnung nicht.",
    ],
  ];
  const t = pick(Tt);
  return C("Welche Angabe brauchst du für diese Frage nicht?", t[2], t[3], t[4], t[5], {
    scene: { k: "read", paper: PAPER, date: artDate(), head: t[0], text: t[1] },
  });
}

/* ================= Exam ================= */
function pre(letter, r) {
  [].concat(r).forEach(function (it) {
    it.hint = letter + " " + it.hint;
  });
  return r;
}
function exam() {
  /* 1 newspaper */
  const a = article(pick(FULL)),
    n = a.n,
    sc = a.scene,
    Q = a.Q;
  const s1 = [
    keyed(
      "m12.rest",
      N(
        "a) Berechne. Schreibe auf Papier Rechnung und Antwortsatz auf.",
        Q.rest.q,
        n.K,
        givenWanted(a, Q.rest) + " " + Q.rest.sig,
        steps(Q.rest.term),
        { unit: Q.rest.unit, scene: sc },
      ),
    ),
    keyed(
      "m12.einnahmen",
      N(
        "b) " + ON_PAPER_FULL + " Du brauchst dein Ergebnis aus a).",
        a.s.income.q,
        n.I,
        givenWanted(a, Q.income) + " " + Q.income.sig,
        steps(Q.income.term),
        { unit: "€", scene: sc },
      ),
    ),
    keyed(
      "m12.verteilen",
      N(
        "c) " + ON_PAPER + " " + ON_PAPER_FULL,
        Q.share.q,
        n.nb,
        givenWanted(a, Q.share) + " " + Q.share.sig,
        steps(Q.share.term),
        { unit: Q.share.unit, scene: sc },
      ),
    ),
    keyed(
      "m12.behauptung",
      N(
        "d) " + ON_PAPER_FULL + " Berechne zuerst die Einnahmen.",
        Q.claimQ.nq,
        n.S * n.p,
        givenWanted(a, Q.claimQ) + " " + Q.claimQ.sig,
        steps(Q.claimQ.term),
        { unit: "€", scene: sc },
      ),
    ),
    keyed("m12.behauptung", verdictItem(Q.claimQ, sc, "d) Antwort: Welche Antwort ist richtig und vollständig?")),
    keyed(
      "m12.kosten",
      N(
        "e) " + ON_PAPER_FULL + " Rechne geschickt.",
        Q.costs.nq,
        n.rest,
        givenWanted(a, Q.costs) + " " + Q.costs.rw,
        steps(Q.costs.term),
        { unit: "€", scene: sc },
      ),
    ),
    keyed("m12.kosten", verdictItem(Q.costs, sc, "e) Antwort: Welche Antwort ist richtig und vollständig?")),
  ];
  /* 2 find the mistake */
  const su = subTriple(4),
    di = divTriple(false);
  const s2 = [
    keyed("m6.sub-fehler", pre("a)", su[1])),
    keyed("m6.sub-fehler", pre("a)", su[2])),
    keyed("m6.div-fehler", pre("b)", di[1])),
    keyed("m6.div-fehler", pre("b)", di[2])),
  ];
  /* 3 order of operations */
  const r3 = mk(function () {
    const x = ri(2, 12),
      b = ri(2, 9),
      c = ri(2, 9),
      d = ri(1, 9),
      t1 = S(A(x, M(b, c)), d),
      t2 = S(M(A(x, b), c), d),
      t3 = tBracket();
    return ok(t1) && ok(t2) && val(t1) !== val(t2) ? [t1, t2, t3] : null;
  });
  const s3 = [
    keyed("m4.wert-punkt", pre("a)", calcN(r3[0]))),
    keyed("m4.wert-klammer", pre("b)", calcN(r3[1], "Berechne. Schreibe alle Rechenschritte auf."))),
    keyed("m4.wert-klammer", pre("c)", calcN(r3[2]))),
  ];
  /* 4 terms, calculation trees, technical terms */
  /* 4a varies: no bracket, bracket or optional bracket after plus (as in „Addiere zur Zahl 50 die Differenz …“) */
  const tb = rt2(pick(SH_K)),
    jan = m3Jan(false),
    art4 = ri(1, 3);
  let a4, k4;
  if (art4 === 3) {
    a4 = m2BracketOptional();
    k4 = "m2.klammer-optional";
  } else {
    a4 = m2Build(art4 === 1 ? SH_N : SH_K);
    k4 = art4 === 1 ? "m2.bauen-ohne-klammer" : "m2.bauen-mit-klammer";
  }
  const s4 = [
    keyed(k4, pre("a)", a4)),
    keyed(
      "m2.bauen-und-rechnen",
      pre(
        "a)",
        N(
          "Berechne den Wert des Terms.",
          a4.steps[0],
          Number(a4.steps[a4.steps.length - 1].slice(2)),
          "Rechne Schritt für Schritt: Klammern zuerst, dann Punkt vor Strich.",
          a4.steps,
        ),
      ),
    ),
    keyed("m2.term-zu-satz", pre("b)", termToSentence(tb, "Welcher Satz beschreibt den Term?", str(tb)))),
    keyed("m4.wert-klammer", pre("b)", m2Value(tb))),
    keyed("m3.jan-fehler", pre("c)", jan[0])),
    keyed("m3.jan-fehler", pre("c)", jan[2])),
    keyed("m1.boss-rollen", pre("d)", m1BossRoles())),
  ];
  /* 5 clever calculation */
  const tim = m8Tim(false);
  const s5 = [
    keyed("m10.summe-4", pre("a)", cleverN(sum4()))),
    keyed("m9.geschickt", pre("b)", m9Clever())),
    keyed("m10.produkt-3", pre("c)", cleverN(product3()))),
    keyed("m8.tim-fehler", pre("d)", tim[0])),
    keyed("m8.tim-fehler", pre("d)", tim[2])),
  ];
  /* 6 powers */
  const pw = powPair(1000, 5);
  const s6 = [
    keyed("m5.als-potenz", pre("a)", m5AsPower(pw))),
    keyed(
      "m5.berechnen",
      pre(
        "a)",
        N(
          "Berechne die Potenz.",
          powStr(pw.b, pw.e),
          pw.v,
          "Der Exponent sagt, wie oft die Basis als Faktor vorkommt.",
          powSteps(pw.b, pw.e),
        ),
      ),
    ),
    keyed("m5.bedeutung", pre("b)", m5NamesAndMeaning())),
    keyed("m5.lea", pre("c)", m5Lea())),
  ];
  return [
    { name: "1 Rechnen mit der Zeitung", items: s1 },
    { name: "2 Fehlersuche", items: s2 },
    { name: "3 Reihenfolge beim Rechnen", items: s3 },
    { name: "4 Terme, Rechenbäume und Fachbegriffe", items: s4 },
    { name: "5 Geschickt rechnen", items: s5 },
    { name: "6 Potenzen", items: s6 },
  ];
}

/* ================= Islands ================= */
const stations = [
  {
    id: "m1",
    ico: "tag",
    name: "Fachbegriffe",
    sub: "Summand, Faktor, Quotient",
    intro: "Jede Zahl in einer Rechnung hat einen Namen. Zeig mir, dass du alle kennst!",
    groups: [
      {
        n: 5,
        skills: [
          sk("m1.teile", "Teile einer Rechnung", function () {
            return m1Parts();
          }),
          sk("m1.ergebnis", "Name des Ergebnisses", m1ResultName),
          sk("m1.tuwort", "Tu-Wort und Rechenzeichen", m1Verb),
          sk("m1.rechnung-benennen", "Rechnung zum Fachbegriff", m1NameCalculation),
          sk("m1.fachsatz", "Fachwort ergänzen", m1TechSentence),
        ],
      },
      {
        n: 4,
        skills: [
          sk("m1.term-oder-nicht", "Was ist ein Term?", function () {
            return m1TermOrNot(false);
          }),
          sk("m1.term-wert", "Term und Wert", m1TermValue),
          sk("m1.begriff-im-satz", "Fachbegriff als Term", m1TermInSentence),
          sk("m1.potenz-begriffe", "Basis und Exponent", m1Power),
        ],
      },
    ],
    boss: [
      sk("m1.boss-rollen", "Fachbegriffe in zwei Rechnungen", m1BossRoles),
      sk("m1.boss-termart", "Art des Terms", m1BossTermKind),
      sk("m1.boss-terme", "Terme erkennen", function () {
        return m1TermOrNot(true);
      }),
    ],
  },
  {
    id: "m2",
    ico: "puzzle",
    name: "Satz und Term",
    sub: "Vom Auftrag zum Term",
    intro: "Aus einem Satz wird ein Term und aus einem Term ein Satz. Achte auf die Klammern!",
    groups: [
      {
        n: 3,
        skills: [
          sk("m2.bauen-ohne-klammer", "Term ohne Klammern bauen", function () {
            return m2Build(SH_N);
          }),
          sk("m2.bauen-mit-klammer", "Term mit Klammern bauen", function () {
            return m2Build(SH_K);
          }),
          sk("m2.vervielfachen", "Verdoppeln und Halbieren", m2Multiples),
          sk("m2.klammer-optional", "Klammer nach Plus", m2BracketOptional),
        ],
      },
      {
        n: 4,
        skills: [
          sk("m2.term-zu-satz", "Term in Worten", m2TermToSentence),
          sk("m2.satz-zu-term", "Satz als Term", m2SentenceToTerm),
          sk("m2.klammer-noetig", "Braucht der Term Klammern?", m2BracketNeeded),
          sk("m2.luecke", "Fachwort im Satz", m2Gap),
          sk("m2.klammer-weg", "Darf die Klammer weg?", m2BracketDrop),
        ],
      },
      {
        n: 2,
        skills: [
          sk("m2.bauen-und-rechnen", "Term bauen und berechnen", function () {
            const t = rt2(pick(SH_ALL));
            return [m2Build(null, t), m2Value(t)];
          }),
          sk("m2.waehlen-und-rechnen", "Term wählen und berechnen", function () {
            const r = mk(function () {
              const t = rt2(pick(SH_ALL)),
                w = wrongTerms(t);
              return w.length >= 3 ? { t: t, w: w } : null;
            });
            return [C("Welcher Term passt zum Satz?", sentence(r.t).s, str(r.t), r.w, whyTerm(r.t)), m2Value(r.t)];
          }),
        ],
      },
    ],
    boss: [
      sk("m2.boss-zwei-klammern", "Term mit zwei Klammern", m2Boss1),
      sk("m2.boss-term-zu-satz", "Langer Term in Worten", m2Boss2),
      sk("m2.boss-rueckwaerts", "Subtrahiere … von …", m2Boss3),
    ],
  },
  {
    id: "m3",
    ico: "tree",
    name: "Rechenbaum",
    sub: "Von oben nach unten",
    intro: "Im Rechenbaum siehst du, was zuerst gerechnet wird. Rechne von oben nach unten!",
    groups: [
      {
        n: 3,
        skills: [
          sk("m3.fuellen-klein", "Rechenbaum mit drei Zahlen", function () {
            return R(rt2(pick(SH_ALL)));
          }),
          sk("m3.fuellen-kette", "Rechenbaum mit vier Zahlen", function () {
            return R(sumChain4());
          }),
          sk("m3.fuellen-breit", "Breiter Rechenbaum", function () {
            return R(tree4bal());
          }),
        ],
      },
      {
        n: 3,
        skills: [
          sk("m3.baum-zu-term", "Term zum Rechenbaum", m3TreeToTerm),
          sk("m3.baum-bauen", "Term zum Rechenbaum bauen", m3BuildTree),
          sk("m3.baum-zu-satz", "Satz zum Rechenbaum", m3TreeToSentence),
          sk("m3.passt-der-baum", "Passt der Rechenbaum?", m3Matches),
          sk("m3.letzte-rechnung", "Letzte Rechnung", m3LastStep),
        ],
      },
      {
        n: 3,
        skills: [
          sk("m3.jan-fehler", "Klammern vergessen", function () {
            return m3Jan(false);
          }),
        ],
      },
    ],
    boss: [
      sk("m3.boss-baum", "Rechenbaum mit geschachtelten Klammern", function () {
        return R(treeNested());
      }),
      sk("m3.boss-jan", "Klammern im langen Term vergessen", function () {
        return m3Jan(true);
      }),
      sk("m3.boss-baum-bauen", "Term zum großen Rechenbaum", m3Boss3),
    ],
  },
  {
    id: "m4",
    ico: "order",
    name: "Was kommt zuerst?",
    sub: "Klammern, Potenzen, Punkt vor Strich",
    intro: "Klammern, Potenzen, Punkt vor Strich, dann von links nach rechts. Was kommt zuerst?",
    groups: [
      {
        n: 3,
        skills: [
          sk("m4.zuerst-punkt", "Punkt vor Strich", function () {
            return firstItem(tPoint());
          }),
          sk("m4.zuerst-links", "Von links nach rechts", function () {
            return firstItem(tLeft());
          }),
          sk("m4.zuerst-klammer", "Klammern zuerst", function () {
            return firstItem(tBracket());
          }),
          sk("m4.zuerst-potenz", "Potenzen zuerst", function () {
            return firstItem(tPower(false, true));
          }),
          sk("m4.zuerst-eckig", "Geschachtelte Klammern", function () {
            return firstItem(tSquare(chance(0.3)));
          }),
        ],
      },
      {
        n: 2,
        skills: [
          sk("m4.wert-punkt", "Rechnen ohne Klammern", function () {
            return calcN(chance(0.7) ? tPoint() : tLeft());
          }),
          sk("m4.wert-klammer", "Rechnen mit Klammern", function () {
            return calcN(tBracket());
          }),
          sk("m4.wert-potenz", "Rechnen mit Potenzen", function () {
            return calcN(tPower(false));
          }),
          sk("m4.wert-eckig", "Rechnen mit eckigen Klammern", function () {
            return calcN(tSquare(false));
          }),
        ],
      },
      {
        n: 2,
        skills: [
          sk("m4.klammern-setzen", "Klammern setzen", function () {
            return m4PlaceBrackets(false);
          }),
          sk("m4.vier-kinder", "Welcher Rechenweg stimmt?", m4FourKids),
        ],
      },
      { n: 2, skills: [sk("m4.paar", "Mit und ohne Klammern", m4Pair)] },
    ],
    boss: [
      sk("m4.boss-eckig", "Lange Terme mit eckigen Klammern", function () {
        return calcN(tSquare(true));
      }),
      sk("m4.boss-potenz", "Potenzen und Klammern", function () {
        return calcN(tPower(true));
      }),
      sk("m4.boss-klammern-setzen", "Klammern setzen für Profis", function () {
        return m4PlaceBrackets(true);
      }),
    ],
  },
  {
    id: "m5",
    ico: "power",
    name: "Potenzen",
    sub: "Basis und Exponent",
    intro: "Die Hochzahl sagt, wie oft die Basis als Faktor vorkommt. Lass dich nicht austricksen!",
    groups: [
      {
        n: 3,
        skills: [
          sk("m5.als-potenz", "Als Potenz schreiben", m5AsPower),
          sk("m5.als-produkt", "Als Produkt schreiben", m5AsProduct),
          sk("m5.bedeutung", "Was bedeutet die Potenz?", m5Meaning),
        ],
      },
      {
        n: 4,
        skills: [
          sk("m5.berechnen", "Potenz berechnen", m5Calculate),
          sk("m5.zehnerpotenz", "Zehnerpotenzen", m5Tens),
          sk("m5.lea", "Potenz ist kein Mal", m5Lea),
          sk("m5.vergleich", "Basis und Exponent vertauscht", m5Compare),
          sk("m5.im-term", "Potenz im Term", function () {
            return calcN(tPower(false));
          }),
        ],
      },
      {
        n: 2,
        skills: [
          sk("m5.paar-exponent", "Wozu gehört die Hochzahl?", m5PairExp),
          sk("m5.paar-klammer", "Klammer und Potenz", m5PairBracket),
        ],
      },
    ],
    boss: [
      sk("m5.boss-term", "Potenzen in langen Termen", function () {
        return calcN(tPower(true));
      }),
      sk("m5.boss-paar", "Hochzahl 3 mit und ohne Klammer", function () {
        /* Boss: always to the power of 3, with times or plus */
        const r = mk(function () {
          const a = ri(2, 6),
            b = ri(2, 5),
            plus = chance(0.5);
          return a !== b && (plus ? a + b <= 10 : a * b <= 10)
            ? [O(plus ? "+" : "·", a, P(b, 3)), P(O(plus ? "+" : "·", a, b), 3)]
            : null;
        });
        return [
          calcN(r[0], "Berechne. Achte auf die Hochzahl.", "Die Hochzahl gehört nur zu der Zahl direkt davor."),
          calcN(
            r[1],
            "Jetzt mit Klammern. Berechne.",
            "Mit Klammern gehört die Hochzahl zum Ergebnis der ganzen Klammer.",
          ),
        ];
      }),
      sk("m5.boss-wahr-falsch", "Richtige Gleichungen finden", m5TrueFalse),
    ],
  },
  {
    id: "m6",
    ico: "detective",
    name: "Fehlerdetektiv",
    sub: "Fehler finden und beschreiben",
    intro: "Hier haben sich Fehler versteckt. Finde sie, beschreibe sie mit einem Satz und rechne richtig!",
    groups: [
      {
        n: 3,
        skills: [
          sk("m6.potenz-fehler", "Fehler bei Potenzen", function () {
            return errTriple(
              errCalc(
                pick(["pow-times", "pow-times", "pow-plus", "pow-plus", "pow-def", "pow-bracket"]),
                kid(),
                pickMode(),
              ),
            );
          }),
          sk("m6.reihenfolge-fehler", "Fehler bei der Reihenfolge", function () {
            return errTriple(errCalc(pick(["point", "point", "left"]), kid(), pickMode()));
          }),
          sk("m6.klammer-fehler", "Fehler bei Klammern", function () {
            return errTriple(
              errCalc(pick(["bracket", "minusbracket", "minusbracket"]), kid(), pick(["plain", "pre", "pre", "post"])),
            );
          }),
        ],
      },
      {
        n: 3,
        skills: [
          sk("m6.sub-fehler", "Fehler beim schriftlichen Subtrahieren", function () {
            return subTriple(4);
          }),
          sk("m6.div-fehler", "Fehler beim schriftlichen Dividieren", function () {
            return divTriple(false);
          }),
        ],
      },
      {
        n: 3,
        skills: [
          sk("m6.richtig-oder-falsch", "Richtig gerechnet?", m6RightWrong),
          sk("m6.welche-regel", "Welche Regel wurde verletzt?", m6WhichRule),
          sk("m6.fehler-zeile", "Fehler in langer Rechnung", m6WrongLine),
        ],
      },
    ],
    boss: [
      sk("m6.boss-rechnung", "Versteckter Fehler in langer Rechnung", function () {
        return errTriple(errLate(kid(), pick(["pre", "post"])));
      }),
      sk("m6.boss-sub", "Fehler bei großen Zahlen", function () {
        return subTriple(5);
      }),
      sk("m6.boss-div", "Fehler beim Dividieren durch zweistellige Zahlen", function () {
        return divTriple(true);
      }),
    ],
  },
  {
    id: "m7",
    ico: "swap",
    name: "Vertauschen und Verbinden",
    sub: "Kommutativ- und Assoziativgesetz",
    intro: "Vertauschen und Klammern versetzen: Bei plus und mal klappt das. Und bei den anderen?",
    groups: [
      {
        n: 4,
        skills: [
          sk("m7.gesetz-erkennen", "Gesetz erkennen", m7RecogniseLaw),
          sk("m7.gesetz-finden", "Umformung zum Gesetz", m7FindLaw),
          sk("m7.formel", "Gesetz aufschreiben", function () {
            return m7Formula(false);
          }),
          sk("m7.formel-luecke", "Gesetz ergänzen", m7FormulaGap),
          sk("m7.wort", "Fachwörter der Gesetze", m7Words),
        ],
      },
      {
        n: 3,
        skills: [
          sk("m7.gilt-das", "Gilt das Gesetz?", m7Holds),
          sk("m7.gegenbeispiel", "Gegenbeispiel", function () {
            return m7Counterexample(false);
          }),
          sk("m7.neutral", "Neutrale Elemente", m7Neutral),
        ],
      },
      {
        n: 2,
        skills: [
          sk("m7.null-produkt", "Rechnen mit 0 und 1", m7ZeroProduct),
          sk("m7.assoziativ-rechnen", "Klammern versetzen", m7AssocCalc),
        ],
      },
    ],
    boss: [
      sk("m7.boss-formel", "Assoziativgesetz aufschreiben", function () {
        return m7Formula(true);
      }),
      sk("m7.boss-gegenbeispiel", "Vollständiges Gegenbeispiel", function () {
        return m7Counterexample(true);
      }),
      sk("m7.boss-kette", "Zwei Gesetze nacheinander", m7Chain),
    ],
  },
  {
    id: "m8",
    ico: "move",
    name: "Umstellungsregel",
    sub: "Das Rechenzeichen wandert mit",
    intro: "Beim Umstellen nimmt jede Zahl ihr Rechenzeichen mit. Pass auf das Minus auf!",
    groups: [
      {
        n: 3,
        skills: [
          sk("m8.regel", "Umstellungsregel in Worten", m8Rule),
          sk("m8.zeichen", "Rechenzeichen der Zahl", m8Sign),
          sk("m8.richtig-umgestellt", "Richtig umgestellt?", m8RightlyRearranged),
          sk("m8.minus-anfang", "Kein Minus an den Anfang", m8MinusFirst),
        ],
      },
      {
        n: 3,
        skills: [
          sk("m8.umstellen-3", "Drei Zahlen umstellen", function () {
            return rearrangeB(sumChain(pick([1, 2])));
          }),
          sk("m8.umstellen-4", "Vier Zahlen umstellen", function () {
            return rearrangeB(sumChain(pick([3, 4])));
          }),
          sk("m8.rechnen", "Umstellen und rechnen", function () {
            return m8Calculate();
          }),
        ],
      },
      {
        n: 3,
        skills: [
          sk("m8.tim-fehler", "Fehler beim Umstellen", function () {
            return m8Tim(false);
          }),
          sk("m8.kasse", "Geschichte umstellen", m8TillStory),
        ],
      },
    ],
    boss: [
      sk("m8.boss-tim", "Fehler beim Umstellen mit vier Zahlen", function () {
        return m8Tim(true);
      }),
      sk("m8.boss-vier", "Vier Zahlen umstellen und rechnen", function () {
        const k = sumChain(4);
        return [rearrangeB(k), N("Berechne jetzt geschickt.", k.q, k.v, k.why, k.steps)];
      }),
      sk("m8.boss-urteil", "Alle richtigen Umstellungen", m8Verdict),
    ],
  },
  {
    id: "m9",
    ico: "bracket",
    name: "Plus- und Minusklammer",
    sub: "Klammern auflösen",
    intro: "Plus vor der Klammer: Alles bleibt. Minus vor der Klammer: Die Rechenzeichen drehen sich um!",
    groups: [
      {
        n: 4,
        skills: [
          sk("m9.aufloesen-minus", "Minusklammer auflösen", function () {
            return m9Expand(["−+", "−−"]);
          }),
          sk("m9.aufloesen-plus", "Plusklammer auflösen", function () {
            return m9Expand(["+−", "++"]);
          }),
          sk("m9.aufloesen-bauen", "Klammer auflösen mit Kacheln", m9ExpandTiles),
          sk("m9.regelname", "Name der Regel", m9RuleName),
          sk("m9.regel-wort", "Klammerregeln in Worten", m9RuleWords),
        ],
      },
      {
        n: 2,
        skills: [
          sk("m9.vergleich", "Mit und ohne Klammer", m9Compare),
          sk("m9.geschichte", "Geldgeschichten", m9Story),
        ],
      },
      {
        n: 3,
        skills: [
          sk("m9.geschickt", "Klammer auflösen und geschickt rechnen", m9Clever),
          sk("m9.klammer-rueckwaerts", "Klammer setzen", m9BracketBack),
          sk("m9.zusammenfassen", "Geschickt zusammenfassen", m9Combine),
          sk("m9.fehler", "Richtig aufgelöst?", m9Error),
        ],
      },
    ],
    boss: [
      sk("m9.boss-zwei-klammern", "Zwei Klammern auflösen", m9Boss1),
      sk("m9.boss-geschickt", "Auflösen, umstellen, zusammenfassen", m9Boss2),
      sk("m9.boss-geschichte", "Geldgeschichte mit Gutschein", m9Boss3),
    ],
  },
  {
    id: "m10",
    ico: "flash",
    name: "Geschickt rechnen",
    sub: "Runde Zahlen suchen",
    intro: "Wer runde Zahlen findet, rechnet blitzschnell. Suche zuerst die Paare, die zusammenpassen!",
    groups: [
      {
        n: 3,
        skills: [
          sk("m10.paar-plus", "Runde Summe finden", m10PairPlus),
          sk("m10.paar-mal", "Helferpaar finden", m10PairTimes),
          sk("m10.helfer", "Helferpaare", m10Helpers),
          sk("m10.erster-schritt", "Erster Schritt", m10FirstStep),
          sk("m10.partner", "Partnerzahl", m10Partner),
        ],
      },
      {
        n: 3,
        skills: [
          sk("m10.summe-3", "Summe mit drei Zahlen", function () {
            return cleverN(sum3());
          }),
          sk("m10.summe-4", "Summe mit vier Zahlen", function () {
            return cleverN(sum4());
          }),
          sk("m10.produkt-3", "Produkt mit drei Faktoren", function () {
            return cleverN(product3());
          }),
          sk("m10.produkt-4", "Produkt mit vier Faktoren", function () {
            return cleverN(product4());
          }),
        ],
      },
      {
        n: 3,
        skills: [
          sk("m10.kette", "Plus und Minus gemischt", m10Chain),
          sk("m10.klammer-geschickt", "Geschickt mit Klammern", m10CleverBrackets),
          sk("m10.null-eins", "Rechnen mit 0 und 1", m7ZeroProduct),
          sk("m10.minus-kette", "Zweimal abziehen", function () {
            const z = combined();
            return N(
              "Rechne geschickt. Fasse zuerst zusammen.",
              z.q,
              z.v,
              "Minusklammerregel rückwärts: Zwei Zahlen nacheinander abziehen ist dasselbe, wie ihre Summe abzuziehen.",
              z.steps,
            );
          }),
        ],
      },
    ],
    boss: [
      sk("m10.boss-kette", "Fünf Zahlen mit Plus und Minus", function () {
        const k = sumChain(5);
        return N(CLEVER_HINT, k.q, k.v, k.why, k.steps);
      }),
      sk("m10.boss-produkt", "Fünf Faktoren", function () {
        return cleverN(product5());
      }),
      sk("m10.boss-fuenf", "Fünf Summanden", m10Five),
    ],
  },
  {
    id: "m11",
    ico: "column",
    name: "Schriftlich rechnen",
    sub: "Plus, minus, mal, geteilt",
    intro: "Jetzt wird schriftlich gerechnet. Schreibe die Ziffern sauber untereinander und denke an die Überträge!",
    groups: [
      {
        n: 3,
        skills: [
          sk("m11.plus", "Schriftlich addieren", m11Plus),
          sk("m11.minus", "Schriftlich subtrahieren", function () {
            return m11Minus(false);
          }),
          sk("m11.minus-null", "Subtrahieren mit Nullen", function () {
            return m11Minus(true);
          }),
        ],
      },
      {
        n: 2,
        skills: [
          sk("m11.mal-einstellig", "Mal einstellige Zahl", m11Times1),
          sk("m11.mal-zweistellig", "Mal zweistellige Zahl", function () {
            return mal2(false);
          }),
          sk("m11.geteilt-einstellig", "Geteilt durch einstellige Zahl", m11Div1),
          sk("m11.geteilt-zweistellig", "Geteilt durch zweistellige Zahl", m11Div2),
          sk("m11.geteilt-null", "Null im Ergebnis", function () {
            return m11DivZero(false);
          }),
        ],
      },
      {
        n: 3,
        skills: [
          sk("m11.ueberschlag-mal", "Überschlag beim Multiplizieren", function () {
            return m11Estimate("times");
          }),
          sk("m11.ueberschlag-geteilt", "Überschlag beim Dividieren", function () {
            return m11Estimate("divide");
          }),
          sk("m11.ueberschlag-plus-minus", "Überschlag bei Plus und Minus", function () {
            return m11Estimate("pm");
          }),
        ],
      },
    ],
    boss: [
      sk("m11.boss-minus", "Subtrahieren mit fünf Stellen", function () {
        return m11Minus(true, true);
      }),
      sk("m11.boss-mal", "Multiplizieren mit Null in der Mitte", function () {
        return mal2(true);
      }),
      sk("m11.boss-geteilt", "Dividieren mit Null im Ergebnis", function () {
        return m11DivZero(true);
      }),
    ],
  },
  {
    id: "m12",
    ico: "news",
    name: "Zeitungs-Detektiv",
    sub: "Rechnen mit Sachtexten",
    intro: "Lesen, Ordnen, Rechnen, Antworten: So knackst du jeden Zeitungsartikel. Nicht jede Zahl wird gebraucht!",
    groups: [
      {
        n: 4,
        skills: [
          sk("m12.zusammen", "Zusammenlegen", function () {
            return m12Steps("total2");
          }),
          sk("m12.rest", "Wegnehmen oder vergleichen", function () {
            return m12Steps("rest");
          }),
          sk("m12.verteilen", "In gleich große Gruppen teilen", function () {
            return m12Steps("share");
          }),
        ],
      },
      {
        n: 4,
        skills: [
          sk("m12.einnahmen", "Einnahmen aus zwei Preisen", function () {
            return m12Steps("income");
          }),
          sk("m12.behauptung", "Behauptung prüfen", function () {
            return m12Steps("claimQ");
          }),
          sk("m12.kosten", "Kosten abziehen", function () {
            return m12Steps("costs");
          }),
        ],
      },
      {
        n: 2,
        skills: [
          sk("m12.signalwort", "Was passiert mit den Zahlen?", m12Signal),
          sk("m12.falle", "Überflüssige Angaben", m12Trap),
        ],
      },
    ],
    boss: [
      sk("m12.boss-einnahmen", "Einnahmen ohne Hilfe", m12Boss1),
      sk("m12.boss-behauptung", "Verteilen und Behauptung prüfen", m12Boss2),
      sk("m12.boss-kosten", "Kosten und Fallen", m12Boss3),
    ],
  },
];

const level = (name, from) => ({ name: name, islands: stations.slice(from, from + 4) });

export const world = {
  id: "ma-w1",
  name: "Rechengesetze und Sachtexte",
  sub: "Terme, Potenzen, geschickt rechnen",
  theme: { mood: "evening", neon: ["turquoise", "gold"], landmark: "hotel", emblem: "shapes", layout: "arc" },
  levels: [
    level("Hafen: Terme verstehen", 0),
    level("Riff: Potenzen und Gesetze", 4),
    level("Skyline: Clever rechnen", 8),
  ],
  finale: {
    id: "mfin",
    ico: "crown",
    name: "Probearbeit",
    sub: "Sechs Teile, 60 Minuten",
    minutes: 60,
    build: exam,
    grade: grade,
  },
};

export const extras = {
  /* Exam sections with the island to practise */
  sections: [
    ["Rechnen mit der Zeitung", "m12"],
    ["Fehlersuche", "m6"],
    ["Reihenfolge beim Rechnen", "m4"],
    ["Terme, Rechenbäume und Fachbegriffe", "m1"],
    ["Geschickt rechnen", "m7"],
    ["Potenzen", "m5"],
  ].map(function (x, i) {
    return { name: i + 1 + " " + x[0], sid: x[1] };
  }),
};
