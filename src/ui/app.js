/** Shared state of the interface: catalog, saved profiles, current place on the map and the visible screen. */
import { $, announce, calm, h } from "./dom.js";
import { addLog, closedRun, currentWorld, worldState } from "../core/progress.js";
import { loadDB, saveDB } from "../core/storage.js";
import { dayOf } from "../core/util.js";
import { themeOf } from "../core/themes.js";
import { world as scene } from "./world.js";
import { watchFit } from "./fit.js";
import { setMuted, stopSpeech } from "./sound.js";
import { T } from "./text.de.js";

export const app = {
  cat: null,
  db: null,
  /** "" = saving works, "off" = no storage, "broken" = unreadable state found, "full" = writing failed */
  blocked: "",
  raw: null,
  p: null,
  subj: "",
  world: null,
  level: 0,
  /** Running round, see play.js */
  G: null,
  view: "",
  /** World cleared by the last round, celebrated on the way to the map */
  celebrateWorld: null,
  /** Leaves the visible screen by one step. Every screen but the map and the start sets it. */
  exit: null,
};

export const today = () => (Number.isInteger(globalThis.__krokoDay) ? globalThis.__krokoDay : dayOf(Date.now()));

/* State */

const store = () => {
  try {
    return localStorage;
  } catch {
    return {
      getItem() {
        throw new Error("no storage");
      },
    };
  }
};

export function boot(cat) {
  app.cat = cat;
  const { db, blocked, raw } = loadDB(store());
  Object.assign(app, { db, blocked, raw });
  useProfile(db.cur);
}

export function save() {
  const blocked = app.blocked === "full" ? "" : app.blocked;
  const ok = saveDB(store(), app.db, blocked);
  if (!blocked) app.blocked = ok ? "" : "full";
}

/** The player explicitly gives up an unreadable state. */
export function discardBroken() {
  try {
    localStorage.removeItem("kroko-quest-v1");
  } catch {
    /* stays blocked below */
  }
  boot(app.cat);
}

export function useProfile(id) {
  const p = app.db.profiles[id] || null;
  app.db.cur = p ? id : null;
  app.p = p;
  if (!p) return;
  setMuted(p.mute);
  scene.gear(p.gear);
  useSubject(p.subj);
}

export function useSubject(id) {
  const subject = app.cat.subjects.find((s) => s.id === id) || app.cat.subjects[0];
  app.subj = subject.id;
  app.p.subj = subject.id;
  useWorld(currentWorld(app.cat, app.p, subject.id));
}

export function useWorld(world, level) {
  app.world = world;
  app.p.world[world.subj] = world.id;
  app.level = level ?? worldState(app.p, world).current;
  // Signs and details take the second neon colour of the world.
  document.body.style.setProperty("--neon", `var(--neon-${themeOf(world).neon[1]})`);
}

/** Another tab saved: take over its state unless a round is running here. */
export function watchOtherTabs(redraw) {
  addEventListener("storage", (e) => {
    if (e.key !== "kroko-quest-v1" || app.G || app.blocked) return;
    const keep = app.db.cur;
    const { db, blocked } = loadDB(store());
    if (blocked) return;
    app.db = db;
    useProfile(db.profiles[keep] ? keep : db.cur);
    redraw();
  });
}

export function endRun() {
  if (app.p.run && !app.p.run.off) app.p.run = closedRun();
}

export const logRound = (G, k, ok, n) =>
  addLog(app.p, { s: G.world.subj, id: G.st.id, k, ok, n, miss: G.wrong.map((w) => w.id) });

/* Screens */

const screens = {};
let cleanup = null;
let unwatch = null;

export const register = (name, render) => {
  screens[name] = render;
};

/** An embedded page may not be allowed to write the history. */
const pushPlace = () => {
  try {
    history.pushState({ kroko: true }, "");
  } catch {
    /* the back button of the game still works */
  }
};

/** The head-up display of the old screen glides off the edges while the new one comes in. */
function slideOut() {
  if (calm()) return;
  document.querySelector("#ghost")?.remove();
  const parts = [...document.querySelectorAll("#app .hud, #app .bay, #app .top-row, #app .deck")];
  if (!parts.length) return;
  const ghost = h(
    "div",
    { id: "ghost", "aria-hidden": "true", inert: true },
    parts.map((el) => {
      const r = el.getBoundingClientRect();
      const copy = el.cloneNode(true);
      for (const x of [copy, ...copy.querySelectorAll("[id]")]) x.removeAttribute("id");
      copy.style.cssText = `position:fixed;left:${r.x}px;top:${r.y}px;width:${r.width}px;height:${r.height}px;margin:0`;
      return copy;
    }),
  );
  document.body.append(ghost);
  setTimeout(() => ghost.remove(), 320);
}

/** Shows a screen. A screen renders into its own section and may return a clean-up function. */
export function go(name, params = {}) {
  if (cleanup) cleanup();
  unwatch?.();
  cleanup = unwatch = null;
  app.exit = null;
  stopSpeech();
  scene.onHead(null);
  slideOut();
  document.body.dataset.view = name;
  const root = h("section", { class: `view view-${name}`, "aria-label": T.screen[name] });
  $("#app").replaceChildren(root);
  app.view = name;
  cleanup = screens[name](root, params) || null;
  if (app.view !== name || !root.isConnected) return; // the screen sent the player on
  unwatch = root.querySelector(".board-body") ? watchFit(root) : null;
  const title = root.querySelector("[data-focus]");
  const kept = params.focus && root.querySelector(params.focus);
  if (kept) kept.focus({ preventScroll: true });
  else if (title) {
    title.tabIndex = -1;
    title.focus({ preventScroll: true });
  } else announce(T.screen[name]);
  if (name !== "map" && name !== "welcome" && !history.state?.kroko) pushPlace();
}

/** Back to the map, with a stop at the trophy when a world has just been cleared. */
export function home() {
  const world = app.celebrateWorld;
  app.celebrateWorld = null;
  if (world) go("trophy", { world });
  else go("map");
}

const MENUS = ["surf", "gear", "profiles", "report"];

/**
 * Three more ways out besides the button at the board: Escape, the back button or back gesture of the browser, and in
 * menus a tap beside the board. All of them do what the visible button does.
 */
export function watchExit() {
  addEventListener("popstate", () => {
    const dialog = $("dialog[open]");
    if (!app.exit && !dialog) return;
    pushPlace(); // the next step back is ours as well
    if (dialog) dialog.close("no");
    else app.exit();
  });
  addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || e.defaultPrevented || e.repeat || $("dialog[open]") || !app.exit) return;
    e.preventDefault();
    app.exit();
  });
  let from = null;
  const beside = (e) => MENUS.includes(app.view) && !e.target.closest?.(".board, .hud, dialog, button, a, input");
  addEventListener("pointerdown", (e) => {
    from = beside(e) ? { x: e.clientX, y: e.clientY } : null;
  });
  addEventListener("click", (e) => {
    const tap = from && Math.hypot(e.clientX - from.x, e.clientY - from.y) < 10;
    from = null;
    // A name that is being typed is not thrown away
    if (tap && beside(e) && ![...document.querySelectorAll("#app input:not([type=file])")].some((x) => x.value.trim()))
      app.exit?.();
  });
}
