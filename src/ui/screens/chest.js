/** A cleared level or world: chest, celebration, plays and new gear. */
import { announce, calm, focusSoon, h } from "../dom.js";
import { icon } from "../icons.js";
import { app, go, home, save, useWorld } from "../app.js";
import { board, button, withIcon } from "../parts.js";
import { sound } from "../sound.js";
import { arrive, setBoard, show, world as scene } from "../world.js";
import { gearPicture } from "./gear.js";
import { bayOf } from "./map.js";
import { nextStation, worldState } from "../../core/progress.js";
import { openChest, unlockedGear } from "../../core/rewards.js";
import { T } from "../text.de.js";

const here = (world, level) => ({ bay: level, map: bayOf(world, level, nextStation(app.p, world, level).id) });

/** The board makes room for the show and comes back after some seconds, or with a tap. */
function giveWay(sign, ms) {
  if (calm() || !scene.ready) return () => {};
  sign.classList.add("away");
  let over = false;
  const back = () => {
    if (over) return;
    over = true;
    clearTimeout(timer);
    removeEventListener("pointerdown", back, true);
    removeEventListener("keydown", back, true);
    if (!sign.isConnected) return;
    sign.classList.remove("away");
    sign.classList.add("rise");
  };
  const timer = setTimeout(back, ms);
  setTimeout(() => {
    if (!over) {
      addEventListener("pointerdown", back, true);
      addEventListener("keydown", back, true);
    }
  }, 300);
  return back;
}

export function chest(root, { level }) {
  const { p, cat, world } = app;
  const body = h("div", { class: "gifts", "aria-live": "polite" }, h("p", { class: "hint" }, T.chestWaiting));
  const actions = h("div", { class: "row centre" });
  const figure = h("div", { class: "figure", id: "figure" });
  const sign = board({
    cls: "low",
    exit: { to: home },
    card: h(
      "article",
      { class: "card" },
      h("h2", { class: "question", "data-focus": true }, T.levelCleared(level.no)),
      body,
      actions,
    ),
  });
  let back = () => {};

  const open = () => {
    const before = unlockedGear(cat, p);
    const games = openChest(p, level);
    const fresh = unlockedGear(cat, p).filter((id) => !before.includes(id));
    if (fresh[0]) p.gear = fresh[0];
    save();
    sound.win();
    sound.gold();
    scene.gear(p.gear);
    show("party", { kind: "level", figure, ...here(world, level.index) });
    body.replaceChildren(
      games ? h("p", { class: "gift" }, h("span", { html: icon("board") }), T.gift(games)) : "",
      ...fresh.map((id) => h("p", { class: "gift" }, gearPicture(id), T.newGear(T.gear[id].name))),
    );
    const next = level.index + 1 < world.levels.length;
    const main = next
      ? button(
          "primary",
          withIcon("play", T.nextLevel(level.no + 1)),
          () => {
            app.level = level.index + 1;
            home();
          },
          { id: "onward" },
        )
      : button(
          "primary",
          withIcon("trophy", T.toFinale),
          () => {
            app.level = level.index;
            home();
          },
          { id: "onward" },
        );
    actions.replaceChildren(
      main,
      button("quiet", withIcon("board", T.playSurf), () => go("surf"), { id: "to-surf" }),
    );
    scene.tone("gold");
    back = giveWay(sign, 6200);
    focusSoon(main);
    announce(body.innerText);
  };

  actions.append(button("primary big gold", withIcon("chest", T.openChest), open, { id: "open" }));
  root.append(figure, h("main", { class: "desk" }, sign));
  arrive(sign, show("chest", { figure, ...here(world, level.index) }), "gold");
  return () => {
    back();
    setBoard(null);
  };
}

/** The whole world is cleared: a ride along the skyline, trophy and fireworks. */
export function trophy(root, { world }) {
  const s = worldState(app.p, world);
  const others = app.cat.subjects.find((x) => x.id === world.subj).worlds;
  const next = others[others.indexOf(world) + 1];
  const figure = h("div", { class: "figure", id: "figure" });
  const main = next
    ? button(
        "primary",
        withIcon("play", T.nextWorld),
        () => {
          useWorld(next);
          save();
          go("map");
        },
        { id: "onward" },
      )
    : button("primary", T.toMap, () => go("map"), { id: "onward" });
  const sign = board({
    cls: "low",
    card: h(
      "article",
      { class: "card" },
      h("h2", { class: "question", "data-focus": true }, T.worldCleared(world.name)),
      h("p", { class: "hint", id: "trophy" }, T.worldClearedText(s.stars, s.max)),
      h(
        "div",
        { class: "row centre" },
        main,
        button("quiet", withIcon("gear", T.gearTitle), () => go("gear", { from: "map" }), { id: "to-gear" }),
      ),
    ),
  });
  root.append(figure, h("main", { class: "desk" }, sign));
  sound.win();
  sound.gold();
  show("party", { kind: "world", figure, ...here(world, world.levels.length - 1) });
  setBoard(sign, "gold");
  const back = giveWay(sign, 9800);
  return () => {
    back();
    setBoard(null);
  };
}
