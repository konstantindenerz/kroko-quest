/** The map: one bay with four islands, plus the finale in the last one. Nothing is locked. */
import { calm, h } from "../dom.js";
import { icon } from "../icons.js";
import { app, daysLeft, go, save, today, useSubject } from "../app.js";
import { bubble, button, hud, round, starRow, storageNotice, withIcon } from "../parts.js";
import { sound } from "../sound.js";
import { setBoard, show } from "../world.js";
import { openRun, resume, startMix, startStation } from "../play.js";
import { MIX_ID } from "../../core/catalog.js";
import { dueIds, nextStation, worldState } from "../../core/progress.js";
import { waitingChests } from "../../core/rewards.js";
import { themeOf } from "../../core/themes.js";
import { T } from "../text.de.js";
import { placeLabels } from "../map-still.js";

/** What the stage has to know about a bay. */
export function bayOf(world, level, current) {
  const { p } = app;
  const last = level === world.levels.length - 1;
  return {
    subject: world.id, bay: level, theme: themeOf(world), current,
    islands: world.levels[level].islands.map((st) => ({ id: st.id, stars: p.st[st.id]?.stars | 0, gold: !!p.st[st.id]?.perfect })),
    finale: last ? { id: world.finale.id, done: !!p.st[world.finale.id]?.stars } : null,
  };
}

/** The map as a backdrop for a menu: no signs, only the scene. */
export function backdrop() {
  const { world, level, p } = app;
  return show("map", { ...bayOf(world, level, nextStation(p, world, level).id), inset: { top: 70, bottom: 40 } });
}

/** Short name of a level: "Hafen: Wer bist du?" is "Hafen" on the map. */
const short = (name) => name.split(":")[0];

let opened = false;

function subjectSwitch() {
  return h("nav", { class: "switch", "aria-label": T.subjects }, app.cat.subjects.map((s) =>
    h("button", { type: "button", class: "subject", data: { subject: s.id }, "aria-pressed": String(s.id === app.subj), onclick: () => {
      if (s.id === app.subj) return;
      useSubject(s.id);
      save();
      sound.tap();
      go("map", { focus: `[data-subject="${s.id}"]` });
    } }, h("span", null, s.name))));
}

function islandSign(st, target) {
  const rec = app.p.st[st.id];
  const stars = rec?.stars | 0;
  const cls = ["island", st.finale ? "finale" : "", rec?.perfect ? "gold" : stars ? "done" : "", st === target ? "next" : ""].filter(Boolean).join(" ");
  const status = rec?.perfect ? T.islandGold : stars ? T.islandDone : T.islandNew;
  return h("button", { type: "button", class: cls, data: { id: st.id }, "aria-label": T.islandLabel(st.name, st.sub, status, stars), onclick: () => { sound.tap(); startStation(st); } },
    h("span", { class: "island-top" },
      h("span", { class: "island-no", "aria-hidden": "true" }, st.finale ? h("span", { html: icon("trophy") }) : String(st.no)),
      starRow(stars, { gold: rec?.perfect })),
    h("span", { class: "island-name" }, st.name));
}

/** Moves to a neighbouring bay. focus: control that keeps the focus. */
function sail(to, focus) {
  if (to < 0 || to >= app.world.levels.length || to === app.level) return;
  app.level = to;
  sound.tap();
  go("map", { focus });
}

function bayPicker(world, state) {
  const n = world.levels.length;
  const arrow = (d, label) => {
    const to = app.level + d;
    const id = d < 0 ? "prev" : "following";
    return h("button", { type: "button", class: "arrow", id, "aria-label": label, disabled: to < 0 || to >= n,
      onclick: () => sail(to, (d < 0 ? to > 0 : to < n - 1) ? `#${id}` : ".level[aria-current]"), html: icon(d < 0 ? "left" : "right") });
  };
  return h("div", { class: "bay" },
    h("div", { class: "bay-mid" },
      h("p", { class: "bay-name" }, T.bayOf(world.levels[app.level].no, short(world.levels[app.level].name))),
      h("ol", { class: "levels", "aria-label": T.levels }, world.levels.map((level, i) => h("li", null, h("button", {
        type: "button", class: `level${state.levels[i].done ? " done" : ""}`, data: { level: i }, "aria-current": i === app.level ? "step" : null,
        "aria-label": `${T.level(level.no)}, ${level.name}${state.levels[i].done ? `, ${T.islandDone}` : ""}`, onclick: () => sail(i, ".level[aria-current]"),
      }))))),
    arrow(-1, T.prevLevel), arrow(1, T.followingLevel));
}

/** What Kroko says and the one main action that fits the moment. */
function moment(world, state, target) {
  const { p } = app;
  const run = openRun();
  const chest = waitingChests(p, world)[0];
  const started = state.started || Object.keys(p.it).length > 0;
  const isLast = app.level === world.levels.length - 1;

  let line = T.say.next(target.name);
  if (!started) line = world.math ? T.say.firstMaths : T.say.firstEnglish;
  else if (chest) line = T.say.chest(chest.no);
  else if (state.done && state.gold) line = T.say.allGold;
  else if (state.levels[app.level].done && !isLast) line = T.say.levelDone(app.level + 1);

  const two = (a, b) => [h("b", null, a), h("small", null, b)];
  let main;
  if (chest) main = button("primary big gold", withIcon("chest", T.openChest), () => go("chest", { level: chest }), { id: "go", "data-start": true });
  else if (run) {
    const st = run.sid === MIX_ID ? { name: T.mix } : app.cat.stations[run.sid];
    main = button("primary big two", two(T.goOnWith, T.resumeAt(st.name, Math.min(run.i + 1, run.queue.length), run.queue.length)), resume, { id: "go", "data-start": true });
  } else if (started && state.levels[app.level].done && !isLast && p.st[target.id]) {
    main = button("primary big two", two(T.goOnWith, T.bayOf(app.level + 2, short(world.levels[app.level + 1].name))), () => sail(app.level + 1, "#go"), { id: "go", "data-start": true });
  } else main = button("primary big two", two(started ? T.goOnWith : T.letsGo, target.name), () => { sound.tap(); startStation(target); }, { id: "go", "data-start": true });
  return { line, main, started };
}

export function map(root, { opening = false } = {}) {
  const { world, p } = app;
  const state = worldState(p, world);
  const isLast = app.level === world.levels.length - 1;
  const places = isLast ? [...world.levels[app.level].islands, world.finale] : world.levels[app.level].islands;
  const target = nextStation(p, world, app.level);
  const { line, main, started } = moment(world, state, target);
  const mixDone = p.days[app.subj] === today();
  const due = dueIds(app.cat, p, app.subj, today()).length;
  const left = daysLeft();
  let gone = false;

  const mixState = mixDone ? T.mixDone : due ? T.mixDue(due) : T.mixNew;
  const signs = places.map((st) => islandSign(st, target));
  const top = h("div", { class: "top" }, hud({ flicker: opening || !opened }), bayPicker(world, state),
    h("div", { class: "top-row" }, subjectSwitch(),
      h("button", { type: "button", class: "chip world-pick", id: "worlds", onclick: () => go("worlds"), "aria-label": T.changeWorld(world.no, world.name) },
        h("span", { html: icon("world") }), h("span", null, T.world(world.no))),
      left == null ? null : h("p", { class: "tag" }, T.examIn(left))));
  const deck = h("div", { class: "deck" }, storageNotice(() => go("profiles")),
    h("div", { class: "deck-row" },
      started ? round(mixDone ? "check" : "bolt", T.mixLabel(mixState), startMix, { id: "mix", caption: T.mixShort, badge: !mixDone && due ? due : "", cls: mixDone ? "done" : "" }) : h("span", { class: "round-gap" }),
      main,
      round("board", T.surfLabel(T.plays(p.rw.games)), () => go("surf"), { id: "surf", caption: T.surfShort, badge: p.rw.games || "" })));
  const talk = bubble(line, { top: 150 });
  const water = h("main", { class: "islands", "aria-label": T.map }, signs);
  root.append(top, water, talk, deck);
  opened = true;

  const inset = () => ({ top: Math.round(top.offsetHeight + 4), bottom: Math.round(root.offsetHeight - deck.offsetTop + 4) });
  setBoard(null);
  show("map", { ...bayOf(world, app.level, target.id), inset: inset(), arrive: opening,
    onAnchors: (anchors) => { if (!gone) placeLabels(signs, anchors, inset()); } }).then(() => { if (!gone) talk.classList.add("on"); });
  // Kroko does not talk all the time
  const quiet = setTimeout(() => talk.classList.add("faded"), 6500);

  /* Swipe over the water, arrow keys */
  let from = null;
  const down = (e) => { from = e.target.closest(".deck, .top") ? null : { x: e.clientX, y: e.clientY }; };
  const up = (e) => {
    if (!from) return;
    const dx = e.clientX - from.x;
    const dy = e.clientY - from.y;
    from = null;
    if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      root.addEventListener("click", (c) => { c.stopPropagation(); c.preventDefault(); }, { capture: true, once: true });
      setTimeout(() => sail(app.level - Math.sign(dx)));
    }
  };
  const keys = (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || document.querySelector("dialog[open]")) return;
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!d) return;
    e.preventDefault();
    sail(app.level + d, ".level[aria-current]");
  };
  root.addEventListener("pointerdown", down);
  root.addEventListener("pointerup", up);
  root.addEventListener("pointercancel", () => { from = null; });
  addEventListener("keydown", keys);
  if (calm()) talk.classList.add("on");
  return () => {
    gone = true;
    clearTimeout(quiet);
    removeEventListener("keydown", keys);
  };
}
