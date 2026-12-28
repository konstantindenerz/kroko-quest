/**
 * The living world behind the interface: one full-screen canvas that is never moved, with the still images below it.
 * Screens say what they want to see; until the 3D stage is ready, and wherever WebGL is missing, the stills show it.
 */
import { calm, h } from "./dom.js";
import { islandPlaces, stillOf } from "./map-still.js";

const loaders = import.meta.glob("../stage/index.js");
const BASE = import.meta.env.BASE_URL;
/** After this time the stills appear, the stage may still take over later. */
const PATIENCE = 4000;

let stage = null;
let state = "loading"; // loading, ready, none
let want = null; // last scene that was asked for: { kind, o, done }
let gear = null;
let frame = null; // element of the board that stands in the scene
let head = null;
let lifeguard = null;
let still = false;

const layer = () => document.querySelector("#world");
const boxOf = (el) => () => (el?.isConnected ? el.getBoundingClientRect() : null);

/** WebGL 2 is tested first, so that devices without it do not wait for the engine. */
function hasWebGL() {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return !!gl;
  } catch {
    return false;
  }
}

export async function loadWorld() {
  const load = Object.values(loaders)[0];
  if (!load || !hasWebGL()) return settle(null);
  setTimeout(() => {
    if (state === "loading") paint();
  }, PATIENCE);
  const canvas = h("canvas", { class: "stage", tabindex: "-1" });
  layer().append(canvas);
  try {
    const { createStage } = await load();
    settle(
      await createStage(canvas, {
        reducedMotion: calm(),
        baseUrl: BASE,
        islands: __ISLANDS__,
        first: want?.o.subject || want?.o.map?.subject,
      }),
    );
  } catch (err) {
    console.info("3D stage not available:", err?.message || err);
    settle(null);
  }
}

function settle(s) {
  stage = s;
  state = s ? "ready" : "none";
  document.body.dataset.stage = state;
  if (!s) layer().querySelector("canvas")?.remove();
  else {
    s.setGear(gear);
    s.onHead = (at) => head?.(at);
    s.setBoard(boardBox);
    s.rescue.speaker = lifeguard;
    // Touching the water makes rings; the board stays dry.
    addEventListener("pointerdown", (e) => {
      if (!e.target.closest?.(".board, dialog")) s.splash(e.clientX, e.clientY);
    });
  }
  if (!want) return;
  const { kind, o, done } = want;
  Promise.resolve(run(kind, o)).then(done);
}

/* Scenes */

const CALLS = { map: "showMap", title: "showTitle", play: "showPlay", worlds: "showWorlds", chest: "showChest" };

function run(kind, o) {
  if (!stage) return paint(o.voyage && !calm());
  const options = { ...o, figure: o.figure ? boxOf(o.figure) : null };
  // the stage was not ready when the ride was asked for
  if (kind === "map" && o.voyage && !stage.onTitle && !calm()) stage.showTitle({ quick: true, map: o });
  if (kind === "party") return stage.celebrate(o.kind, options);
  return stage[CALLS[kind]](options);
}

/**
 * Shows a place. kind: "map", "title", "play", "worlds", "chest" or "party", o: options of the stage call.
 * Resolves when the camera has arrived, at the latest when the player would start to wait.
 */
export function show(kind, o = {}) {
  let done;
  const arrived = new Promise((resolve) => {
    done = resolve;
  });
  want = { kind, o, done };
  if (state === "loading") {
    if (still) paint();
    // The first ride waits a little for the stage; after that the map must be usable
    setTimeout(
      () => {
        o.voyage = false;
        done();
      },
      o.voyage ? PATIENCE + 500 : 2600,
    );
  } else Promise.resolve(run(kind, o)).then(done);
  return arrived;
}

/** Will the first ride be seen? */
export const sailing = () => !calm();

/**
 * The first ride: the controls of the map wait until it is over. Another tap or key cuts it short, but not the one
 * that started it.
 */
export function cutShort(root) {
  root.classList.add("sailing");
  const from = performance.now();
  let released = false;
  const free = () => {
    released = true;
  };
  const skip = (e) => {
    if (!root.isConnected || !root.classList.contains("sailing")) return end();
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat || e.type === "click" || performance.now() - from < (released ? 200 : 600)) return;
    root.classList.remove("sailing");
    stage?.skip();
    // The rest of this tap belongs to it as well
    setTimeout(end, 350);
  };
  const end = () => {
    for (const type of ["pointerdown", "keydown", "click"]) removeEventListener(type, skip, true);
    removeEventListener("keyup", free, true);
    removeEventListener("pointerup", free, true);
  };
  for (const type of ["pointerdown", "keydown", "click"]) addEventListener(type, skip, true);
  addEventListener("keyup", free, true);
  addEventListener("pointerup", free, true);
}

/** The code of the ride comes late. Where it cannot be loaded, the ride is drawn in 2D. */
export async function loadRide() {
  try {
    await stage?.loadSurf();
    return !!stage;
  } catch (err) {
    console.info("3D ride not available:", err?.message || err);
    return false;
  }
}

/** The mini game. Returns its controls, or null without the 3D stage. */
export function rideStage(options) {
  want = null;
  return stage ? stage.surf(options) : null;
}

export const world = {
  get ready() {
    return !!stage;
  },
  /** For the browser test only. */
  get stage() {
    return stage;
  },
  mood: (name, options) => stage?.mood(name, options),
  tone: (name) => {
    if (frame) frame.dataset.tone = name;
    stage?.tone(name);
  },
  gear: (id) => {
    gear = id;
    stage?.setGear(id);
  },
  turn: (id) => stage?.turnWorlds(id),
  skip: () => stage?.skip(),
  /** fn({ x, y, height, still }) hears where Kroko's head is on screen. */
  onHead: (fn) => {
    head = fn;
    if (stage) stage.onHead = fn || (() => {});
    else fn?.(stillHead());
  },
  rescue: (speaker) => {
    lifeguard = speaker;
    if (stage) stage.rescue.speaker = speaker;
  },
  rescuePass: (options) => !!stage?.rescue.pass(options),
  /** Repaints the stills after the window or the layout has changed. */
  refresh: () => {
    if (!stage && (state === "none" || still)) paint();
  },
};

/** The head-up display moves a little against the scene, as if it were closer to the eye. */
if (!calm()) {
  addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerType !== "mouse") return;
      document.body.style.setProperty("--px", (0.5 - e.clientX / innerWidth).toFixed(3));
      document.body.style.setProperty("--py", (0.5 - e.clientY / innerHeight).toFixed(3));
    },
    { passive: true },
  );
}

/* The board in the scene */

function boardBox() {
  if (!frame?.isConnected || frame.classList.contains("arriving") || frame.classList.contains("away")) return null;
  const r = frame.getBoundingClientRect();
  const text = frame.classList.contains("titled") ? frame.querySelector(".board-title") : null;
  // The lettering interrupts the tube: from its first to its last glyph
  const spans = text
    ? [...frame.querySelectorAll(".exit"), ...text.children]
        .map((x) => x.getBoundingClientRect())
        .filter((s) => s.width)
    : []; // narrow boards hide the level
  const span = (side, pick) => pick(...spans.map((s) => s[side]));
  const title = spans.length
    ? {
        x: span("left", Math.min),
        y: span("top", Math.min),
        right: span("right", Math.max),
        bottom: span("bottom", Math.max),
      }
    : null;
  return { x: r.x, y: r.y, width: r.width, height: r.height, title };
}

/** For the browser test: the gap of the frame lies within the head of the board. */
export const boardGap = () => boardBox();

/** The neon frame of the scene follows this element until another one takes over. */
export function setBoard(el, tone = "idle") {
  frame = el;
  if (el) el.dataset.tone = tone;
  stage?.tone(tone);
}

/**
 * Lets a board rise from the water as soon as the camera has arrived. Tapping or a key cuts the way short.
 * The board can be focused all the time, so the on-screen keyboard of a phone opens with the first tap.
 */
export function arrive(el, arrived, tone) {
  let open = false;
  el.classList.add("arriving");
  setBoard(el, tone);
  const skip = (e) => {
    if (e.type === "keydown" && (e.metaKey || e.ctrlKey || e.altKey || e.key === "Tab" || e.key === "Shift")) return;
    if (e.type === "pointerdown" || ["Enter", " "].includes(e.key)) {
      e.preventDefault();
      e.stopPropagation();
    }
    world.skip();
    enter();
  };
  const enter = () => {
    if (open) return;
    open = true;
    removeEventListener("pointerdown", skip, true);
    removeEventListener("keydown", skip, true);
    el.classList.remove("arriving");
    if (el.isConnected && !calm()) el.classList.add("rise");
  };
  // The key or tap that opened this view must not skip it.
  setTimeout(() => {
    if (open) return;
    addEventListener("pointerdown", skip, true);
    addEventListener("keydown", skip, true);
  }, 120);
  arrived.then(enter);
  return enter;
}

/* Without 3D */

const image = (src, cls) =>
  h("img", { src, alt: "", class: cls, decoding: "async", onerror: (e) => e.target.remove() });

/** Kroko's picture glides from its old place to the new one, with a small jump on the way. */
function slide(el, from) {
  const to = el.getBoundingClientRect(),
    k = from.height / to.height;
  const at = (u, up = 0) => ({
    transformOrigin: "50% 100%",
    transform: `translate(${(1 - u) * (from.x + from.width / 2 - to.x - to.width / 2)}px, ${(1 - u) * (from.bottom - to.bottom) - up}px) scale(${1 + (1 - u) * (k - 1)})`,
  });
  return el
    .animate([at(0), at(0.3), at(0.5, 46), at(0.7), at(1)], { duration: 1900, easing: "ease-in-out" })
    .finished.catch(() => {});
}

/** glide: his picture slides from the first screen to his island. Then the result is a promise. */
function paint(glide = false) {
  if (stage || !want) return;
  const before = glide && layer().querySelector(".still-kroko:not([hidden])")?.getBoundingClientRect();
  still = true;
  const { kind, o } = want;
  const box = layer();
  const party = kind === "party" || kind === "chest";
  const src = party ? `${BASE}img/reward.webp` : stillOf(o.bay ?? o.map?.bay ?? 0);
  const sharp = kind === "map" && !!o.onAnchors;
  if (box.dataset.src !== src + sharp) {
    box.dataset.src = src + sharp;
    box.querySelectorAll("img").forEach((x) => x.remove());
    box.prepend(
      image(src, party ? "still" : "still blur"),
      sharp ? image(src, "still sharp") : "",
      image(`${BASE}img/kroko.webp`, "still-kroko"),
    );
  }
  box.classList.toggle("shut", kind === "chest");
  const kroko = box.querySelector(".still-kroko");
  const at = o.figure?.isConnected && !party ? o.figure.getBoundingClientRect() : null;
  if (kroko) {
    kroko.hidden = !at || at.height < 60;
    if (at)
      Object.assign(kroko.style, {
        left: `${at.x}px`,
        top: `${at.y}px`,
        width: `${at.width}px`,
        height: `${at.height}px`,
      });
  }
  if (sharp) {
    return islandPlaces(box, o).then((anchors) => {
      if (stage || want?.o !== o || !anchors) return;
      o.onAnchors(anchors);
      const me = anchors.find((a) => a.id === o.current);
      if (me && kroko) {
        const size = Math.max(64, me.width * 0.6);
        kroko.hidden = false;
        Object.assign(kroko.style, {
          left: `${me.x - size / 2}px`,
          top: `${me.y - size}px`,
          width: `${size}px`,
          height: `${size}px`,
        });
      }
      head?.(stillHead());
      if (before?.width && me && kroko) return slide(kroko, before);
    });
  }
  if (kind === "worlds") o.onAnchors?.(ring(o.worlds, o.current));
  head?.(stillHead());
}

/** The signs of the worlds side by side, the chosen one in the middle. */
export function ring(worlds, current) {
  const at = worlds.findIndex((w) => w.id === current);
  const n = worlds.length;
  return worlds.map((w, i) => {
    let d = (i - at + n) % n;
    if (d > n / 2) d -= n;
    return {
      id: w.id,
      x: innerWidth * (0.5 + d * 0.42),
      y: innerHeight * (d ? 0.34 : 0.46),
      near: d ? 0 : 1,
      visible: Math.abs(d) < 2,
      chosen: !d,
    };
  });
}

function stillHead() {
  const kroko = layer()?.querySelector(".still-kroko:not([hidden])");
  if (!kroko) return { x: innerWidth / 2, y: innerHeight * 0.3, height: 0, still: true };
  const r = kroko.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + 4, height: r.height, still: true };
}
