/**
 * Connects the 3D stage. The stage loads in the background; until it is ready, and wherever WebGL is missing,
 * the still images show the same places. One canvas moves into whichever slot is visible.
 */
import { calm, h } from "./dom.js";

const loaders = import.meta.glob("../stage/index.js");

let stage = null;
let state = "idle"; // idle, loading, ready, none
let canvas = null;
const waiting = new Set();

export const getStage = () => stage;
export const stageState = () => state;

export async function loadStage() {
  if (state !== "idle") return;
  const load = Object.values(loaders)[0];
  if (!load) { state = "none"; return; }
  state = "loading";
  canvas = h("canvas", { class: "stage", "aria-hidden": "true", tabindex: "-1" });
  const garage = h("div", { class: "stage-garage" }, canvas);
  document.body.append(garage);
  try {
    const { createStage } = await load();
    stage = await createStage(canvas, { reducedMotion: calm(), baseUrl: import.meta.env.BASE_URL });
  } catch (err) {
    console.info("3D stage not available:", err?.message || err);
    stage = null;
  }
  state = stage ? "ready" : "none";
  if (stage) waiting.forEach((fn) => fn(stage));
  waiting.clear();
}

/**
 * Puts the canvas into a slot and calls use(stage) as soon as the stage is ready.
 * Returns a function that releases the slot.
 */
export function mountStage(slot, use) {
  const run = (s) => {
    slot.prepend(canvas);
    slot.classList.add("has-stage");
    dispatchEvent(new Event("resize"));
    use(s);
  };
  if (stage) run(stage);
  else if (state !== "none") waiting.add(run);
  return () => {
    waiting.delete(run);
    if (!stage || canvas.parentElement !== slot) return;
    stage.hide();
    document.querySelector(".stage-garage").append(canvas);
  };
}

export const mood = (name, options) => stage?.mood(name, options);
