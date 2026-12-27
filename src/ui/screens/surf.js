/** Kroko-Surf: start screen with stock, high score and gear, the run itself and its result. */
import { $, announce, focusSoon, h, replay } from "../dom.js";
import { icon } from "../icons.js";
import { app, go, save } from "../app.js";
import { backButton, button, footer, header, withIcon } from "../parts.js";
import { sparks } from "../effects.js";
import { sound } from "../sound.js";
import { getStage, mountStage } from "../stage-view.js";
import { flatSurf } from "../surf-2d.js";
import { finishGame, GEAR, refundGame, takeGame, unlockedGear } from "../../core/rewards.js";
import { T } from "../text.de.js";

function gearPicker() {
  const open = unlockedGear(app.cat, app.p);
  const pick = (id) => () => {
    app.p.gear = app.p.gear === id ? null : id;
    save();
    sound.tap();
    list.replaceWith(gearPicker());
  };
  const list = h("ul", { class: "gear", id: "gear" }, GEAR.map(({ id }) => {
    const free = open.includes(id);
    return h("li", null, h("button", { type: "button", class: "gear-item", data: { gear: id }, disabled: !free, "aria-pressed": free ? String(app.p.gear === id) : null, onclick: pick(id) },
      h("b", null, T.gear[id].name), h("small", null, !free ? T.gear[id].how : app.p.gear === id ? T.gearOn : T.gearOff)));
  }));
  return list;
}

export function surf(root, { result = null } = {}) {
  const { rw } = app.p;
  const canPlay = rw.games > 0;
  const start = button("primary big", withIcon("play", result ? T.surfAgain : T.surfStart), () => go("run"), { id: "start" });
  start.disabled = !canPlay;
  root.append(
    header(),
    h("main", { class: "page surf-start" },
      backButton(),
      h("h2", { class: "title", "data-focus": true }, T.surf),
      result ? h("section", { class: "surf-result", role: "status", id: "result" },
        h("b", { class: `score${result.record ? " record" : ""}`, id: "score" }, String(result.score)),
        h("p", null, result.record ? T.newRecord : T.recordIs(rw.best)),
        h("p", { class: "soft" }, T.coins(result.coins))) : h("p", { class: "lead" }, T.surfLead),
      h("dl", { class: "facts" },
        h("div", null, h("dt", null, T.stock), h("dd", { id: "stock" }, String(rw.games))),
        h("div", null, h("dt", null, T.record), h("dd", { id: "best" }, String(rw.best)))),
      start,
      canPlay ? h("p", { class: "soft" }, T.surfControls) : h("p", { class: "soft", id: "empty" }, T.surfEmpty),
      h("section", { class: "block" }, h("h3", null, T.gearTitle), gearPicker())),
    footer());
  if (result?.record) setTimeout(() => sparks($("#score"), 30, ["var(--gold)"]), 250);
}

/** The run fills the screen. Without the 3D stage the same course is drawn in 2D. */
export function run(root) {
  if (!takeGame(app.p)) return go("surf");
  save();
  let game = null;
  let over = false;
  let paused = false;
  const score = h("b", { class: "run-score", id: "run-score" }, "0");
  const pauseCard = h("div", { class: "pause-card", hidden: true }, h("h2", null, T.paused),
    h("div", { class: "row centre" }, button("primary", T.goOn, () => pause(false), { id: "go-on" }), button("quiet", T.stopRun, () => game?.stop(), { id: "stop" })));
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
    setTimeout(() => { if (app.view === "run") go("surf", { result }); }, 450);
  };
  const options = { seconds: 60, onEnd: end, onScore: (n) => {
    if (score.textContent === String(n)) return;
    if (n - Number(score.textContent) >= 10) replay(score, "bump");
    score.textContent = n;
  } };

  function pause(on) {
    if (over || !game || paused === on) return;
    paused = on;
    if (on) game.pause();
    else game.resume();
    pauseCard.hidden = !on;
    focusSoon(on ? $("#go-on") : $("#jump"));
  }

  const move = (d) => () => { if (!paused) game?.move(d); };
  const jump = () => { if (!paused) game?.jump(); };
  const control = (id, name, label, act) => h("button", { type: "button", class: "control", id, "aria-label": label, html: icon(name), onpointerdown: (e) => { e.preventDefault(); act(); }, onclick: (e) => { if (e.detail === 0) act(); } });
  root.append(slot,
    h("div", { class: "run-top" },
      h("span", { class: "run-points", role: "img", "aria-label": T.score }, score),
      h("button", { type: "button", class: "chip icon-only", id: "pause", "aria-label": T.pause, html: icon("pause"), onclick: () => pause(!paused) })),
    h("div", { class: "controls" },
      control("left", "left", T.moveLeft, move(-1)), control("jump", "up", T.jump, jump), control("right", "right", T.moveRight, move(1))),
    pauseCard);

  const keys = (e) => {
    const act = { ArrowLeft: move(-1), a: move(-1), ArrowRight: move(1), d: move(1), ArrowUp: jump, w: jump, " ": jump, p: () => pause(!paused), Escape: () => pause(!paused) }[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    if (!act || (paused && e.key === " ")) return;
    e.preventDefault();
    if (!e.repeat) act();
  };
  addEventListener("keydown", keys);

  let from = null;
  slot.addEventListener("pointerdown", (e) => { from = { x: e.clientX, y: e.clientY }; });
  slot.addEventListener("pointermove", (e) => {
    if (!from) return;
    const dx = e.clientX - from.x;
    const dy = e.clientY - from.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 28) return;
    from = null;
    if (Math.abs(dx) > Math.abs(dy)) move(Math.sign(dx))();
    else if (dy < 0) jump();
  });
  const lift = () => { from = null; };
  slot.addEventListener("pointerup", lift);
  slot.addEventListener("pointercancel", lift);
  const hidden = () => { if (document.hidden) pause(true); };
  document.addEventListener("visibilitychange", hidden);

  let release = () => {};
  try {
    if (getStage()) {
      release = mountStage(slot, (s) => { s.setGear(app.p.gear); game = s.surf(options); });
    } else game = flatSurf(slot, options);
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
    release();
  };
}
