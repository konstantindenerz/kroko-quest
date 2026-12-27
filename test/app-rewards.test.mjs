import test from "node:test";
import assert from "node:assert/strict";
import {
  GEAR,
  finishGame,
  freshRewards,
  openChest,
  refundGame,
  rewardMix,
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
