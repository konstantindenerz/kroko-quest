/* Validates the content: structure, unique ids, solvable tasks. No DOM, runs in tests and in development.
   check(subjects) throws one error that lists every problem with its place, for example
   en-w1 › s3 › group 1 › task 2 „Is Zoe late?“: no answer in ans */

import { themeProblems } from "../core/themes.js";

const TYPES = {
  fixed: new Set(["c", "b", "t", "v", "k"]),
  generated: new Set(["c", "m", "n", "b", "f", "r", "w"]),
};
const isText = (x) => typeof x === "string" && x.trim() !== "";
const isIndex = (i, list) => Number.isInteger(i) && i >= 0 && i < list.length;
const list = (x) => (Array.isArray(x) ? x : x == null ? [] : [x]);
const unique = (a) => new Set(a).size === a.length;

/* Problems every task type can have with its answers. Returns a list of texts. */
function answerProblems(it) {
  const out = [],
    ans = list(it.ans);
  if (!ans.length) out.push("no answer in ans");
  else if (!ans.every(isText)) out.push("empty answer in ans");
  else if (!unique(ans)) out.push("duplicate answer in ans");
  return out;
}
function tileProblems(it, extra, fixed) {
  const out = answerProblems(it);
  if (out.length) return out;
  const solutions = list(it.ans).map((a) => a.split("|")),
    wrong = extra ? String(extra).split("|") : [];
  if (solutions.concat([wrong]).some((s) => s.some((t) => !t.trim()))) out.push("empty tile");
  if (!unique(wrong)) out.push("duplicate wrong tile");
  /* Fixed tasks are judged as soon as as many tiles are placed as the first solution has. Generated ones have a check button. */
  if (fixed && solutions.some((s) => s.length !== solutions[0].length))
    out.push("all solutions need the same number of tiles");
  for (const t of wrong) if (solutions.some((s) => s.includes(t))) out.push("tile „" + t + "“ is both right and wrong");
  return out;
}
const optionProblems = (opts, min) =>
  !Array.isArray(opts) || opts.length < min
    ? ["needs at least " + min + " options"]
    : !opts.every(isText)
      ? ["empty option"]
      : !unique(opts)
        ? ["duplicate option"]
        : [];

/* A hand-written task (English format). Returns a list of texts, empty means fine. */
export function itemProblems(it) {
  if (!it || typeof it !== "object") return ["is not a task object"];
  if (!TYPES.fixed.has(it.t)) return ["unknown task type „" + it.t + "“"];
  const out = [];
  if (!isText(it.hint)) out.push("hint is missing");
  if (!isText(it.q)) out.push("q is missing");
  if (isText(it.q) && it.q.split("___").length > 2) out.push("only one gap ___ per task");
  if (it.scene && it.scene.k === "hear" && !isText(it.scene.say)) out.push("scene hear needs say");
  if (it.t === "c") {
    out.push(...optionProblems(it.opts, 2));
    if (it.fix !== undefined && !list(it.opts).includes(it.fix))
      out.push("fix „" + it.fix + "“ is not one of the options");
  }
  if (it.t === "b") {
    if (it.letters) out.push("letter tiles are not used, vocabulary is typed: use type v");
    out.push(...tileProblems(it, it.x, true));
  }
  if (it.t === "t" || it.t === "v") out.push(...answerProblems(it));
  if (it.t === "v" && !isText(it.tip)) out.push("tip is missing");
  if (
    it.t === "k" &&
    !(
      Number.isInteger(it.h) &&
      it.h >= 1 &&
      it.h <= 12 &&
      Number.isInteger(it.m) &&
      it.m >= 0 &&
      it.m < 60 &&
      it.m % 5 === 0
    )
  )
    out.push("h must be 1 to 12 and m 0 to 55 in steps of five");
  return out;
}

/* A task made by a generator (maths format). */
export function generatedProblems(it) {
  if (!it || typeof it !== "object") return ["is not a task object"];
  if (!TYPES.generated.has(it.t)) return ["unknown task type „" + it.t + "“"];
  const out = [];
  if (!isText(it.hint)) out.push("hint is missing");
  if (it.t === "c") {
    out.push(...optionProblems(it.opts, 2));
    if (!out.length && !isIndex(it.right, it.opts)) out.push("right is not the index of an option");
  }
  if (it.t === "m") {
    out.push(...optionProblems(it.opts, 2));
    if (
      !out.length &&
      !(Array.isArray(it.right) && it.right.length && unique(it.right) && it.right.every((i) => isIndex(i, it.opts)))
    )
      out.push("right must list indexes of options");
  }
  if (it.t === "n" && !(Number.isInteger(it.ans) && it.ans >= 0)) out.push("ans must be a natural number");
  if (it.t === "b") out.push(...tileProblems(it, it.extra));
  if (
    it.t === "f" &&
    !(
      Array.isArray(it.toks) &&
      it.toks.length &&
      list(it.right).length &&
      list(it.right).every((i) => isIndex(i, it.toks))
    )
  )
    out.push("right must point to entries of toks");
  if (it.t === "r" && !it.tree) out.push("tree is missing");
  if (it.t === "w" && !(isText(it.op) && Number.isInteger(it.a) && Number.isInteger(it.b)))
    out.push("op, a and b are required");
  return out;
}

const label = (it) => (it && isText(it.q) ? " „" + it.q.slice(0, 50) + "“" : "");

/* extras: the second export of index.js, optional. samples: calls per generator. */
export function check(subjects, { extras = {}, samples = 1 } = {}) {
  const errors = [],
    ids = { subject: new Set(), world: new Set(), island: new Set(), skill: new Set(), task: new Set() };
  const add = (path, msg) => errors.push(path.join(" › ") + ": " + msg);
  const claimId = (kind, id, path) => {
    if (!isText(id)) return add(path, kind + " id is missing");
    if (ids[kind].has(id)) add(path, "duplicate " + kind + " id „" + id + "“");
    ids[kind].add(id);
  };
  const need = (obj, fields, path) =>
    fields.forEach((f) => {
      if (!isText(obj[f])) add(path, f + " is missing");
    });
  const fixedItem = (it, path) => {
    const p = [...path.slice(0, -1), path[path.length - 1] + label(it)];
    itemProblems(it).forEach((x) => add(p, x));
    if (it && it.id !== undefined) claimId("task", it.id, p);
  };
  const skillRun = (sk, path) => {
    if (!sk || typeof sk.gen !== "function") return add(path, "gen is missing");
    need(sk, ["key", "tag"], path);
    claimId("skill", sk.key, path);
    for (let i = 0; i < samples; i++) {
      let made;
      try {
        made = list(sk.gen());
      } catch (e) {
        return add(path, "gen() throws: " + e.message);
      }
      if (!made.length) return add(path, "gen() returns no task");
      const bad = made.flatMap((it) => generatedProblems(it).map((x) => x + label(it)));
      if (bad.length) return bad.forEach((x) => add(path, x));
    }
  };

  function island(st, path) {
    if (!st || typeof st !== "object") return add(path, "is not an island object");
    path = [...path.slice(0, -1), st.id || path[path.length - 1]];
    claimId("island", st.id, path);
    need(st, ["ico", "name", "sub"], path);
    if (!Array.isArray(st.groups)) return add(path, "groups is missing");
    if (!st.groups.length && !st.write) add(path, "has no tasks");
    if (st.write) writing(st.write, path);
    st.groups.forEach((g, gi) => {
      const p = [...path, "group " + (gi + 1)],
        pool = g.items || g.skills;
      if (!Array.isArray(pool) || !pool.length) return add(p, "items or skills is missing");
      if (!Number.isInteger(g.n) || g.n < 1) add(p, "n must be a positive number");
      else if (g.items && g.n > pool.length)
        /* skills may be drawn more than once */ add(
          p,
          "n is " + g.n + ", but there are only " + pool.length + " tasks",
        );
      if (g.items) g.items.forEach((it, i) => fixedItem(it, [...p, "task " + (i + 1)]));
      else g.skills.forEach((sk, i) => skillRun(sk, [...p, "skill " + ((sk && sk.key) || i + 1)]));
    });
    list(st.boss).forEach((sk, i) => skillRun(sk, [...path, "boss " + ((sk && sk.key) || i + 1)]));
    cards(st, path);
  }
  /* A word is shown on its card before it is asked: the card must fit the task, and every sentence needs its word. */
  function cards(st, path) {
    const items = st.groups.flatMap((g) => list(g.items)).filter((it) => it && typeof it === "object"),
      words = items.filter((it) => it.card),
      shown = words.map((it) => it.card.en);
    if (words.length && !st.learn) add(path, "cards need learn: true");
    if (!unique(shown)) add(path, "two cards show the same word");
    for (const it of words) {
      const p = [...path, "card" + label(it)];
      if (it.t !== "v") add(p, "a card belongs to a typed word (type v)");
      if (!isText(it.card.en)) add(p, "card.en is missing");
      else if (!list(it.ans).includes(it.card.en)) add(p, "card.en „" + it.card.en + "“ is not one of the answers");
      if (!Array.isArray(it.card.ex)) add(p, "card.ex must be a list");
      else if (!it.card.ex.every((s) => isText(s) && /^[^[\]]*\[[^[\]|]+\][^[\]]*$/.test(s)))
        add(p, "every sentence in card.ex marks the word once, like „[Join] our club!“");
    }
    for (const it of items.filter((x) => x.of !== undefined))
      if (!shown.includes(it.of)) add([...path, "task" + label(it)], "of „" + it.of + "“ names no card of this island");
  }
  function writing(w, path) {
    if (!isText(w.hint)) add(path, "write.hint is missing");
    if (typeof w.check !== "function") add(path, "write.check must be a function");
  }
  function finale(f, world, path) {
    if (!f) return add(path, "finale is missing");
    path = [...path, "finale"];
    claimId("island", f.id, path);
    need(f, ["name", "sub"], path);
    if (!(f.minutes > 0)) add(path, "minutes must be a positive number");
    if (f.write) writing(f.write, path);
    if (typeof f.grade !== "function") add(path, "grade must be a function");
    else
      for (let i = 0; i <= 100; i++) {
        const g = f.grade(i / 100);
        if (!Number.isInteger(g) || g < 1 || g > 6) {
          add(path, "grade(" + i / 100 + ") is not a grade from 1 to 6");
          break;
        }
      }
    if (typeof f.build !== "function") return add(path, "build must be a function");
    let parts;
    try {
      parts = f.build();
    } catch (e) {
      return add(path, "build() throws: " + e.message);
    }
    if (!Array.isArray(parts) || !parts.length) return add(path, "build() returns no sections");
    const generated = world.levels.some((l) => list(l.islands).some((s) => list(s && s.groups).some((g) => g.skills)));
    parts.forEach((s, i) => {
      const p = [...path, "section " + (s.name || i + 1)];
      if (!isText(s.name)) add(p, "name is missing");
      if (!list(s.items).length) add(p, "has no tasks");
      list(s.items).forEach((it, j) =>
        (generated ? generatedProblems : itemProblems)(it).forEach((x) =>
          add([...p, "task " + (j + 1) + label(it)], x),
        ),
      );
    });
  }

  if (!Array.isArray(subjects) || !subjects.length)
    throw new Error("content: subjects must be a list with at least one subject");
  for (const subject of subjects) {
    claimId("subject", subject.id, ["subject " + subject.id]);
    need(subject, ["name"], ["subject " + subject.id]);
    if (!list(subject.worlds).length) add(["subject " + subject.id], "has no worlds");
    for (const world of list(subject.worlds)) {
      const path = [world.id || subject.id + " world without id"];
      claimId("world", world.id, path);
      need(world, ["name", "sub"], path);
      themeProblems(world.theme).forEach((x) => add(path, x));
      if (!Array.isArray(world.levels) || world.levels.length !== 3) {
        add(path, "needs exactly 3 levels");
        if (!Array.isArray(world.levels)) continue;
      }
      world.levels.forEach((level, li) => {
        const p = [...path, "level " + (li + 1)];
        need(level, ["name"], p);
        if (list(level.islands).length !== 4) add(p, "needs exactly 4 islands");
        list(level.islands).forEach((st, si) => island(st, [...path, "island " + (li * 4 + si + 1)]));
      });
      finale(world.finale, world, path);
      const more = extras[world.id] || {};
      list(more.mix).forEach((it, i) => fixedItem(it, [...path, "extras.mix " + (i + 1)]));
      list(more.language).forEach((it, i) => fixedItem(it, [...path, "extras.language " + (i + 1)]));
      list(more.reading).forEach((r, ri) =>
        list(r.items).forEach((it, i) => fixedItem(it, [...path, "extras.reading " + (ri + 1), "task " + (i + 1)])),
      );
      for (const s of list(more.sections))
        if (s.sid && s.sid !== "mix" && !ids.island.has(s.sid))
          add([...path, "extras.sections"], "unknown island „" + s.sid + "“");
    }
  }
  if (errors.length)
    throw new Error(
      "content: " +
        errors.length +
        (errors.length === 1 ? " problem" : " problems") +
        "\n" +
        errors.map((e) => "  " + e).join("\n"),
    );
  return true;
}
