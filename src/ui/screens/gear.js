/** Gear: Kroko large in the scene, every item is put on at once. */
import { h } from "../dom.js";
import { icon } from "../icons.js";
import { app, go, save } from "../app.js";
import { backButton, board, hud } from "../parts.js";
import { sound } from "../sound.js";
import { arrive, setBoard, show, world } from "../world.js";
import { GEAR, unlockedGear } from "../../core/rewards.js";
import { nextStation } from "../../core/progress.js";
import { bayOf } from "./map.js";
import { isWide } from "./play-view.js";
import { T } from "../text.de.js";

function picker() {
  const open = unlockedGear(app.cat, app.p);
  const list = h("ul", { class: "gear", id: "gear" }, GEAR.map(({ id }) => {
    const free = open.includes(id);
    const on = app.p.gear === id;
    return h("li", null, h("button", { type: "button", class: "gear-item", data: { gear: id }, disabled: !free, "aria-pressed": free ? String(on) : null, onclick: () => {
      app.p.gear = on ? null : id;
      save();
      sound.tap();
      world.gear(app.p.gear);
      if (app.p.gear) world.mood("cheer");
      list.replaceWith(picker());
      document.querySelector(`[data-gear="${id}"]`)?.focus();
    } }, h("b", null, T.gear[id].name), h("small", null, !free ? T.gear[id].how : on ? T.gearOn : T.gearOff)));
  }));
  return list;
}

/** Shows Kroko on his current island beside a board. Also used by the start of the surf game. */
export function beside(root, sign, tone, land = false) {
  const figure = h("div", { class: "figure", id: "figure" });
  root.append(figure, h("main", { class: "desk" }, sign));
  const island = nextStation(app.p, app.world, app.level).id;
  arrive(sign, show("play", { land, island, figure, face: isWide() ? "right" : "down", bay: app.level, map: bayOf(app.world, app.level, island) }), tone);
  return () => setBoard(null);
}

export function gear(root, { from = "surf" } = {}) {
  root.append(hud({ back: from === "map" ? backButton() : backButton(T.surf, () => go("surf")) }));
  return beside(root, board({ card: h("article", { class: "card" },
    h("h2", { class: "question", "data-focus": true }, T.gearTitle), h("p", { class: "hint" }, T.gearLead), picker()) }), undefined, true);
}
