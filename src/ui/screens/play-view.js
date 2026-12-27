/** The task view: Kroko on his island and the board beside or below him. */
import { $, h } from "../dom.js";
import { icon } from "../icons.js";
import { app, go } from "../app.js";
import { backButton, board, bubble } from "../parts.js";
import { arrive, setBoard, show, world } from "../world.js";
import { counter, dispose, leave } from "../play.js";
import { bayOf } from "./map.js";
import { MIX_ID } from "../../core/catalog.js";
import { nextStation, subjectStars } from "../../core/progress.js";
import { fullscreenButton } from "../fullscreen.js";
import { T } from "../text.de.js";

export const isWide = () => matchMedia("(min-aspect-ratio: 11/10) and (min-width: 700px)").matches;

export const roundTone = () => (["boss", "exam"].includes(app.G?.mode) ? "boss" : "idle");

/** Opens the task view, or resets it when it is already open, so that Kroko stays in place between rounds. */
export function mountPlay() {
  if (app.view !== "play") return go("play");
  $("#sheet").hidden = true;
  world.tone(roundTone());
  setStreak();
}

/** One small light per task on the frame of the board. */
export function setProgress() {
  const { G } = app;
  const share = G.total ? Math.min(G.i, G.total) / G.total : 0;
  const row = $("#progress");
  row.setAttribute("aria-valuenow", Math.round(share * 100));
  if (row.childElementCount !== G.total) row.replaceChildren(...Array.from({ length: G.total }, () => h("i")));
  [...row.children].forEach((bulb, i) => {
    const missed = G.mode !== "exam" && G.queue[i] && G.wrong.some((w) => w.id === G.queue[i].id);
    bulb.className = i < G.i ? (missed ? "on miss" : "on") : i === G.i ? "now" : "";
  });
  $("#count").textContent = G.total ? counter() : "";
}

/** The streak grows brighter with every correct answer. */
export function setStreak() {
  const el = $("#streak");
  const n = app.G?.streak || 0;
  if (!el) return;
  el.classList.toggle("off", n < 2);
  el.style.setProperty("--heat-level", Math.min(1, n / 8));
  el.replaceChildren(h("span", { html: icon("flame") }), h("b", null, String(n)));
  el.setAttribute("aria-label", T.streak(n));
}

/** Kroko never gets smaller than this, in pixels. */
const LEAST = 64;

/** Long tasks take room from Kroko first; only then does the card scroll. */
export function fit() {
  const root = $(".view-play");
  const body = $(".view-play .board-body");
  if (!root || !body) return;
  root.classList.remove("tight", "tighter");
  root.style.removeProperty("--fig");
  if (isWide()) return root.classList.toggle("tight", body.scrollHeight > body.clientHeight + 2);
  // Measured against the free place, because the board itself may still be growing or shrinking.
  const desk = $(".view-play .desk");
  const pad = getComputedStyle(desk);
  const place = () => desk.clientHeight - parseFloat(pad.paddingTop) - parseFloat(pad.paddingBottom) - ($("#board").offsetHeight - body.offsetHeight);
  const content = () => [...body.children].reduce((sum, x) => sum + x.offsetHeight, 0);
  const over = () => Math.ceil(content() - place());
  let room = $("#figure").offsetHeight;
  for (let i = 0; i < 3 && over() > 1 && room > LEAST; i++) {
    room = Math.max(LEAST, room - over());
    root.style.setProperty("--fig", `${room}px`);
    root.classList.toggle("tight", room < 170);
    root.classList.toggle("tighter", room < 96);
  }
}

/** Keeps the task above the on-screen keyboard. */
function followKeyboard(root) {
  const vv = window.visualViewport;
  if (!vv) return () => {};
  const adapt = () => {
    root.style.setProperty("--vvh", `${Math.round(vv.height)}px`);
    root.style.setProperty("--vvt", `${Math.round(vv.offsetTop)}px`);
    const open = vv.height < window.innerHeight * 0.78 || vv.height < 430 || (vv.width < 600 && vv.height < 560);
    const typing = document.activeElement?.matches("#word, #typed, #text");
    root.classList.toggle("keyboard", open && !!typing);
    fit();
    if (open && typing) document.activeElement.scrollIntoView({ block: "nearest" });
    $("#bubble")?.refresh();
  };
  vv.addEventListener("resize", adapt);
  vv.addEventListener("scroll", adapt);
  root.addEventListener("focusin", adapt);
  adapt();
  return () => {
    vv.removeEventListener("resize", adapt);
    vv.removeEventListener("scroll", adapt);
  };
}

export function play(root) {
  const { G } = app;
  const figure = h("div", { class: "figure", id: "figure" });
  const progress = h("div", { class: "bulbs", id: "progress", role: "progressbar", "aria-label": T.progress, "aria-valuemin": 0, "aria-valuemax": 100 });
  const sign = board({
    bar: [progress, h("span", { class: "count", id: "count" })],
    card: [h("article", { class: "card", id: "card" }), h("section", { class: "sheet", id: "sheet", hidden: true, "aria-live": "polite" })],
  });
  root.append(
    h("header", { class: "hud" }, backButton(T.map, leave),
      h("div", { class: "hud-items" }, h("span", { class: "streak off", id: "streak", role: "img" }),
        h("span", { class: "chip gold", id: "total", role: "img", "aria-label": T.starsTotal(subjectStars(app.cat, app.p, app.subj)) }, h("span", { html: icon("star") }), String(subjectStars(app.cat, app.p, app.subj))),
        fullscreenButton())),
    figure, bubble(T.play.start, { beside: () => !isWide(), top: 56 }),
    h("main", { class: "desk" }, sign));
  setStreak();
  const release = followKeyboard(root);

  const { world: place, st } = G;
  const level = st.finale ? place.levels.length - 1 : st.level ?? app.level;
  const island = st.id === MIX_ID ? nextStation(app.p, place, level).id : st.id;
  arrive(sign, show("play", { island, figure, face: isWide() ? "right" : "down", bay: level, map: bayOf(place, level, island) }), roundTone());
  return () => {
    setBoard(null);
    release();
    dispose();
  };
}
