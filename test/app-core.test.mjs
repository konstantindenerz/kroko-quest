import test from "node:test";
import assert from "node:assert/strict";
import { checkTyped, givesAway, plainQuotes, tilesOf } from "../src/core/english.js";
import { STAGE, checkWord, diffLetters, helpMask, nextStage } from "../src/core/vocab.js";
import { checkMath, columnCalc } from "../src/core/maths.js";
import {
  awardStars,
  bossRound,
  currentWorld,
  dueIds,
  finaleRound,
  isGoldRound,
  levelState,
  markRecord,
  mixRound,
  nextStation,
  packRun,
  retryOf,
  starsFor,
  stationRound,
  unpackRun,
  wordState,
  worldState,
} from "../src/core/progress.js";
import { reportModel } from "../src/core/report.js";
import { buildCatalog } from "../src/core/catalog.js";
import { extras, subjects } from "../src/content/index.js";
import { DAY0, catalog } from "./app-fixture.mjs";

const word = (...ans) => ({ t: "v", ans });
const real = () => buildCatalog(subjects, extras);
const MARKS = { ok: "", case: "^", bad: "!", extra: "+", gap: "_" };
const states = (typed, target) =>
  diffLetters(typed, target)
    .map((c) => c.ch + MARKS[c.s])
    .join("");

test("vocabulary: exact, trimmed and alternative answers count", () => {
  assert.ok(checkWord(word("write"), " write ").ok);
  assert.ok(checkWord(word("learn", "to learn"), "to  learn").ok);
  assert.ok(checkWord(word("write"), "write.").ok);
  assert.ok(!checkWord(word("write"), "").ok);
  assert.ok(!checkWord(word("write"), "wirte").ok);
});

test("vocabulary: capital letters", () => {
  assert.ok(checkWord(word("write"), "Write").ok, "an automatic capital at the start is fine");
  const lower = checkWord(word("Wednesday"), "wednesday");
  assert.deepEqual([lower.ok, lower.near], [false, "case"]);
  assert.equal(checkWord(word("write"), "WRITE").near, "case");
});

test("vocabulary: typographic apostrophes and hyphens", () => {
  for (const mark of ["'", "’", "‘", "´", "`"]) assert.ok(checkWord(word("isn't"), `isn${mark}t`).ok, mark);
  assert.ok(!checkWord(word("isn't"), "isnt").ok);
  assert.ok(checkWord(word("twenty-one"), "twenty one").ok);
  assert.equal(plainQuotes("„a“"), '"a"');
});

test("vocabulary: the comparison marks each letter and never reveals a missing one", () => {
  assert.equal(states("write", "write"), "write");
  assert.equal(states("rite", "write"), "_rite");
  assert.equal(states("writte", "write").replace(/[^+]/g, ""), "+");
  assert.equal(states("wride", "write"), "wrid!e");
  assert.equal(states("wednesday", "Wednesday"), "w^ednesday");
  for (const cell of diffLetters("x", "crocodile")) if (cell.s === "gap") assert.equal(cell.ch, "");
});

test("vocabulary: the target is the closest accepted answer", () => {
  assert.equal(checkWord(word("noon", "midday"), "middy").target, "midday");
});

test("vocabulary: help shows the first letter and the length", () => {
  assert.equal(helpMask("write").join(""), "w____");
  assert.equal(helpMask("ice cream").join(""), "i__ _____");
  assert.equal(nextStage(STAGE.FREE), STAGE.RETRY);
  assert.equal(nextStage(STAGE.COPY), STAGE.COPY);
});

test("typed grammar answers accept short and long forms", () => {
  assert.ok(checkTyped({ q: "It ___ late.", ans: ["isn't"] }, "is not").ok);
  assert.ok(!checkTyped({ q: "It ___ late.", ans: ["is"] }, "are").ok);
});

test("building tasks offer all needed tiles", () => {
  assert.deepEqual(tilesOf({ t: "b", ans: "I|can|sail", x: "can't" }), ["I", "can", "sail", "can't"]);
});

test("maths: number and column tasks", () => {
  assert.ok(checkMath({ t: "n", ans: 520 }, "520"));
  assert.ok(!checkMath({ t: "n", ans: 520 }, "52"));
  assert.ok(columnCalc("+", 386, 47));
});

test("rounds: station, finale and mix", () => {
  const cat = catalog();
  const p = { it: {}, st: {}, seen: {} };
  assert.equal(stationRound(cat.stations.e1s0, p, DAY0).length, 3);
  assert.equal(finaleRound(cat, cat.worlds.e1).length, 2);
  p.it["e1s0-1"] = { c: 0, w: 1, d: DAY0 - 2, lw: DAY0 - 2 };
  const mix = mixRound(cat, p, cat.worlds.e1, DAY0);
  assert.ok(
    mix.some((it) => it.id === "e1s0-1"),
    "an old mistake returns in the mix",
  );
  assert.equal(new Set(mix.map((it) => it.id)).size, mix.length);
});

test("rounds: every island of the real content can be played and resumed", () => {
  const cat = real();
  const p = { it: {}, st: {}, seen: {} };
  for (const st of Object.values(cat.stations)) {
    if (st.finale || st.write) continue;
    for (const round of [stationRound(st, p, DAY0), bossRound(st)]) {
      if (!round.length) continue;
      for (const it of round) assert.ok(it.t && it.hint !== undefined, st.id);
      const G = {
        st,
        world: cat.worlds[st.world],
        mode: "isl",
        queue: round,
        total: round.length,
        miss: 0,
        wrong: [],
        byTopic: {},
        gain: [],
      };
      const run = unpackRun(JSON.parse(JSON.stringify(packRun(G, 1))), (id) => cat.items[id]);
      assert.equal(run.queue.length, round.length, st.id);
      assert.equal(run.i, 1);
      assert.ok(retryOf(cat, round[0]).retry);
    }
  }
});

test("rounds: vocabulary is typed, never laid from letter tiles", () => {
  const vocab = real().stations.s9.groups.flatMap((g) => g.items);
  assert.ok(vocab.filter((it) => it.t === "v").length > 20);
  // Questions about the meaning ("What do you say?") stay multiple choice.
  assert.ok(vocab.every((it) => it.t === "v" || it.t === "c"));
});

test("mistakes from the finale return in the daily mix", () => {
  const cat = real();
  const world = cat.worlds["en-w1"];
  for (let i = 0; i < 20; i++) {
    for (const it of finaleRound(cat, world)) assert.ok(cat.items[it.id], `${it.part}: ${it.q}`);
  }
  for (const wrong of [extras["en-w1"].language[0], extras["en-w1"].reading[0].items[0]]) {
    const p = { it: {}, st: {}, seen: {} };
    markRecord(p.it, wrong.id, false, DAY0);
    assert.deepEqual(dueIds(cat, p, "en", DAY0 + 1), [wrong.id]);
    assert.deepEqual(dueIds(cat, p, "ma", DAY0 + 1), []);
    assert.ok(mixRound(cat, p, world, DAY0 + 1).some((it) => it.id === wrong.id));
    assert.ok(reportModel(cat, { ...p, exams: {}, log: [], days: {} }, "en", DAY0 + 1).weak.length);
  }
});

test("without a voice no task shows its own solution as a transcript", () => {
  const cat = real();
  const silent = { listening: false };
  const p = { it: {}, st: { s11: { stars: 1 } }, seen: {} };
  const s11 = cat.stations.s11;
  const full = s11.groups.reduce((n, g) => n + g.n, 0);
  const hidden = s11.groups.flatMap((g) => g.items).filter(givesAway);
  assert.ok(hidden.length > 10);
  markRecord(p.it, hidden[0].id, false, DAY0 - 3);
  for (let i = 0; i < 20; i++) {
    const round = stationRound(s11, p, DAY0, silent);
    assert.equal(round.length, full, "the round keeps its length");
    assert.equal(new Set(round.map((it) => it.id)).size, full);
    assert.ok(!round.some(givesAway));
    assert.ok(!mixRound(cat, p, cat.worlds["en-w1"], DAY0, silent).some(givesAway));
    const exam = finaleRound(cat, cat.worlds["en-w1"], silent);
    assert.ok(!exam.some((it) => it.scene?.k === "hear"));
    assert.ok(!exam.some((it) => it.part === "A Listening"));
  }
  assert.ok(finaleRound(cat, cat.worlds["en-w1"]).some((it) => it.part === "A Listening"));
});

test("a mistake is settled after three different days", () => {
  const its = {};
  markRecord(its, "a", false, DAY0);
  markRecord(its, "a", true, DAY0 + 1);
  markRecord(its, "a", true, DAY0 + 1);
  assert.ok(its.a.c < 3);
  markRecord(its, "a", true, DAY0 + 2);
  markRecord(its, "a", true, DAY0 + 3);
  assert.equal(its.a.c, 3);
});

test("stars, level and world state; nothing is locked", () => {
  const cat = catalog();
  const p = { st: {}, it: {}, world: {} };
  const { e1 } = cat.worlds;
  assert.deepEqual([0, 1, 2, 3].map(starsFor), [3, 2, 2, 1]);
  assert.ok(nextStation(p, e1, 1), "a later level can be played right away");
  for (const id of ["e1s0", "e1s1", "e1s2", "e1s3"]) awardStars(p, id, 2, false);
  assert.ok(levelState(p, e1.levels[0]).done);
  assert.equal(worldState(p, e1).current, 1);
  awardStars(p, "e1s0", 1, false);
  assert.equal(p.st.e1s0.stars, 2, "a worse round takes nothing away");
  for (let i = 4; i < 8; i++) awardStars(p, `e1s${i}`, 1, false);
  assert.ok(!worldState(p, e1).done, "the finale is part of the world");
  awardStars(p, "e1-fin", 1, false);
  assert.ok(worldState(p, e1).done);
  assert.equal(currentWorld(cat, p, "en").id, "e2");
});

test("the content checker is not part of the app", async () => {
  const { readFileSync } = await import("node:fs");
  for (const file of ["content/index.js", "main.js", "ui/app.js"]) {
    assert.ok(!/check\.js/.test(readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8")), file);
  }
});

test("vocabulary islands: unknown words first, gold only when every word is known", () => {
  const cat = real();
  const st = cat.stations.en2s1;
  const p = { it: {}, seen: {}, st: {} };
  const { all } = wordState(p, st);
  assert.equal(wordState(p, st).known, 0);
  assert.equal(isGoldRound(p, st, 0), false, "a round without mistakes is not enough");
  let rounds = 0;
  while (wordState(p, st).known < all && rounds < 20) {
    for (const it of stationRound(st, p, DAY0)) markRecord(p.it, it.id, true, DAY0);
    rounds++;
  }
  assert.equal(wordState(p, st).known, all);
  // Five rounds introduce the 22 words five at a time, the full rounds after them bring the rest.
  assert.ok(rounds <= 7, `every word comes up within seven rounds, not ${rounds}`);
  assert.equal(isGoldRound(p, st, 1), false);
  assert.equal(isGoldRound(p, st, 0), true);
  // A mistake takes the word back
  markRecord(p.it, st.groups[0].items[0].id, false, DAY0 + 1);
  assert.equal(wordState(p, st).known, all - 1);
  assert.ok(
    stationRound(st, p, DAY0 + 2).some((it) => it.id === st.groups[0].items[0].id),
    "and it comes up next",
  );
  // Islands of the first world keep their rule
  assert.equal(isGoldRound(p, cat.stations.s9, 0), true);
});
