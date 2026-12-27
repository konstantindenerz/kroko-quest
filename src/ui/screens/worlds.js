/** All worlds of the subject as compact cards. Works for one world and for many. */
import { h } from "../dom.js";
import { app, go, save, useWorld } from "../app.js";
import { backButton, footer, header } from "../parts.js";
import { icon } from "../icons.js";
import { sound } from "../sound.js";
import { subjectOf } from "../../core/catalog.js";
import { worldState } from "../../core/progress.js";
import { T } from "../text.de.js";

function worldCard(world) {
  const s = worldState(app.p, world);
  const here = world === app.world;
  const status = s.done ? T.worldDone : s.started ? T.worldLevel(s.current + 1, world.levels.length) : T.worldNew;
  return h("li", null,
    h("button", { type: "button", class: `world-card${s.done ? " done" : ""}${here ? " on" : ""}`, data: { world: world.id }, "aria-current": here ? "true" : null, onclick: () => {
      useWorld(world);
      save();
      sound.tap();
      go("map");
    } },
    h("span", { class: "world-badge", html: s.done ? icon("trophy") : "", "aria-hidden": "true" }, s.done ? null : String(world.no)),
    h("span", { class: "world-text" }, h("b", null, world.name), h("small", null, world.sub)),
    h("span", { class: "world-state" }, h("span", null, status), h("small", null, T.starsOf(s.stars, s.max)))));
}

export function worlds(root) {
  const subject = subjectOf(app.cat, app.subj);
  root.append(
    header(),
    h("main", { class: "page" },
      backButton(),
      h("h2", { class: "title", "data-focus": true }, T.worldsOf(subject.name)),
      h("ul", { class: "worlds" }, subject.worlds.map(worldCard))),
    footer());
}
