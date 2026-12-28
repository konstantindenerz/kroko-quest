import test from "node:test";
import assert from "node:assert/strict";
import {
  GEAR,
  GOOD_SHARE,
  LEVEL_GIFT,
  ROUNDS_PER_PLAY,
  ROW_MAX,
  STOCK_MAX,
  SURF_STAGES,
  finishGame,
  freshRewards,
  openChest,
  playState,
  refundGame,
  rewardMix,
  rewardRound,
  takeGame,
  unlockedGear,
  waitingChests,
} from "../src/core/rewards.js";
import { DAY0, catalog } from "./app-fixture.mjs";

const player = () => ({ st: {}, it: {}, rw: freshRewards() });
const clear = (p, level, perfect = false) =>
  level.islands.forEach((s) => {
    p.st[s.id] = { stars: perfect ? 3 : 1, perfect };
  });

test("a cleared level opens its chest exactly once and gives five plays", () => {
  const { e1 } = catalog().worlds;
  const [l0, l1] = e1.levels;
  const p = player();
  assert.equal(openChest(p, l0), 0, "the level is not cleared yet");
  clear(p, l0);
  assert.deepEqual(waitingChests(p, e1), [l0]);
  assert.equal(openChest(p, l0), 5);
  assert.equal(openChest(p, l0), 0);
  assert.equal(p.rw.games, 5);
  assert.deepEqual(waitingChests(p, e1), []);
  clear(p, l1);
  openChest(p, l1);
  assert.equal(p.rw.games, 10, "a gift is never cut");
});

test("the daily mix gives one play a day up to a stock of five", () => {
  const p = player();
  assert.equal(rewardMix(p, DAY0), 1);
  assert.equal(rewardMix(p, DAY0), 0);
  for (let i = 1; i < 10; i++) rewardMix(p, DAY0 + i);
  assert.equal(p.rw.games, 5);
});

test("the mini game needs a play and keeps the high score", () => {
  const p = player();
  assert.equal(takeGame(p), false);
  p.rw.games = 2;
  assert.ok(takeGame(p));
  assert.equal(finishGame(p, { score: 120, coins: 7 }).record, true);
  assert.ok(takeGame(p));
  assert.equal(finishGame(p, { score: 90, coins: 3 }).record, false);
  assert.deepEqual([p.rw.best, p.rw.coins, p.rw.games, p.rw.plays], [120, 10, 0, 2]);
  assert.equal(takeGame(p), false);
  refundGame(p);
  assert.deepEqual([p.rw.games, p.rw.plays], [1, 1]);
});

test("gear unlocks with chests, a cleared world and an all-gold world", () => {
  const cat = catalog();
  const p = player();
  assert.deepEqual(unlockedGear(cat, p), []);
  const world = cat.worlds.m1;
  clear(p, world.levels[0], true);
  openChest(p, world.levels[0]);
  assert.ok(unlockedGear(cat, p).includes("headphones"));
  assert.ok(!unlockedGear(cat, p).includes("jacket2"));
  p.st["m1-fin"] = { stars: 1, perfect: false };
  assert.ok(unlockedGear(cat, p).includes("jacket2"));
  assert.ok(unlockedGear(cat, p).includes("crown"));
  assert.equal(GEAR.length, 6);
  assert.ok(!GEAR.some((g) => g.id === "shades"), "the shades always belong to Kroko");
});

const round = (p, ok = 10, n = 10, more = {}) => rewardRound(p, { ok, n, ...more });

test("three good rounds bring one play, repeated islands included", () => {
  assert.deepEqual([LEVEL_GIFT, STOCK_MAX, ROUNDS_PER_PLAY, GOOD_SHARE, ROW_MAX], [5, 5, 3, 0.7, 2]);
  const p = player();
  assert.deepEqual([round(p).rounds, round(p, 7).rounds, p.rw.games], [1, 2, 0], "70 % is enough");
  const weak = round(p, 6);
  assert.deepEqual([weak.good, weak.rounds, p.rw.games], [false, 2, 0], "a weak round changes nothing");
  assert.equal(round(p).won, 1);
  assert.deepEqual([p.rw.games, p.rw.rounds], [1, 0]);
  for (let i = 0; i < 3; i++) round(p);
  assert.equal(p.rw.games, 2);
});

test("broken-off and empty rounds do not count", () => {
  const p = player();
  p.rw.row = ROW_MAX;
  for (const x of [round(p, 10, 10, { complete: false }), round(p, 0, 0)]) assert.equal(x.complete, false);
  assert.deepEqual([p.rw.rounds, p.rw.row, p.rw.learned], [0, ROW_MAX, 0]);
});

test("a writing task counts once a day, because its text stays", () => {
  const p = player();
  assert.equal(round(p, 10, 10, { day: DAY0 }).rounds, 1);
  assert.equal(round(p, 10, 10, { day: DAY0 }).complete, false);
  assert.equal(round(p, 10, 10, { day: DAY0 + 1 }).rounds, 2);
});

test("with a full stock the last step waits and nothing is lost", () => {
  const p = player();
  p.rw.games = STOCK_MAX;
  for (let i = 0; i < 8; i++) assert.equal(round(p).won, 0);
  assert.deepEqual([p.rw.games, p.rw.rounds], [STOCK_MAX, ROUNDS_PER_PLAY - 1]);
  takeGame(p);
  assert.equal(round(p).won, 1);
  assert.equal(p.rw.games, STOCK_MAX);
});

test("two plays in a row, then a learning round comes first; the other plays stay", () => {
  const p = player();
  p.rw.games = 5;
  assert.ok(takeGame(p) && takeGame(p));
  assert.deepEqual([takeGame(p), playState(p).resting, playState(p).can, p.rw.games], [false, true, false, 3]);
  round(p, 1);
  assert.deepEqual([playState(p).resting, p.rw.games], [false, 3], "any complete round lifts the pause");
  assert.ok(takeGame(p) && takeGame(p));
  assert.equal(takeGame(p), false);
  refundGame(p);
  assert.ok(playState(p).can, "a play that could not start does not count");
  p.rw.games = 0;
  assert.equal(playState(p).resting, false, "without plays there is nothing to wait for");
});

test("neither a chest nor the bonus of the mix lifts the pause", () => {
  const { e1 } = catalog().worlds;
  const p = player();
  p.rw.row = ROW_MAX;
  clear(p, e1.levels[0]);
  openChest(p, e1.levels[0]);
  rewardMix(p, DAY0);
  assert.equal(takeGame(p), false);
});

test("the finish opens the next stage, and stages bring no plays", () => {
  const p = player();
  const ride = (stage, reason) => finishGame(p, { score: 10, coins: 1, stage, reason }).opened;
  assert.deepEqual([ride(1, "crash"), ride(1, "stop"), p.rw.stage], [0, 0, 1]);
  assert.deepEqual([ride(1, "goal"), ride(1, "goal"), p.rw.stage], [2, 0, 2]);
  assert.deepEqual([ride(2, "goal"), ride(3, "goal"), p.rw.stage], [3, 0, SURF_STAGES]);
  assert.equal(p.rw.games, 0);
});
