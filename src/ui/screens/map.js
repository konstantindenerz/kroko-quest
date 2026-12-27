/** The map: exactly one level with four islands, plus the finale on the last level. Nothing is locked. */
import { h } from "../dom.js";
import { icon } from "../icons.js";
import { app, daysLeft, go, save, today, useSubject } from "../app.js";
import { button, footer, header, starRow, storageNotice, withIcon } from "../parts.js";
import { sound } from "../sound.js";
import { mountStage } from "../stage-view.js";
import { openRun, resume, startMix, startStation } from "../play.js";
import { MIX_ID } from "../../core/catalog.js";
import { dueIds, nextStation, subjectStars, worldState } from "../../core/progress.js";
import { waitingChests } from "../../core/rewards.js";
import { T } from "../text.de.js";
import { islandPlaces, placeLabels, stillOf } from "../map-still.js";

export const KROKO_STILL = `${import.meta.env.BASE_URL}img/kroko.webp`;

/** Decorative image that disappears when the file is missing. */
export const picture = (src, cls) => h("img", { src, alt: "", class: cls, decoding: "async", onerror: (e) => e.target.remove() });

function subjectTabs() {
  return h("nav", { class: "subjects", "aria-label": T.subjects }, app.cat.subjects.map((s) =>
    h("button", { type: "button", class: "subject", data: { subject: s.id }, "aria-pressed": String(s.id === app.subj), onclick: () => {
      if (s.id === app.subj) return;
      useSubject(s.id);
      save();
      sound.tap();
      go("map");
    } }, h("b", null, s.name), h("small", null, T.starCount(subjectStars(app.cat, app.p, s.id))))));
}

function levelPath(world, state) {
  return h("ol", { class: "levels", "aria-label": T.levels }, world.levels.map((level, i) => {
    const s = state.levels[i];
    return h("li", null, h("button", {
      type: "button", class: `level${s.done ? " done" : ""}`, data: { level: i }, "aria-current": i === app.level ? "step" : null,
      onclick: () => { app.level = i; sound.tap(); go("map"); },
    }, h("b", null, s.done ? h("span", { class: "tick", html: icon("check") }) : null, T.level(level.no)), h("small", null, level.name)));
  }));
}

function islandButton(st, target, travel) {
  const rec = app.p.st[st.id];
  const stars = rec?.stars | 0;
  const cls = ["island", st.finale ? "finale" : "", rec?.perfect ? "gold" : stars ? "done" : "", st === target ? "next" : ""].filter(Boolean).join(" ");
  const status = rec?.perfect ? T.islandGold : stars ? T.islandDone : T.islandNew;
  return h("button", { type: "button", class: cls, data: { id: st.id }, "aria-label": T.islandLabel(st.name, st.sub, status, stars), onclick: () => travel(st) },
    h("span", { class: "island-disc", "aria-hidden": "true" }, st.finale ? h("span", { html: icon("trophy") }) : String(st.no)),
    h("span", { class: "island-name" }, st.name),
    starRow(stars, { gold: rec?.perfect }));
}

function panel(world, state, target) {
  const { p } = app;
  const run = openRun();
  const chest = waitingChests(p, world)[0];
  const started = state.started || Object.keys(p.it).length > 0;
  const mixDone = p.days[app.subj] === today();
  const due = dueIds(app.cat, p, app.subj, today()).length;
  const left = daysLeft();
  const isLast = app.level === world.levels.length - 1;

  let line = T.say.next(target.name);
  if (!started) line = world.math ? T.say.firstMaths : T.say.firstEnglish;
  else if (chest) line = T.say.chest(chest.no);
  else if (state.done && state.gold) line = T.say.allGold;
  else if (state.levels[app.level].done && !isLast) line = T.say.levelDone(app.level + 1);

  let main;
  if (chest) main = button("primary big gold", withIcon("chest", T.openChest), () => go("chest", { level: chest }), { id: "go" });
  else if (run) {
    const st = run.sid === MIX_ID ? { name: T.mix } : app.cat.stations[run.sid];
    main = button("primary big two", [h("b", null, T.resume), h("small", null, T.resumeAt(st.name, Math.min(run.i + 1, run.queue.length), run.queue.length))], resume, { id: "go" });
  } else if (started && state.levels[app.level].done && !isLast && app.p.st[target.id]) {
    main = button("primary big", withIcon("play", T.nextLevel(app.level + 2)), () => { app.level++; go("map"); }, { id: "go" });
  } else {
    main = button("primary big", withIcon("play", T.playStation(target.name)), () => startStation(target), { id: "go" });
  }

  return h("section", { class: "panel" },
    storageNotice(() => go("profiles")),
    h("p", { class: "say", id: "say" }, line, left == null ? null : h("span", { class: "tag" }, T.examIn(left))),
    main,
    h("div", { class: "row pair" },
      started ? button(`side${mixDone ? " done" : ""}`, [h("span", { class: "ico", html: icon(mixDone ? "check" : "bolt") }),
        h("span", { class: "two" }, h("b", null, T.mix), h("small", null, mixDone ? T.mixDone : due ? T.mixDue(due) : T.mixNew))], startMix, { id: "mix" }) : null,
      button("side", [h("span", { class: "ico", html: icon("board") }),
        h("span", { class: "two" }, h("b", null, T.surf), h("small", null, T.plays(p.rw.games)))], () => go("surf"), { id: "surf" })));
}

export function map(root) {
  const { world, p } = app;
  const state = worldState(p, world);
  const level = world.levels[app.level];
  const isLast = app.level === world.levels.length - 1;
  const places = isLast ? [...level.islands, world.finale] : level.islands;
  const target = nextStation(p, world, app.level);
  let stage = null;
  let left = false;

  const travel = async (st) => {
    sound.tap();
    if (stage) {
      root.classList.add("travelling");
      await stage.travel(st.id);
      if (left) return;
    }
    startStation(st);
  };

  const buttons = places.map((st) => islandButton(st, target, travel));
  const scene = h("div", { class: `scene${isLast ? " with-finale" : ""}` },
    picture(stillOf(level), "scene-still blur"), picture(stillOf(level), "scene-still sharp"),
    h("div", { class: "islands" }, buttons));
  buttons[places.indexOf(target)]?.prepend(picture(KROKO_STILL, "island-kroko"));

  const onAnchors = (anchors) => { if (!left) placeLabels(scene, buttons, anchors); };

  // Until the 3D stage takes over, and wherever it is missing, the labels follow the islands in the still image.
  const settle = async () => {
    const anchors = await islandPlaces(scene, level, places);
    if (anchors && !stage) onAnchors(anchors);
  };
  const resize = new ResizeObserver(settle);
  resize.observe(scene);

  root.append(
    header(), subjectTabs(),
    h("main", { class: "map" },
      h("div", { class: "place" },
        h("button", { type: "button", class: "world-pick", id: "worlds", onclick: () => go("worlds"), "aria-label": T.changeWorld(world.no, world.name) },
          h("span", { class: "ico", html: icon(state.done ? "trophy" : "world") }),
          h("span", { class: "two" }, h("b", null, T.world(world.no)), h("small", null, world.name))),
        levelPath(world, state)),
      scene,
      panel(world, state, target)),
    footer());

  const release = mountStage(scene, (s) => {
    stage = s;
    s.setGear(p.gear);
    s.showMap({
      subject: app.subj,
      islands: level.islands.map((st) => ({ id: st.id, stars: p.st[st.id]?.stars | 0, gold: !!p.st[st.id]?.perfect })),
      current: target.id,
      finale: isLast ? { id: world.finale.id, done: state.finaleDone } : null,
      onAnchors,
    });
  });
  return () => {
    left = true;
    resize.disconnect();
    release();
  };
}
