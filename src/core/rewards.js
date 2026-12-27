/** Rewards: chests, plays for the mini game, high score and gear. */
import { levelState, worldState } from "./progress.js";

export const LEVEL_GIFT = 5;
export const STOCK_MAX = 5;

export const freshRewards = () => ({ games: 0, chests: {}, mixDay: 0, best: 0, plays: 0, coins: 0 });

/** Cleared levels whose chest is still closed. */
export const waitingChests = (p, world) =>
  world.levels.filter((level) => levelState(p, level).done && !p.rw.chests[level.key]);

/** Opens the chest of a level. The gift is granted once and may lift the stock above the limit. */
export function openChest(p, level, now = Date.now()) {
  if (p.rw.chests[level.key] || !levelState(p, level).done) return 0;
  p.rw.chests[level.key] = now;
  p.rw.games += LEVEL_GIFT;
  return LEVEL_GIFT;
}

/** One play per day for the daily mix, only up to the stock limit. */
export function rewardMix(p, today) {
  if (p.rw.mixDay === today) return 0;
  p.rw.mixDay = today;
  if (p.rw.games >= STOCK_MAX) return 0;
  p.rw.games++;
  return 1;
}

export function takeGame(p) {
  if (p.rw.games < 1) return false;
  p.rw.games--;
  p.rw.plays++;
  return true;
}

/** Returns a play that could not start. */
export function refundGame(p) {
  p.rw.games++;
  p.rw.plays = Math.max(0, p.rw.plays - 1);
}

export function finishGame(p, { score = 0, coins = 0 }) {
  const before = p.rw.best;
  const points = Math.max(0, Math.round(score));
  p.rw.best = Math.max(before, points);
  p.rw.coins += Math.max(0, coins | 0);
  return { score: points, coins, before, record: points > before };
}

/* ---------- Gear ---------- */

/**
 * In unlock order. The sunglasses are not listed: Kroko always wears them. "mirror" gives them golden lenses.
 * chests: opened chests; world: worlds cleared; gold: worlds with all islands golden.
 */
export const GEAR = [
  { id: "headphones", need: { chests: 1 } },
  { id: "cap", need: { chests: 2 } },
  { id: "chain", need: { chests: 3 } },
  { id: "mirror", need: { chests: 4 } },
  { id: "jacket2", need: { world: 1 } },
  { id: "crown", need: { gold: 1 } },
];

export function unlockedGear(cat, p) {
  const worlds = Object.values(cat.worlds).map((w) => worldState(p, w));
  const have = {
    chests: Object.keys(p.rw.chests).length,
    world: worlds.filter((w) => w.done).length,
    gold: worlds.filter((w) => w.gold).length,
  };
  return GEAR.filter((g) => Object.entries(g.need).every(([k, n]) => have[k] >= n)).map((g) => g.id);
}
