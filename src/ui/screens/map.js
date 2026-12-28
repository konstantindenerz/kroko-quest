/** The map: one bay with four islands, plus the finale in the last one. Nothing is locked. */
import { calm, h } from "../dom.js";
import { icon } from "../icons.js";
import { app, go, save, today, useSubject, useWorld } from "../app.js";
import { popups } from "../popup.js";
import { rescueBubble } from "../rescue-bubble.js";
import { bubble, button, hud, round, starRow, storageNotice, withIcon } from "../parts.js";
import { sound } from "../sound.js";
import { setBoard, show, cutShort, sailing } from "../world.js";
import { openRun, resume, startMix, startStation } from "../play.js";
import { MIX_ID } from "../../core/catalog.js";
import { dueIds, nextStation, worldState } from "../../core/progress.js";
import { playState, waitingChests } from "../../core/rewards.js";
import { pips, surfState } from "../surf-progress.js";
import { themeOf } from "../../core/themes.js";
import { T } from "../text.de.js";
import { placeLabels } from "../map-still.js";

/** What the stage has to know about a bay. */
export function bayOf(world, level, current) {
  const { p } = app;
  const last = level === world.levels.length - 1;
  return {
    subject: world.id,
    bay: level,
    theme: themeOf(world),
    current,
    islands: world.levels[level].islands.map((st) => ({
      id: st.id,
      stars: p?.st[st.id]?.stars | 0,
      gold: !!p?.st[st.id]?.perfect,
    })),
    finale: last ? { id: world.finale.id, done: !!p?.st[world.finale.id]?.stars } : null,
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

/** Subject and world in one line; the menu lists the worlds below their subject. */
function placePicker(menu) {
  const { world, cat } = app;
  const subject = cat.subjects.find((s) => s.id === world.subj);
  const choose = (w) => {
    if (w === world) return menu.close();
    menu.close(false);
    if (w.subj !== app.subj) useSubject(w.subj);
    if (w !== app.world) useWorld(w);
    save();
    sound.tap();
    go("map", { focus: "#place" });
  };
  const row = (w) =>
    h(
      "button",
      {
        type: "button",
        class: "world-row",
        data: { world: w.id },
        "aria-pressed": String(w === world),
        "aria-label": T.worldOf(w.no, w.name),
        onclick: () => choose(w),
      },
      h("b", null, h("span", { class: "world-word" }, T.worldWord), String(w.no)),
      h("span", { class: "world-name" }, w.name),
      w === world ? h("span", { class: "world-check", html: icon("check") }) : null,
    );
  const open = h(
    "button",
    {
      type: "button",
      class: "place-btn",
      id: "place",
      "aria-label": T.pickPlace(subject.name, world.no),
      "aria-controls": "place-panel",
    },
    h("b", null, subject.name),
    h("span", { class: "place-dot", "aria-hidden": "true" }, "·"),
    h("span", null, T.world(world.no)),
    h("span", { class: "place-fold", html: icon("unfold") }),
  );
  const panel = h(
    "div",
    { class: "place-panel", id: "place-panel" },
    h("p", { class: "place-grade" }, T.grade),
    cat.subjects.map((s) =>
      h(
        "div",
        { class: "place-group", role: "group", "aria-label": s.name },
        h("p", { "aria-hidden": "true" }, s.name),
        h("div", { class: "place-worlds" }, s.worlds.map(row)),
      ),
    ),
  );
  menu.add(open, panel);
  return h("nav", { class: "place" }, open, panel);
}

function islandSign(st, target) {
  const rec = app.p.st[st.id];
  const stars = rec?.stars | 0;
  const cls = [
    "island",
    st.finale ? "finale" : "",
    rec?.perfect ? "gold" : stars ? "done" : "",
    st === target ? "next" : "",
  ]
    .filter(Boolean)
    .join(" ");
  const status = rec?.perfect ? T.islandGold : stars ? T.islandDone : T.islandNew;
  return h(
    "button",
    {
      type: "button",
      class: cls,
      data: { id: st.id },
      "aria-label": T.islandLabel(st.name, st.sub, status, stars),
      onclick: () => {
        sound.tap();
        startStation(st);
      },
    },
    h(
      "span",
      { class: "island-top" },
      h(
        "span",
        { class: "island-no", "aria-hidden": "true" },
        st.finale ? h("span", { html: icon("trophy") }) : String(st.no),
      ),
      starRow(stars, { gold: rec?.perfect }),
    ),
    h("span", { class: "island-name" }, st.name),
  );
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
    return h("button", {
      type: "button",
      class: "arrow",
      id,
      "aria-label": label,
      disabled: to < 0 || to >= n,
      onclick: () => sail(to, (d < 0 ? to > 0 : to < n - 1) ? `#${id}` : ".level[aria-current]"),
      html: icon(d < 0 ? "left" : "right"),
    });
  };
  return h(
    "div",
    { class: "bay" },
    h(
      "div",
      { class: "bay-mid" },
      h("p", { class: "bay-name" }, T.bayOf(world.levels[app.level].no, short(world.levels[app.level].name))),
      h(
        "ol",
        { class: "levels", "aria-label": T.levels },
        world.levels.map((level, i) =>
          h(
            "li",
            null,
            h("button", {
              type: "button",
              class: `level${state.levels[i].done ? " done" : ""}`,
              data: { level: i },
              "aria-current": i === app.level ? "step" : null,
              "aria-label": `${T.level(level.no)}, ${level.name}${state.levels[i].done ? `, ${T.islandDone}` : ""}`,
              onclick: () => sail(i, ".level[aria-current]"),
            }),
          ),
        ),
      ),
    ),
    arrow(-1, T.prevLevel),
    arrow(1, T.followingLevel),
  );
}

/** His greeting counts as read as soon as the player has chosen something. */
const helloKey = (world) => `hello.${world.id}`;

/** Time to read a line in peace: half a second per word and two on top. */
const readingTime = (text) => Math.max(6000, 2000 + text.split(/\s+/).length * 500);

/** What Kroko says and the one main action that fits the moment. */
function moment(world, state, target) {
  const { p } = app;
  const run = openRun();
  const chest = waitingChests(p, world)[0];
  const started = state.started || Object.keys(p.it).length > 0;
  const isLast = app.level === world.levels.length - 1;

  let line = T.say.next(target.name);
  const hello = !started && !p.days[helloKey(world)];
  if (hello) line = world.math ? T.say.firstMaths : T.say.firstEnglish;
  else if (!started) line = T.say.next(target.name);
  else if (chest) line = T.say.chest(chest.no);
  else if (state.done && state.gold) line = T.say.allGold;
  else if (state.levels[app.level].done && !isLast) line = T.say.levelDone(app.level + 1);

  const two = (a, b) => [h("b", null, a), h("small", null, b)];
  let main;
  if (chest)
    main = button("primary big gold", withIcon("chest", T.openChest), () => go("chest", { level: chest }), {
      id: "go",
      "data-start": true,
    });
  else if (run) {
    const st = run.sid === MIX_ID ? { name: T.mix } : app.cat.stations[run.sid];
    main = button(
      "primary big two",
      two(T.goOnWith, T.resumeAt(st.name, Math.min(run.i + 1, run.queue.length), run.queue.length)),
      resume,
      { id: "go", "data-start": true },
    );
  } else if (started && state.levels[app.level].done && !isLast && p.st[target.id]) {
    main = button(
      "primary big two",
      two(T.goOnWith, T.bayOf(app.level + 2, short(world.levels[app.level + 1].name))),
      () => sail(app.level + 1, "#go"),
      { id: "go", "data-start": true },
    );
  } else
    main = button(
      "primary big two",
      two(started ? T.goOnWith : T.letsGo, target.name),
      () => {
        sound.tap();
        startStation(target);
      },
      { id: "go", "data-start": true },
    );
  return { line, main, started, hello };
}

export function map(root, { opening = false, kept = false, voyage = false } = {}) {
  const { world, p } = app;
  const state = worldState(p, world);
  const isLast = app.level === world.levels.length - 1;
  const places = isLast ? [...world.levels[app.level].islands, world.finale] : world.levels[app.level].islands;
  const target = nextStation(p, world, app.level);
  const { line, main, started, hello } = moment(world, state, target);
  const mixDone = p.days[app.subj] === today();
  const due = dueIds(app.cat, p, app.subj, today()).length;
  let gone = false;

  const mixState = mixDone ? T.mixDone : due ? T.mixDue(due) : T.mixNew;
  const signs = places.map((st) => islandSign(st, target));
  const menu = popups(root);
  const top = h(
    "div",
    { class: "top" },
    hud({ flicker: opening || !opened, menu }),
    placePicker(menu),
    bayPicker(world, state),
  );
  const surfButton = round("board", T.surfLabel(surfState(p)), () => go("surf"), {
    id: "surf",
    caption: T.surfShort,
    badge: p.rw.games || "",
    cls: playState(p).resting ? "resting" : "",
  });
  surfButton.append(pips(p.rw.rounds));
  const deck = h(
    "div",
    { class: "deck" },
    storageNotice(() => go("profiles")),
    h(
      "div",
      { class: "deck-row" },
      started
        ? round(mixDone ? "check" : "bolt", T.mixLabel(mixState), startMix, {
            id: "mix",
            caption: T.mixShort,
            badge: !mixDone && due ? due : "",
            cls: mixDone ? "done" : "",
          })
        : h("span", { class: "round-gap" }),
      main,
      surfButton,
    ),
  );
  const talk = bubble(kept ? T.say.kept : line);
  const water = h("main", { class: "islands", "aria-label": T.map }, signs);
  root.append(top, water, talk, deck);
  opened = true;

  const inset = () => ({
    top: Math.round(top.offsetHeight + 4),
    bottom: Math.round(root.offsetHeight - deck.offsetTop + 4),
  });
  setBoard(null);
  show("map", {
    ...bayOf(world, app.level, target.id),
    inset: inset(),
    arrive: opening,
    voyage,
    onAnchors: (anchors) => {
      if (!gone) placeLabels(signs, anchors, inset());
    },
  }).then(() => {
    root.classList.remove("sailing");
    if (!gone) speakUp();
  });
  if (voyage && sailing()) cutShort(root);
  const lifeguard = rescueBubble(root);

  // Kroko does not talk all the time. The greeting stays until the player chooses something, everything else as long
  // as it takes to read.
  let quiet = 0;
  function speakUp() {
    clearTimeout(quiet);
    talk.classList.add("on");
    talk.classList.remove("faded");
    if (!hello) quiet = setTimeout(() => talk.classList.add("faded"), readingTime(talk.textContent));
  }

  /* Swipe over the water, arrow keys */
  let from = null;
  const down = (e) => {
    from = e.target.closest(".deck, .top, .scrim") ? null : { x: e.clientX, y: e.clientY };
  };
  const up = (e) => {
    if (!from) return;
    const dx = e.clientX - from.x;
    const dy = e.clientY - from.y;
    from = null;
    // A tap on Kroko: he says it once more
    if (Math.hypot(dx, dy) < 12 && talk.hits(e.clientX, e.clientY)) speakUp();
    if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      root.addEventListener(
        "click",
        (c) => {
          c.stopPropagation();
          c.preventDefault();
        },
        { capture: true, once: true },
      );
      setTimeout(() => sail(app.level - Math.sign(dx)));
    }
  };
  const keys = (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || document.querySelector("dialog[open]")) return;
    if (menu.key(e)) return;
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    const step = { ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (step) {
      // From island to island in the order of the level
      const all = [...root.querySelectorAll(".island:not(:disabled)")];
      const at = all.indexOf(document.activeElement);
      e.preventDefault();
      return all[at < 0 ? (step > 0 ? 0 : all.length - 1) : (at + step + all.length) % all.length]?.focus();
    }
    if (e.key === "Enter" && !e.repeat && !document.activeElement?.matches("button, a, input"))
      return root.querySelector("#go")?.click();
    if (!d) return;
    e.preventDefault();
    sail(app.level + d, ".level[aria-current]");
  };
  root.addEventListener("pointerdown", down);
  root.addEventListener("pointerup", up);
  root.addEventListener("pointercancel", () => {
    from = null;
  });
  addEventListener("keydown", keys);
  if (calm()) speakUp();
  return () => {
    gone = true;
    lifeguard.stop();
    clearTimeout(quiet);
    if (hello && app.p === p) {
      p.days[helloKey(world)] = 1;
      save();
    }
    removeEventListener("keydown", keys);
  };
}
