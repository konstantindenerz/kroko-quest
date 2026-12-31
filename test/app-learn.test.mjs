// Words are shown before they are asked: the rounds of a vocabulary island, the state of its words and the daily mix.
//   node --test test/app-learn.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {
  DAY_NEW,
  MIX_WORDS,
  PACK,
  ROLE,
  SENTENCES,
  SURE,
  WARM,
  cardWords,
  hasNewWords,
  learnState,
  learnedToday,
  newWords,
} from "../src/core/learn.js";
import { markRecord, mixRound, packRun, stationRound, unpackRun } from "../src/core/progress.js";
import { STAGE, checkWord, startMask } from "../src/core/vocab.js";
import { buildCatalog } from "../src/core/catalog.js";
import { extras, subjects } from "../src/content/index.js";
import { DAY0 } from "./app-fixture.mjs";

const cat = buildCatalog(subjects, extras);
const world = cat.worlds["en-w2"];
const learnIslands = world.stations.filter((st) => st.learn);
const fresh = () => ({ it: {}, st: {}, seen: {} });
const itemsOf = (st) => st.groups.flatMap((g) => g.items || []);
/** Plays a round: cards and first questions book nothing, every other task is right or wrong as `right` says. */
function play(round, p, day, right = () => true) {
  for (const it of round) if (!it.role) markRecord(p.it, it.id, right(it), day);
}

test("every vocabulary island of world 2 has a card for each word", () => {
  assert.equal(learnIslands.length, 6);
  assert.equal(learnIslands.flatMap(cardWords).length, 154);
  for (const st of learnIslands) {
    const words = cardWords(st);
    assert.equal(new Set(words.map((it) => it.card.en)).size, words.length, st.id);
    for (const it of words) {
      assert.ok(checkWord(it, it.card.en).ok, `${it.card.en} can be copied from its card`);
      for (const s of it.card.ex) assert.match(s, /\[[^\]|]+\]/, `${it.card.en}: the sentence marks the word`);
    }
    for (const it of itemsOf(st).filter((x) => x.of))
      assert.ok(
        words.some(
          (w) =>
            w.card.en === it.of && w.card.ex.some((s) => s.replace(/[[\]]/g, "") === it.q.replace("___", it.ans[0])),
        ),
        `${st.id}: „${it.q}“ stands on the card of ${it.of}`,
      );
  }
});

test("a round with new words: card, a first question after another word, a second one at the end", () => {
  for (const st of learnIslands) {
    const p = fresh();
    const round = stationRound(st, p, DAY0);
    const cards = round.filter((it) => it.role === ROLE.CARD);
    assert.equal(cards.length, PACK, st.id);
    assert.deepEqual(
      cards.map((it) => it.id),
      cardWords(st)
        .slice(0, PACK)
        .map((it) => it.id),
      "the order of the printed list",
    );
    for (const card of cards) {
      const at = round.indexOf(card);
      const first = round.findIndex((it) => it.id === card.id && it.role === ROLE.FIRST);
      const second = round.findIndex((it) => it.id === card.id && !it.role);
      assert.ok(first - at >= 2, `${st.id}: something lies between the card and the first question`);
      assert.ok(second - first >= 2, `${st.id}: and between the first and the second question`);
    }
    const gaps = round.filter((it) => it.of);
    assert.ok(gaps.length <= SENTENCES);
    for (const it of gaps)
      assert.ok(
        cards.some((c) => c.card.en === it.of),
        "only sentences of shown words",
      );
    assert.ok(!round.some((it) => it.scene?.k === "hear"), "no dictation before the words are known");
    assert.ok(
      round.some((it) => it.t !== "v"),
      "tiles or reading stay in the round",
    );
    assert.equal(round.filter((it) => !it.role && it.t === "v" && !it.card && !it.of).length, 0);
  }
});

test("nothing is asked before it was shown, whatever the player gets wrong", () => {
  for (const st of learnIslands) {
    const p = fresh();
    const shown = new Set();
    const failed = new Set();
    const wordOf = (it) => cardWords(st).find((w) => w.card.en === it.of);
    let rounds = 0;
    for (let day = DAY0; hasNewWords(p, st) && rounds < 60; day++, rounds++) {
      const round = stationRound(st, p, day);
      assert.ok(round.filter((it) => it.role === ROLE.CARD).length <= PACK);
      assert.ok(round.filter((it) => it.card && !it.role).length <= 2 * PACK + WARM);
      for (const it of round) {
        if (it.role === ROLE.CARD) shown.add(it.id);
        else if (it.card) assert.ok(shown.has(it.id), `${st.id}: ${it.card.en} was asked without its card`);
        else if (it.of) assert.ok(shown.has(wordOf(it).id), `${st.id}: sentence of ${it.of} without its card`);
        else assert.ok(it.t !== "v", `${st.id}: „${it.q}“ is asked while words are still new`);
      }
      // Every word is wrong once: it gets its card again in the next round.
      const wrong = new Set(
        round.filter((it) => !it.role && it.card && !failed.has(it.id) && failed.add(it.id)).map((it) => it.id),
      );
      play(round, p, day, (it) => !wrong.has(it.id));
      for (const id of wrong) assert.ok(newWords(p, st).some((it) => it.id === id));
    }
    assert.ok(!hasNewWords(p, st), `${st.id}: every word is learned in the end`);
    // From here on the round is the full one, dictation included.
    const full = stationRound(st, p, DAY0 + 100);
    assert.ok(!full.some((it) => it.role));
    assert.equal(
      full.length,
      st.groups.reduce((n, g) => n + g.n, 0),
    );
  }
});

test("a pack of five words per round; words of earlier days warm up the next round", () => {
  const st = cat.stations.en2s1;
  const p = fresh();
  const packs = Math.ceil(cardWords(st).length / PACK);
  assert.deepEqual(learnState(p, st), { all: 22, fresh: 22, sure: 0, learned: 0 });
  play(stationRound(st, p, DAY0), p, DAY0);
  assert.deepEqual(learnState(p, st), { all: 22, fresh: 17, sure: 0, learned: 5 });
  assert.equal(learnedToday(p, world, DAY0), 5);
  assert.equal(learnedToday(p, world, DAY0 + 1), 0);
  const sameDay = stationRound(st, p, DAY0);
  assert.ok(!sameDay.slice(0, WARM).some((it) => it.card && !it.role), "nothing to warm up on the same day");
  const nextDay = stationRound(st, p, DAY0 + 1);
  const warm = nextDay.slice(0, WARM);
  assert.ok(warm.every((it) => it.card && !it.role && p.it[it.id].c === 1));
  for (let i = 1; i < packs; i++) play(stationRound(st, p, DAY0 + i), p, DAY0 + i);
  assert.equal(learnState(p, st).fresh, 0, `${packs} rounds introduce every word`);
  assert.ok(DAY_NEW === 3 * PACK);
});

test("a word is sure after three days; one left over still gets its card", () => {
  const st = cat.stations.en2s1;
  const p = fresh();
  const words = cardWords(st);
  for (const it of words) for (let d = 0; d < SURE; d++) markRecord(p.it, it.id, true, DAY0 + d);
  assert.equal(learnState(p, st).sure, words.length);
  markRecord(p.it, words[7].id, false, DAY0 + 5);
  assert.deepEqual(learnState(p, st), { all: 22, fresh: 1, sure: 21, learned: 0 });
  const round = stationRound(st, p, DAY0 + 6);
  const ids = round.map((it) => (it.id === words[7].id ? it.role || "second" : "")).filter(Boolean);
  assert.deepEqual(ids, [ROLE.CARD, ROLE.FIRST, "second"]);
  assert.ok(round.findIndex((it) => it.role === ROLE.FIRST) >= 2);
});

test("a running round keeps cards and first questions when it is resumed", () => {
  const st = cat.stations.en2s2;
  const round = stationRound(st, fresh(), DAY0);
  const G = { st, world, mode: "isl", queue: round, total: round.length, miss: 0, wrong: [], byTopic: {}, gain: [] };
  const run = unpackRun(JSON.parse(JSON.stringify(packRun(G, 3))), (id) => cat.items[id]);
  assert.deepEqual(
    run.queue.map((it) => [it.id, it.role]),
    round.map((it) => [it.id, it.role]),
  );
  assert.ok(run.queue[0].card.en);
});

test("the daily mix repeats learned words until they are sure and asks for none without a card", () => {
  const st = cat.stations.en2s1;
  const p = fresh();
  play(stationRound(st, p, DAY0), p, DAY0);
  p.st[st.id] = { stars: 3 };
  const learned = cardWords(st).slice(0, PACK);
  const allowed = new Set(
    learned
      .map((it) => it.id)
      .concat(
        itemsOf(st)
          .filter((it) => it.of && learned.some((w) => w.card.en === it.of))
          .map((it) => it.id),
      ),
  );
  assert.ok(!mixRound(cat, p, world, DAY0).some((it) => it.card), "not on the day they were learned");
  for (let i = 0; i < 20; i++) {
    const mix = mixRound(cat, p, world, DAY0 + 1);
    for (const it of learned)
      assert.ok(
        mix.some((x) => x.id === it.id),
        `${it.card.en} returns`,
      );
    for (const it of mix.filter((x) => x.sid === st.id)) assert.ok(allowed.has(it.id), `„${it.q}“ was never shown`);
    assert.ok(!mix.some((it) => it.role));
  }
  for (const it of learned) for (const d of [1, 2]) markRecord(p.it, it.id, true, DAY0 + d);
  assert.ok(!mixRound(cat, p, world, DAY0 + 3).some((it) => it.card), "sure words rest");
  // Many learned words: the oldest come first, and not more than the mix can carry.
  const q = fresh();
  learnIslands.flatMap(cardWords).forEach((it, i) => markRecord(q.it, it.id, true, DAY0 + (i % 4)));
  const words = mixRound(cat, q, world, DAY0 + 9).filter((it) => it.card);
  assert.equal(words.length, MIX_WORDS);
  assert.ok(words.every((it) => q.it[it.id].d === DAY0));
});

test("the first question shows the first letter of every word, the card returns after the second mistake", () => {
  assert.equal(startMask("to join a club").join(""), "t_ j___ a c___");
  assert.equal(startMask("from 3 to 4 pm").join(""), "f___ 3 t_ 4 p_");
  assert.equal(startMask("It's about a seagull.").join(""), "I_'s a____ a s______");
  assert.ok(STAGE.RETRY < STAGE.COPY);
});
