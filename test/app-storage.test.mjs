import test from "node:test";
import assert from "node:assert/strict";
import {
  KEY,
  addProfile,
  exportText,
  freshDB,
  importInto,
  loadDB,
  mergeProfile,
  parseImport,
  removeProfile,
  renameProfile,
  saveDB,
} from "../src/core/storage.js";
import { ROW_MAX, takeGame } from "../src/core/rewards.js";
import { buildCatalog } from "../src/core/catalog.js";
import { extras, subjects } from "../src/content/index.js";
import { catalog } from "./app-fixture.mjs";

const store = (text) => ({
  data: text == null ? {} : { [KEY]: text },
  getItem(k) {
    return this.data[k] ?? null;
  },
  setItem(k, v) {
    this.data[k] = v;
  },
});
const first = () => {
  const { worlds } = catalog();
  return { en: worlds.e1, ma: worlds.m1 };
};

test("a first start has no profile", () => {
  const { db, blocked } = loadDB(store());
  assert.deepEqual(db.profiles, {});
  assert.equal(blocked, "");
});

test("an unreadable or foreign state is never overwritten", () => {
  for (const raw of ["{broken", '{"v":99,"profiles":{}}', "null", '"text"', "[]", ""]) {
    const s = store(raw);
    const loaded = loadDB(s);
    assert.equal(loaded.blocked, "broken", raw);
    addProfile(loaded.db, "Neu");
    assert.equal(saveDB(s, loaded.db, loaded.blocked), false);
    assert.equal(s.getItem(KEY), raw);
    assert.equal(loaded.raw, raw);
  }
});

test("blocked or full storage is reported and does not throw", () => {
  assert.equal(
    loadDB({
      getItem() {
        throw new Error("denied");
      },
    }).blocked,
    "off",
  );
  assert.equal(
    saveDB(
      {
        setItem() {
          throw new Error("quota");
        },
      },
      freshDB(),
      "",
    ),
    false,
  );
});

test("profiles: create, rename, delete", () => {
  const db = freshDB();
  assert.equal(addProfile(db, "   "), null);
  const a = addProfile(db, "  Robin   Blau ");
  const b = addProfile(db, "x".repeat(50));
  assert.equal(db.profiles[a].name, "Robin Blau");
  assert.equal(db.profiles[b].name.length, 20);
  assert.equal(db.cur, b);
  assert.ok(renameProfile(db, a, "Kim"));
  assert.equal(renameProfile(db, a, " "), false);
  removeProfile(db, b);
  assert.equal(db.cur, a);
  removeProfile(db, a);
  assert.equal(db.cur, null);
});

test("saving and loading keeps the state", () => {
  const s = store();
  const { db } = loadDB(s);
  const id = addProfile(db, "Kim");
  db.profiles[id].st.e1s0 = { stars: 3, perfect: true };
  assert.ok(saveDB(s, db, ""));
  assert.deepEqual(loadDB(s).db.profiles[id].st, { e1s0: { stars: 3, perfect: true } });
});

test("import merges instead of overwriting, and importing twice changes nothing", () => {
  const db = freshDB();
  const id = addProfile(db, "Kim");
  Object.assign(db.profiles[id].st, { e1s0: { stars: 3, perfect: true }, e1s1: { stars: 1, perfect: false } });
  db.profiles[id].rw.best = 100;
  const other = freshDB();
  const twin = addProfile(other, "kim");
  Object.assign(other.profiles[twin].st, { e1s0: { stars: 1, perfect: false }, e1s2: { stars: 2, perfect: false } });
  Object.assign(other.profiles[twin].rw, { best: 50, games: 4 });
  addProfile(other, "Alex");
  const text = exportText(other);
  const result = importInto(db, parseImport(text, first()));
  assert.deepEqual([result.merged, result.added], [["Kim"], ["Alex"]]);
  const p = db.profiles[id];
  assert.deepEqual([p.st.e1s0.stars, p.st.e1s0.perfect, p.st.e1s1.stars, p.st.e1s2.stars], [3, true, 1, 2]);
  assert.deepEqual([p.rw.best, p.rw.games], [100, 4]);
  const before = JSON.stringify(db.profiles);
  importInto(db, parseImport(text, first()));
  assert.equal(JSON.stringify(db.profiles), before);
});

test("import reads states of the previous app", () => {
  const old = {
    v: 3,
    profiles: {
      a: {
        name: "Kim",
        hat: 2,
        examDate: "2030-02-01",
        draft: "Hi!",
        st: { s1: { stars: 3, perfect: true }, fin: { stars: 2 } },
        it: { "s1.a": { c: 1, w: 1, d: 5 } },
        exams: [{ day: 9, pts: 20, total: 30, grade: 3, parts: { A: [5, 8] } }],
        ma: { day: { n: 7 }, exams: [] },
      },
      b: { name: "Leer", st: {}, it: {} },
    },
  };
  for (const text of [JSON.stringify(old), JSON.stringify({ json: JSON.stringify(old) })]) {
    const list = Object.values(parseImport(text, first()).profiles);
    assert.equal(list.length, 1, "profiles without progress are dropped");
    const [p] = list;
    assert.equal(p.gear, "headphones");
    assert.equal(p.st["e1-fin"].stars, 2);
    assert.equal(p.exams.e1[0].parts[0].ok, 5);
    assert.ok(!("examDate" in p), "dates of tests are no longer used, old files still load");
    assert.equal(p.drafts.s12, "Hi!");
  }
});

test("import moves islands that no longer exist and keeps the better stars", () => {
  const cat = buildCatalog(subjects, extras);
  const { legacy } = extras["en-w1"];
  const from = (st, more = {}) => {
    const text = JSON.stringify({ v: 3, profiles: { a: { name: "Kim", st, ...more } } });
    return Object.values(parseImport(text, { en: cat.worlds["en-w1"], ma: cat.worlds["ma-w1"] }, legacy).profiles)[0];
  };
  const three = { stars: 3, perfect: true };
  const one = { stars: 1, perfect: false };
  assert.deepEqual(from({ s9: one, s13: three }).st, { s9: three });
  assert.deepEqual(from({ s13: one, s9: three }).st, { s9: three });
  assert.deepEqual(from({ s14: { stars: 2 } }).st.s10.stars, 2);
  const p = from(
    { s9: one },
    {
      it: { "s13.x": { c: 0, w: 1, lw: 9 }, "s9.x": { c: 1, w: 1, d: 5 } },
      seen: { s13: ["a"], s9: ["b"] },
      log: [{ t: 1, id: "s13" }],
      exams: [{ day: 1, pts: 1, total: 2, grade: 4, parts: { B: [1, 2] } }],
    },
  );
  assert.deepEqual(p.it, { "s9.x": { c: 0, w: 1, lw: 9 } });
  assert.deepEqual(p.seen.s9.sort(), ["a", "b"]);
  assert.equal(p.log[0].id, "s9");
  assert.equal(p.exams["en-w1"][0].parts[0].sid, "s9");
});

test("import explains what is wrong with a file", () => {
  const code = (text) => {
    try {
      parseImport(text, first());
      return "";
    } catch (e) {
      return e.message;
    }
  };
  assert.equal(code("hello"), "unreadable");
  assert.equal(code("{}"), "foreign");
  assert.equal(code('{"v":7,"profiles":{}}'), "version");
  assert.equal(code('{"v":1,"profiles":{}}'), "empty");
});

test("shades from an old state become the default look and nothing is lost", () => {
  const db = {
    app: "kroko-quest",
    v: 1,
    ts: 1,
    cur: "a",
    profiles: { a: { name: "Kim", gear: "shades", rw: { games: 3, best: 90 } }, b: { name: "Lou", gear: "cap" } },
  };
  const { profiles } = loadDB(store(JSON.stringify(db))).db;
  assert.equal(profiles.a.gear, null);
  assert.deepEqual([profiles.a.rw.games, profiles.a.rw.best], [3, 90]);
  assert.equal(profiles.b.gear, "cap");
});

test("play counters: old states stay valid, a reload keeps the pause, merging trusts the later round", () => {
  const state = (rw) =>
    JSON.stringify({ app: "kroko-quest", v: 1, ts: 1, cur: "a", profiles: { a: { name: "Kim", rw } } });
  const load = (rw) => {
    const box = store(state(rw));
    return { box, db: loadDB(box).db };
  };
  const old = load({ games: 4, best: 90, chests: { x: 1 } }).db.profiles.a.rw;
  assert.deepEqual([old.games, old.best, old.rounds, old.row, old.learned], [4, 90, 0, 0, 0]);
  const odd = load({ games: 1, rounds: "x", row: 99 }).db.profiles.a.rw;
  assert.deepEqual([odd.rounds, odd.row], [0, ROW_MAX]);

  assert.deepEqual([old.stage, odd.stage, load({ stage: 9 }).db.profiles.a.rw.stage], [1, 1, 3]);

  const { box, db } = load({ games: 5 });
  assert.ok(takeGame(db.profiles.a) && takeGame(db.profiles.a));
  saveDB(box, db, "");
  const again = loadDB(box).db;
  assert.deepEqual([takeGame(again.profiles.a), again.profiles.a.rw.games], [false, 3]);

  const at = (rw) => ({ name: "Kim", rw: { games: 3, ...rw } });
  const pick = ({ rw }) => [rw.rounds, rw.row, rw.learned];
  const early = at({ rounds: 2, row: 0, learned: 100 }),
    late = at({ rounds: 0, row: 2, learned: 200 });
  assert.equal(mergeProfile(at({ stage: 3, learned: 1 }), at({ stage: 2, learned: 9 })).rw.stage, 3);
  assert.deepEqual(pick(mergeProfile(early, late)), [0, 2, 200], "an older copy does not lift the pause");
  assert.deepEqual(pick(mergeProfile(late, early)), [0, 2, 200]);
  assert.deepEqual(
    pick(mergeProfile(at({ rounds: 1, row: 2, learned: 5 }), at({ rounds: 1, row: 0, learned: 5 }))),
    [1, 2, 5],
  );
});
