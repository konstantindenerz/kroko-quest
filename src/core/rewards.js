/** Rewards: chests, plays for the mini game, high score and gear. */
import { levelState, worldState } from "./progress.js";

export const LEVEL_GIFT = 5;
/** The daily mix and good rounds fill the stock up to this number; the gift of a level may lift it above. */
export const STOCK_MAX = 5;
export const ROUNDS_PER_PLAY = 3;
/** Share of tasks that must be right at the first try for a round to count. */
export const GOOD_SHARE = 0.7;
/** Stages of the ride. The next one opens when the one before is ridden to the finish; stages only bring points. */
export const SURF_STAGES = 3;
/** So many plays in a row, then a learning round comes first. */
export const ROW_MAX = 2;

/**
 * rounds: good rounds on the way to the next play. row: plays since the last learning round. learned: time of that
 * round. textDay: day on which a writing task counted last. stage: highest open stage of the ride.
 */
export const freshRewards = () => ({
  games: 0,
  chests: {},
  mixDay: 0,
  best: 0,
  plays: 0,
  coins: 0,
  rounds: 0,
  row: 0,
  learned: 0,
  textDay: 0,
  stage: 1,
});

const within = (x, max) => Math.max(0, Math.min(max, Math.floor(Number(x)) || 0));

export const tidyRewards = (rw) => ({
  ...rw,
  rounds: within(rw.rounds, ROUNDS_PER_PLAY - 1),
  row: within(rw.row, ROW_MAX),
  learned: within(rw.learned, Number.MAX_SAFE_INTEGER),
  textDay: within(rw.textDay, Number.MAX_SAFE_INTEGER),
  stage: Math.max(1, within(rw.stage, SURF_STAGES)),
});

/** Counters of two states of one profile: the one that learned last knows better. */
export function mergeCounters(a, b) {
  const textDay = Math.max(a.textDay, b.textDay);
  if (a.learned !== b.learned) {
    const { rounds, row, learned } = a.learned > b.learned ? a : b;
    return { rounds, row, learned, textDay };
  }
  return { rounds: Math.max(a.rounds, b.rounds), row: Math.max(a.row, b.row), learned: a.learned, textDay };
}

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

/**
 * A round has ended. Only a complete one counts: it lifts the pause, and with enough right answers it is a step towards
 * the next play. day: set for writing tasks, whose text stays; they count once a day.
 */
export function rewardRound(p, { ok, n, complete = true, day = 0, now = Date.now() }) {
  const { rw } = p;
  if (!complete || !(n > 0) || (day && rw.textDay === day))
    return { complete: false, good: false, won: 0, rounds: rw.rounds, full: false };
  if (day) rw.textDay = day;
  rw.row = 0;
  rw.learned = now;
  const good = ok / n >= GOOD_SHARE;
  const full = rw.games >= STOCK_MAX;
  let won = 0;
  if (good && ++rw.rounds >= ROUNDS_PER_PLAY) {
    // With a full stock the last step waits, so nothing is lost
    if (full) rw.rounds = ROUNDS_PER_PLAY - 1;
    else {
      rw.rounds = 0;
      rw.games++;
      won = 1;
    }
  }
  return { complete: true, good, won, rounds: rw.rounds, full };
}

export function playState({ rw }) {
  const resting = rw.games > 0 && rw.row >= ROW_MAX;
  return {
    games: rw.games,
    resting,
    can: rw.games > 0 && !resting,
    rounds: rw.rounds,
    missing: ROUNDS_PER_PLAY - rw.rounds,
  };
}

export function takeGame(p) {
  if (!playState(p).can) return false;
  p.rw.games--;
  p.rw.row++;
  p.rw.plays++;
  return true;
}

/** Returns a play that could not start. */
export function refundGame(p) {
  p.rw.games++;
  p.rw.row = Math.max(0, p.rw.row - 1);
  p.rw.plays = Math.max(0, p.rw.plays - 1);
}

export function finishGame(p, { score = 0, coins = 0, stage = 1, reason = "" }) {
  const before = p.rw.best;
  const points = Math.max(0, Math.round(score));
  p.rw.best = Math.max(before, points);
  p.rw.coins += Math.max(0, coins | 0);
  const opened = reason === "goal" && stage === p.rw.stage && stage < SURF_STAGES ? ++p.rw.stage : 0;
  return { score: points, coins, before, record: points > before, opened };
}

/* Gear */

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
