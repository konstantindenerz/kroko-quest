/** Shared state of the interface: catalog, saved profiles, current place on the map and the visible screen. */
import { $, announce, h } from "./dom.js";
import { addLog, closedRun, currentWorld, worldState } from "../core/progress.js";
import { loadDB, saveDB } from "../core/storage.js";
import { dayOf, daysUntil } from "../core/util.js";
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
};

export const today = () => (Number.isInteger(globalThis.__krokoDay) ? globalThis.__krokoDay : dayOf(Date.now()));

/* ---------- State ---------- */

const store = () => {
  try { return localStorage; } catch { return { getItem() { throw new Error("no storage"); } }; }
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
  try { localStorage.removeItem("kroko-quest-v1"); } catch { /* stays blocked below */ }
  boot(app.cat);
}

export function useProfile(id) {
  const p = app.db.profiles[id] || null;
  app.db.cur = p ? id : null;
  app.p = p;
  if (!p) return;
  setMuted(p.mute);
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

export const daysLeft = () => daysUntil(app.p.dates[app.subj], today());

export function endRun() {
  if (app.p.run && !app.p.run.off) app.p.run = closedRun();
}

export const logRound = (G, k, ok, n) =>
  addLog(app.p, { s: G.world.subj, id: G.st.id, k, ok, n, miss: G.wrong.map((w) => w.id) });

/* ---------- Screens ---------- */

const screens = {};
let cleanup = null;

export const register = (name, render) => { screens[name] = render; };

/** Shows a screen. A screen renders into its own section and may return a clean-up function. */
export function go(name, params = {}) {
  if (cleanup) cleanup();
  cleanup = null;
  stopSpeech();
  document.body.dataset.view = name;
  const root = h("section", { class: `view view-${name}`, "aria-label": T.screen[name] });
  $("#app").replaceChildren(root);
  scrollTo(0, 0);
  app.view = name;
  cleanup = screens[name](root, params) || null;
  const title = root.querySelector("[data-focus]");
  if (title) {
    title.tabIndex = -1;
    title.focus({ preventScroll: true });
  } else announce(T.screen[name]);
  if (name !== "map" && name !== "welcome" && !history.state?.kroko) history.pushState({ kroko: true }, "");
}

/** Back to the map, with a stop at the trophy when a world has just been cleared. */
export function home() {
  const world = app.celebrateWorld;
  app.celebrateWorld = null;
  if (world) go("trophy", { world });
  else go("map");
}

/** Browser back leads to the map; a running round stays saved. */
export function watchBack() {
  addEventListener("popstate", () => {
    if (app.view === "map" || app.view === "welcome") return;
    app.G = null;
    go(app.p ? "map" : "welcome");
  });
}
