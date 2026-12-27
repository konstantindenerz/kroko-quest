/** Frame of the task view: top bar, slot for Kroko, card and feedback sheet. */
import { $, h } from "../dom.js";
import { icon } from "../icons.js";
import { app, go } from "../app.js";
import { backButton } from "../parts.js";
import { mountStage } from "../stage-view.js";
import { counter, dispose, leave } from "../play.js";
import { KROKO_STILL, picture } from "./map.js";
import { T } from "../text.de.js";

/** Opens the task view, or resets it when it is already open, so that Kroko stays in place between rounds. */
export function mountPlay() {
  if (app.view !== "play") return go("play");
  $("#sheet").hidden = true;
  setStreak();
  scrollTo(0, 0);
}

export function setProgress() {
  const { G } = app;
  const share = G.total ? Math.min(G.i, G.total) / G.total : 0;
  $("#bar").style.transform = `scaleX(${share})`;
  $("#progress").setAttribute("aria-valuenow", Math.round(share * 100));
  $("#count").textContent = G.total ? counter() : "";
}

/** The streak grows brighter and larger with every correct answer. */
export function setStreak() {
  const el = $("#streak");
  const n = app.G?.streak || 0;
  if (!el) return;
  el.classList.toggle("off", n < 2);
  el.style.setProperty("--heat-level", Math.min(1, n / 8));
  el.replaceChildren(h("span", { html: icon("flame") }), String(n));
  el.setAttribute("aria-label", T.streak(n));
}

/** Keeps the task above the on-screen keyboard. */
function followKeyboard(root) {
  const vv = window.visualViewport;
  if (!vv) return () => {};
  const fit = () => {
    root.style.setProperty("--vvh", `${Math.round(vv.height)}px`);
    root.style.setProperty("--vvt", `${Math.round(vv.offsetTop)}px`);
    const open = vv.height < window.innerHeight * 0.78 || vv.height < 430;
    const typing = document.activeElement?.matches("#word, #typed, #text");
    root.classList.toggle("keyboard", open && !!typing);
    if (open && typing) document.activeElement.scrollIntoView({ block: "nearest" });
  };
  vv.addEventListener("resize", fit);
  vv.addEventListener("scroll", fit);
  root.addEventListener("focusin", fit);
  fit();
  return () => {
    vv.removeEventListener("resize", fit);
    vv.removeEventListener("scroll", fit);
  };
}

export function play(root) {
  const slot = h("div", { class: "slot" }, picture(KROKO_STILL, "slot-still"));
  root.append(
    h("header", { class: "play-bar" },
      backButton(T.map, leave),
      h("div", { class: "progress", id: "progress", role: "progressbar", "aria-label": T.progress, "aria-valuemin": 0, "aria-valuemax": 100 }, h("i", { id: "bar" })),
      h("span", { class: "streak off", id: "streak", role: "img" }),
      h("span", { class: "chip", id: "count" })),
    h("div", { class: "dock" }, slot, h("p", { class: "bubble", id: "bubble", "aria-live": "polite" }, T.play.start)),
    h("main", { class: "desk" }, h("article", { class: "card", id: "card" })),
    h("div", { class: "sheet", id: "sheet", role: "status", hidden: true }));
  const unfollow = followKeyboard(root);
  let resize = null;
  const release = mountStage(slot, (stage) => {
    const rect = () => ({ x: 0, y: 0, width: slot.clientWidth, height: slot.clientHeight });
    stage.setGear(app.p.gear);
    stage.showPlay({ rect: rect() });
    resize = new ResizeObserver(() => { if (slot.clientHeight) stage.setRect?.(rect()); });
    resize.observe(slot);
  });
  return () => {
    unfollow();
    resize?.disconnect();
    release();
    dispose();
  };
}
