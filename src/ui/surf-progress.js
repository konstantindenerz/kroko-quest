import { h } from "./dom.js";
import { app } from "./app.js";
import { openRun, resume, startStation } from "./play.js";
import { MIX_ID } from "../core/catalog.js";
import { nextStation, worldState } from "../core/progress.js";
import { ROUNDS_PER_PLAY, playState } from "../core/rewards.js";
import { T } from "./text.de.js";

/** The next island, or the round that is still open: { name, act }. */
export function nextStop() {
  const { p, world, cat } = app;
  const run = openRun();
  if (run) return { name: run.sid === MIX_ID ? T.mix : cat.stations[run.sid].name, act: resume };
  const state = worldState(p, world);
  const st = nextStation(p, world, state.levels[app.level]?.done ? state.current : app.level);
  return { name: st.name, act: () => startStation(st) };
}

/** One light per good round on the way to the next ride. */
export const pips = (rounds) =>
  h(
    "i",
    { class: "pips", "aria-hidden": "true" },
    Array.from({ length: ROUNDS_PER_PLAY }, (_, i) => h("i", { class: i < rounds ? "on" : "" })),
  );

export const surfState = (p) => {
  const s = playState(p);
  return [s.resting ? T.surfRest(s.games) : T.plays(s.games), T.roundsOf(s.rounds, ROUNDS_PER_PLAY)].join(". ");
};

/** Line below the result of a round. earned: what rewardRound() returned. */
export function earnedLine(earned) {
  if (!earned?.complete) return null;
  const text = earned.won
    ? T.roundPlay
    : !earned.good
      ? T.roundWeak
      : earned.full
        ? T.roundFull
        : T.roundsOf(earned.rounds, ROUNDS_PER_PLAY);
  return h(
    "p",
    { class: "hint earned", id: "earned" },
    pips(earned.won ? ROUNDS_PER_PLAY : earned.rounds),
    h("span", null, text),
  );
}
