/** Kroko-Surf: start screen with stock, high score and gear, the run itself and its result. */
import { $, announce, focusSoon, h, replay } from "../dom.js";
import { icon } from "../icons.js";
import { app, go, save, today } from "../app.js";
import { board, button, hud, mapButton, withIcon } from "../parts.js";
import { sparks } from "../effects.js";
import { sound } from "../sound.js";
import { rideStage, setBoard, world } from "../world.js";
import { beside } from "./gear.js";
import { flatSurf } from "../surf-2d.js";
import { finishGame, LEVEL_GIFT, refundGame, takeGame, waitingChests } from "../../core/rewards.js";
import { dueIds, nextStation } from "../../core/progress.js";
import { openRun, resume, startMix, startStation } from "../play.js";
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
  if (!level) return null;
  const st = nextStation(p, world, world.levels.indexOf(level));
  return {
    icon: "island",
    name: st.name,
    gives: T.levelGives(level.no, LEVEL_GIFT),
    act: () => (run?.sid === st.id ? resume() : startStation(st)),
  };
}

export function surf(root, { result = null } = {}) {
  const { rw } = app.p;
  const canPlay = rw.games > 0;
  const next = canPlay ? null : goal();
  const main = canPlay
    ? button("primary big", withIcon("play", result ? T.surfAgain : T.surfStart), () => go("run"), { id: "start" })
    : next
      ? button(
          "primary big two",
          [h("b", { class: "with-ico" }, withIcon(next.icon, T.getPlay(next.name))), h("small", null, next.gives)],
          next.act,
          { id: "get-play" },
        )
      : button("primary big", withIcon("island", T.toMap), () => go("map"), { id: "to-map" });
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
            h("p", { class: "hint" }, T.coins(result.coins)),
          )
        : h("p", { class: "hint lead-in" }, T.surfLead),
      h("div", { class: "stock" }, stock, h("p", { class: "hint strong" }, canPlay ? T.plays(rw.games) : T.noPlay)),
      !result && rw.best ? h("p", { class: "hint", id: "best" }, T.recordIs(rw.best)) : null,
      main,
      canPlay
        ? h("p", { class: "soft" }, T.surfControls)
        : next
          ? null
          : h("p", { class: "soft", id: "empty" }, T.mixTomorrow),
      h(
        "div",
        { class: "row centre" },
        button("quiet small", withIcon("gear", T.changeGear), () => go("gear"), { id: "to-gear" }),
        canPlay || next ? mapButton() : null,
      ),
    ),
  });
  root.append(hud());
  const release = beside(root, sign, result?.record ? "gold" : "idle");
  if (result?.record) setTimeout(() => sparks($("#score"), 30, ["var(--gold)"]), 250);
  return release;
}

/** The run fills the screen. Without the 3D stage the same course is drawn in 2D. */
export function run(root) {
  if (!takeGame(app.p)) return go("surf");
  save();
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

  const end = (outcome) => {
    if (over) return;
    over = true;
    const result = finishGame(app.p, outcome);
    save();
    announce(T.scoreSpoken(result.score));
    if (result.record) sound.gold();
    else sound.win();
    // Give the last frame a moment before the result appears.
    setTimeout(() => {
      if (app.view === "run") go("surf", { result });
    }, 450);
  };
  app.exit = () => game?.stop();
  const options = {
    seconds: 60,
    onEnd: end,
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
      h("span", { class: "run-points", role: "img", "aria-label": T.score }, score),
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
    pauseCard,
  );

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
      Escape: () => (paused ? game?.stop() : pause(true)),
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
  try {
    game = (world.ready && rideStage(options)) || flatSurf(slot, options);
  } catch (err) {
    console.error("The run could not start:", err);
    refundGame(app.p);
    save();
    over = true;
    setTimeout(() => go("surf"));
  }
  focusSoon($("#jump"));
  return () => {
    // Leaving through the browser's back button still counts the score reached so far.
    if (!over) game?.stop();
    over = true;
    removeEventListener("keydown", keys);
    document.removeEventListener("visibilitychange", hidden);
    game?.dispose?.();
  };
}
