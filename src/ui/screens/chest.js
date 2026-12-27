/** A cleared level: open the chest, celebrate, receive plays and gear. */
import { $, announce, calm, focusSoon, h, replay } from "../dom.js";
import { icon } from "../icons.js";
import { app, go, home, save, useWorld } from "../app.js";
import { button, withIcon } from "../parts.js";
import { sparks } from "../effects.js";
import { sound } from "../sound.js";
import { mountStage } from "../stage-view.js";
import { worldState } from "../../core/progress.js";
import { openChest, unlockedGear } from "../../core/rewards.js";
import { picture } from "./map.js";
import { T } from "../text.de.js";

const CHEST = `<svg class="chest" viewBox="0 0 120 104" aria-hidden="true">
  <g class="chest-light"><path d="M20 50L2 4h30zM60 46L46 0h28zM100 50L88 4h30z"/></g>
  <path class="chest-body" d="M14 52h92v38a8 8 0 0 1-8 8H22a8 8 0 0 1-8-8z"/><path class="chest-band" d="M28 52v46M92 52v46M14 62h92"/>
  <g class="chest-lid"><path class="chest-body" d="M14 52V40a20 20 0 0 1 20-20h52a20 20 0 0 1 20 20v12z"/><path class="chest-band" d="M28 21v31M92 21v31M14 50h92"/><rect class="chest-lock" x="51" y="42" width="18" height="20" rx="4"/></g></svg>`;

export function chest(root, { level }) {
  const { p, cat } = app;
  const world = app.world;
  const box = h("div", { class: "chest-box", html: CHEST });
  const slot = h("div", { class: "celebration" }, picture(`${import.meta.env.BASE_URL}img/reward.webp`, "scene-still"));
  const title = h("h2", { class: "title", "data-focus": true }, T.levelCleared(level.no));
  const body = h("div", { class: "chest-text", "aria-live": "polite" }, h("p", null, T.chestWaiting));
  const actions = h("div", { class: "row centre" });
  let stage = null;

  const open = () => {
    const before = unlockedGear(cat, p);
    const games = openChest(p, level);
    const fresh = unlockedGear(cat, p).filter((id) => !before.includes(id));
    if (fresh[0]) p.gear = fresh[0];
    save();
    box.classList.add("open");
    sound.win();
    sound.gold();
    sparks(box, 44, ["var(--gold)", "var(--act)", "var(--heat)", "var(--gold)"]);
    stage?.setGear(p.gear);
    stage?.celebrate("level");
    body.replaceChildren(
      games ? h("p", { class: "gift" }, h("span", { html: icon("board") }), T.gift(games)) : "",
      ...fresh.map((id) => h("p", { class: "gift" }, h("span", { html: icon("gear") }), T.newGear(T.gear[id].name))));
    const next = level.index + 1 < world.levels.length;
    const main = next
      ? button("primary", withIcon("play", T.nextLevel(level.no + 1)), () => { app.level = level.index + 1; home(); }, { id: "onward" })
      : button("primary", withIcon("trophy", T.toFinale), () => { app.level = level.index; home(); }, { id: "onward" });
    actions.replaceChildren(main, button("", withIcon("board", T.playSurf), () => go("surf"), { id: "to-surf" }));
    focusSoon(main);
    announce(body.innerText);
  };

  actions.append(button("primary big gold", withIcon("chest", T.openChest), open, { id: "open" }));
  root.append(slot, h("main", { class: "reward" }, title, box, body, actions));
  if (!calm()) replay(box, "land");
  return mountStage(slot, (s) => { stage = s; s.setGear(p.gear); s.showPlay({ rect: { x: 0, y: 0, width: slot.clientWidth, height: slot.clientHeight } }); });
}

/** The whole world is cleared: trophy and fireworks. */
export function trophy(root, { world }) {
  const s = worldState(app.p, world);
  const slot = h("div", { class: "celebration" }, picture(`${import.meta.env.BASE_URL}img/reward.webp`, "scene-still"));
  const others = app.cat.subjects.find((x) => x.id === world.subj).worlds;
  const next = others[others.indexOf(world) + 1];
  root.append(slot, h("main", { class: "reward" },
    h("h2", { class: "title", "data-focus": true }, T.worldCleared(world.name)),
    h("div", { class: "trophy land", html: icon("trophy"), id: "trophy" }),
    h("p", null, T.worldClearedText(s.stars, s.max)),
    h("div", { class: "row centre" },
      next ? button("primary", withIcon("play", T.nextWorld), () => { useWorld(next); save(); go("map"); }, { id: "onward" })
        : button("primary", T.toMap, () => go("map"), { id: "onward" }),
      button("", withIcon("gear", T.gearTitle), () => go("surf")))));
  sound.win();
  sound.gold();
  setTimeout(() => sparks($("#trophy"), 50, ["var(--gold)", "var(--act)", "var(--info)", "var(--heat)"]), 200);
  return mountStage(slot, (stage) => { stage.setGear(app.p.gear); stage.celebrate("world"); });
}
