/** Kroko-Surf: start screen with stock, high score and gear, the run itself and its result. */
import { $, announce, focusSoon, h, replay } from "../dom.js";
import { icon } from "../icons.js";
import { app, go, save, today } from "../app.js";
import { board, button, hud, mapButton, withIcon } from "../parts.js";
import { sparks } from "../effects.js";
import { sound } from "../sound.js";
import { loadRide, rideStage, setBoard } from "../world.js";
import { beside } from "./gear.js";
import { flatSurf } from "../surf-2d.js";
import {
  finishGame,
  LEVEL_GIFT,
  playState,
  refundGame,
  ROUNDS_PER_PLAY,
  SURF_STAGES,
  takeGame,
  waitingChests,
} from "../../core/rewards.js";
import { dueIds, nextStation } from "../../core/progress.js";
import { openRun, resume, startMix, startStation } from "../play.js";
import { nextStop, pips } from "../surf-progress.js";
import { rescueBubble } from "../rescue-bubble.js";
import { T } from "../text.de.js";

/** The quickest way to a new play: what it is called, what it brings, how to get there. */
function goal() {
  const { p, world, cat } = app;
  const chest = waitingChests(p, world)[0];
  if (chest)
    return {
      icon: "chest",
      name: T.openChest,
      gives: T.givesPlays(LEVEL_GIFT),
      act: () => go("chest", { level: chest }),
    };
  const run = openRun();
  const mixGives = p.rw.mixDay !== today();
  if (mixGives && p.days[app.subj] !== today() && dueIds(cat, p, app.subj, today()).length)
    return { icon: "bolt", name: T.mix, gives: T.givesPlays(1), act: startMix };
  const level = world.levels.find((l) => !p.rw.chests[l.key]);
  // Every good round is a step, also on islands that are already done
  if (!level) {
    const stop = nextStop();
    return { icon: "island", name: stop.name, gives: T.roundGives(playState(p).missing), act: stop.act };
  }
  const st = nextStation(p, world, world.levels.indexOf(level));
  return {
    icon: "island",
    name: st.name,
    gives: T.levelGives(level.no, LEVEL_GIFT),
    act: () => (run?.sid === st.id ? resume() : startStation(st)),
  };
}

/** The stage for the next ride. Without a choice it is the highest open one. */
let chosen = 0;
const stageOf = ({ rw }) => (chosen && chosen <= rw.stage ? chosen : rw.stage);

function stagePicker(p) {
  const group = h("div", { class: "stages", role: "radiogroup", "aria-label": T.stage });
  const paint = () =>
    group.replaceChildren(
      ...T.stages.map((name, i) => {
        const no = i + 1;
        const open = no <= p.rw.stage;
        return h(
          "button",
          {
            type: "button",
            role: "radio",
            id: `stage-${no}`,
            "aria-checked": String(stageOf(p) === no),
            disabled: !open,
            "aria-label": open ? T.stageLabel(no, name) : T.stageLocked(no, name),
            onclick: () => {
              chosen = no;
              paint();
              $(`#stage-${no}`).focus();
            },
          },
          h("small", null, String(no)),
          name,
        );
      }),
    );
  paint();
  return h(
    "div",
    { class: "stage-pick" },
    group,
    p.rw.stage < SURF_STAGES ? h("p", { class: "soft" }, T.stageHint(T.stages[p.rw.stage - 1])) : null,
  );
}

export function surf(root, { result = null } = {}) {
  const { rw } = app.p;
  const { can: canPlay, resting, rounds } = playState(app.p);
  // After a ride and during the pause learning comes first; the next ride is the small button beside it
  const onward = result || resting ? nextStop() : null;
  const next = canPlay || onward ? null : goal();
  const again =
    result && canPlay ? button("quiet small", withIcon("play", T.surfAgain), () => go("run"), { id: "start" }) : null;
  const main = onward
    ? button("primary big", withIcon("island", T.onwardTo(onward.name)), onward.act, { id: "onward" })
    : canPlay
      ? button("primary big", withIcon("play", T.surfStart), () => go("run"), { id: "start" })
      : button(
          "primary big two",
          [h("b", { class: "with-ico" }, withIcon(next.icon, T.getPlay(next.name))), h("small", null, next.gives)],
          next.act,
          { id: "get-play" },
        );
  const stock = h(
    "p",
    { class: "plays", id: "stock", role: "img", "aria-label": T.plays(rw.games) },
    Array.from({ length: Math.max(5, Math.min(rw.games, 10)) }, (_, i) =>
      h("i", { class: i < rw.games ? "on" : "", html: icon("board") }),
    ),
    rw.games > 10 ? h("b", null, `+${rw.games - 10}`) : null,
  );
  const sign = board({
    title: T.surf,
    card: h(
      "article",
      { class: "card" },
      result
        ? h(
            "section",
            { class: "surf-result", role: "status", id: "result" },
            h("b", { class: `score${result.record ? " record" : ""}`, id: "score" }, String(result.score)),
            h("p", { class: "hint strong" }, result.record ? T.newRecord : T.recordIs(rw.best)),
            result.opened
              ? h("p", { class: "hint strong", id: "opened" }, T.stageOpened(T.stages[result.opened - 1]))
              : h("p", { class: "hint" }, result.reason === "crash" ? T.crashed : T.coins(result.coins)),
          )
        : h("p", { class: "hint lead-in" }, T.surfLead),
      h(
        "div",
        { class: "stock" },
        stock,
        h("p", { class: "hint strong" }, resting ? T.surfRest(rw.games) : canPlay ? T.plays(rw.games) : T.noPlay),
        h(
          "p",
          { class: "hint earned", id: "progress" },
          pips(rounds),
          h("span", null, T.roundsOf(rounds, ROUNDS_PER_PLAY)),
        ),
      ),
      !result && rw.best ? h("p", { class: "hint", id: "best" }, T.recordIs(rw.best)) : null,
      canPlay && !(result && rw.stage === 1) ? stagePicker(app.p) : null,
      again ? h("div", { class: "row centre onward" }, main, again) : main,
      canPlay && !result
        ? h("p", { class: "soft" }, h("span", { class: "surf-controls" }, T.surfControls, " "), T.surfMarks)
        : null,
      h(
        "div",
        { class: "row centre" },
        button("quiet small", withIcon("gear", T.changeGear), () => go("gear"), { id: "to-gear" }),
        mapButton(),
      ),
    ),
  });
  root.append(hud());
  loadRide();
  const release = beside(root, sign, result?.record ? "gold" : "idle");
  if (result?.record) setTimeout(() => sparks($("#score"), 30, ["var(--gold)"]), 250);
  return release;
}

/** Seconds before the finish at which the rescue boat comes by. It speaks where no more obstacles follow. */
const BOAT_AT = 6;

/** The run fills the screen. Without the 3D stage the same course is drawn in 2D. */
export function run(root) {
  if (!takeGame(app.p)) return go("surf");
  save();
  const stage = stageOf(app.p);
  let game = null;
  let over = false;
  let paused = false;
  const score = h("b", { class: "run-score", id: "run-score" }, "0");
  const pauseCard = h(
    "div",
    { class: "pause-card", hidden: true },
    h("h2", null, T.paused),
    h(
      "div",
      { class: "row centre" },
      button("primary", T.goOn, () => pause(false), { id: "go-on" }),
      button("quiet", T.stopRun, () => game?.stop(), { id: "stop" }),
    ),
  );
  const slot = h("div", { class: "run-slot" });
  const lives = h(
    "span",
    { class: "lives", id: "lives", role: "img", "aria-label": T.lives(3) },
    [1, 2, 3].map(() => h("i", { class: "on" })),
  );
  const time = h("span", { class: "run-time", id: "run-time" });
  const call = h("p", { class: "run-call", id: "run-call", role: "status" }, T.runHint);
  setTimeout(() => call.classList.add("faded"), 3200);
  const cheer = h("p", { class: "run-cheer", id: "run-cheer", "aria-hidden": "true" });
  const shout = (text) => {
    cheer.textContent = text;
    replay(cheer, "pop");
  };

  const end = (outcome) => {
    if (over) return;
    over = true;
    const result = { ...finishGame(app.p, { ...outcome, stage }), reason: outcome.reason };
    if (result.opened) chosen = result.opened;
    save();
    announce(T.scoreSpoken(result.score));
    if (result.record) sound.gold();
    // Give the last frame a moment before the result appears.
    setTimeout(() => {
      if (app.view === "run") go("surf", { result });
    }, 450);
  };
  const leave = () => (game ? game.stop() : go("surf"));
  app.exit = leave;
  const options = {
    stage,
    onEnd: end,
    onTime: (s) => {
      time.textContent = T.secondsLeft(s);
      if (s === BOAT_AT) lifeguard.pass();
    },
    onEvent: (e) => {
      if (e.type === "ring") {
        sound.win();
        shout(e.n > 1 ? T.ringAgain(e.n) : T.ringDone);
      } else if (e.type === "rim") shout(T.ringRim);
      else if (e.type === "over" && e.kind === "shark") shout(e.n > 1 ? T.sharkJumps : T.sharkJump);
      else if (e.type === "coin") sound.coin();
      else if (e.type === "jump" || e.type === "ramp") sound.tap();
      else if (e.type === "hit") {
        sound.bad();
        [...lives.children].forEach((x, i) => x.classList.toggle("on", i < e.lives));
        lives.setAttribute("aria-label", T.lives(e.lives));
        replay(lives, "bump");
      } else if (e.type === "end" && e.reason !== "stop") {
        if (e.reason === "goal") sound.win();
        call.textContent = e.reason === "goal" ? T.runGoal : T.runCrash;
        if (e.reason === "goal") time.textContent = T.secondsLeft(0);
        call.classList.remove("faded");
        call.classList.add("big");
      }
    },
    onScore: (n) => {
      if (score.textContent === String(n)) return;
      if (n - Number(score.textContent) >= 10) replay(score, "bump");
      score.textContent = n;
    },
  };

  function pause(on) {
    if (over || !game || paused === on) return;
    paused = on;
    if (on) game.pause();
    else game.resume();
    pauseCard.hidden = !on;
    focusSoon(on ? $("#go-on") : $("#jump"));
  }

  const move = (d) => () => {
    if (!paused) game?.move(d);
  };
  const jump = () => {
    if (!paused) game?.jump();
  };
  const control = (id, name, label, act) =>
    h("button", {
      type: "button",
      class: "control",
      id,
      "aria-label": label,
      html: icon(name),
      onpointerdown: (e) => {
        e.preventDefault();
        act();
      },
      onclick: (e) => {
        if (e.detail === 0) act();
      },
    });
  root.append(
    slot,
    h(
      "div",
      { class: "run-top" },
      h(
        "span",
        { class: "run-points", role: "img", "aria-label": T.score },
        score,
        h("span", { class: "run-more" }, lives, time),
      ),
      h("button", {
        type: "button",
        class: "chip icon-only",
        id: "pause",
        "aria-label": T.pause,
        html: icon("pause"),
        onclick: () => pause(!paused),
      }),
    ),
    h(
      "div",
      { class: "controls" },
      control("left", "left", T.moveLeft, move(-1)),
      control("jump", "up", T.jump, jump),
      control("right", "right", T.moveRight, move(1)),
    ),
    call,
    cheer,
    pauseCard,
  );
  const lifeguard = rescueBubble(root);

  const keys = (e) => {
    const act = {
      ArrowLeft: move(-1),
      a: move(-1),
      ArrowRight: move(1),
      d: move(1),
      ArrowUp: jump,
      w: jump,
      " ": jump,
      p: () => pause(!paused),
      Escape: () => (paused || !game ? leave() : pause(true)),
    }[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    if (!act || (paused && e.key === " ")) return;
    e.preventDefault();
    if (!e.repeat) act();
  };
  addEventListener("keydown", keys);

  let from = null;
  slot.addEventListener("pointerdown", (e) => {
    from = { x: e.clientX, y: e.clientY };
  });
  slot.addEventListener("pointermove", (e) => {
    if (!from) return;
    const dx = e.clientX - from.x;
    const dy = e.clientY - from.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 28) return;
    from = null;
    if (Math.abs(dx) > Math.abs(dy)) move(Math.sign(dx))();
    else if (dy < 0) jump();
  });
  const lift = () => {
    from = null;
  };
  slot.addEventListener("pointerup", lift);
  slot.addEventListener("pointercancel", lift);
  const hidden = () => {
    if (document.hidden) pause(true);
  };
  document.addEventListener("visibilitychange", hidden);

  setBoard(null);
  const giveBack = () => {
    over = true;
    refundGame(app.p);
    save();
  };
  loadRide().then((ready) => {
    if (over) return;
    try {
      game = (ready && rideStage(options)) || flatSurf(slot, options);
      if (document.hidden) pause(true);
    } catch (err) {
      console.error("The run could not start:", err);
      giveBack();
      go("surf");
    }
  });
  focusSoon($("#jump"));
  return () => {
    // Leaving through the browser's back button still counts the score reached so far.
    if (!over && game) game.stop();
    else if (!over) giveBack();
    over = true;
    removeEventListener("keydown", keys);
    document.removeEventListener("visibilitychange", hidden);
    game?.dispose?.();
    lifeguard.stop();
  };
}
