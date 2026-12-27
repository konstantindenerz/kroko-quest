/** Gear: Kroko large in the scene, beside him his things as pictures. */
import { calm, h } from "../dom.js";
import { icon } from "../icons.js";
import { app, go, save } from "../app.js";
import { board, hud, mapButton } from "../parts.js";
import { sound } from "../sound.js";
import { arrive, setBoard, show, world } from "../world.js";
import { GEAR, unlockedGear } from "../../core/rewards.js";
import { gearProgress } from "../../core/gear.js";
import { nextStation } from "../../core/progress.js";
import { bayOf } from "./map.js";
import { isWide } from "../fit.js";
import { T } from "../text.de.js";

const BASE = import.meta.env.BASE_URL;
export const gearPicture = (id) =>
  h("img", {
    class: "gear-pic",
    src: `${BASE}img/gear-${id}.webp`,
    alt: "",
    width: 360,
    height: 360,
    draggable: "false",
  });

/**
 * The parts as pictures. A tap puts one on at once. Parts that are still locked can be tried on; that is never saved.
 * Returns the elements and end(), which gives him his own part back.
 */
function wardrobe() {
  const { p, cat } = app;
  const open = unlockedGear(cat, p);
  let trying = null;

  const line = h("b");
  const more = h("span");
  const status = h("p", { class: "gear-status", id: "gear-status", "aria-live": "polite" }, line, more);

  const items = GEAR.map(({ id }) => {
    const free = open.includes(id);
    const way = free ? null : gearProgress(cat, p, id);
    const state = h("small");
    const el = h(
      "button",
      {
        type: "button",
        class: `gear-item ${free ? "free" : "locked"}`,
        data: { gear: id },
        onclick: () => tap(id, free),
      },
      h(
        "span",
        { class: "gear-frame" },
        gearPicture(id),
        h("span", { class: "gear-mark", html: icon(free ? "check" : "lock") }),
      ),
      h(
        "b",
        null,
        h("span", { class: "full" }, T.gear[id].name),
        h("span", { class: "short" }, T.gear[id].short || T.gear[id].name),
      ),
      state,
      way ? h("span", { class: "gear-way", style: `--done: ${way.have / way.of}` }) : null,
    );
    return { id, free, way, el, state };
  });

  function tap(id, free) {
    sound.tap();
    if (free) {
      trying = null;
      p.gear = p.gear === id ? null : id;
      save();
    } else trying = trying === id ? null : id;
    world.gear(trying || p.gear);
    if (!calm() && (trying || p.gear)) world.mood(trying ? "wave" : "cheer");
    paint();
  }

  function paint() {
    const now = trying || p.gear;
    for (const { id, free, way, el, state } of items) {
      const on = id === now;
      el.classList.toggle("on", on);
      el.setAttribute("aria-pressed", String(on));
      const text = free ? (on ? T.gearOn : T.gearOff) : T.gearCount(way);
      state.replaceChildren(
        h("span", { class: "full" }, text),
        h("span", { class: "short" }, free ? text : T.gearCountShort(way)),
      );
      el.setAttribute("aria-label", [T.gear[id].name, free ? "" : T.gearLocked, text].filter(Boolean).join(", "));
    }
    status.classList.toggle("trying", !!trying);
    line.textContent = trying ? T.gearTrying(T.gear[trying].name) : now ? T.gearWears(T.gear[now].name) : T.gearPick;
    more.textContent = trying ? T.gearHow[items.find((x) => x.id === trying).way.unit] : now ? T.gearAgain : "";
    // The still picture cannot change clothes, so the part lies beside him
    document.querySelector("#figure .gear-pic")?.remove();
    if (now && !world.ready) document.querySelector("#figure")?.append(gearPicture(now));
  }

  const list = h(
    "ul",
    {
      class: "gear",
      id: "gear",
      onkeydown: (e) => {
        const at = items.findIndex((x) => x.el === document.activeElement);
        const columns = items.filter((x) => x.el.offsetTop === items[0].el.offsetTop).length;
        const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns }[e.key];
        if (at < 0 || !step) return;
        e.preventDefault();
        items[at + step]?.el.focus();
      },
    },
    items.map((x) => h("li", null, x.el)),
  );
  paint();
  return {
    status,
    list,
    paint,
    end: () => {
      if (trying) world.gear(p.gear);
    },
  };
}

/** Shows Kroko on his current island beside a board. Also used by the start of the surf game. */
export function beside(root, sign, tone, land = false) {
  const figure = h("div", { class: "figure", id: "figure" });
  root.append(figure, h("main", { class: "desk" }, sign));
  const island = nextStation(app.p, app.world, app.level).id;
  arrive(
    sign,
    show("play", {
      land,
      island,
      figure,
      face: () => (isWide() ? "right" : "down"),
      bay: app.level,
      map: bayOf(app.world, app.level, island),
    }),
    tone,
  );
  return () => setBoard(null);
}

export function gear(root, { from = "surf" } = {}) {
  root.append(hud());
  const w = wardrobe();
  const leave = beside(
    root,
    board({
      title: T.screen.gear,
      exit: from === "map" ? {} : { label: T.surf, to: () => go("surf") },
      card: h(
        "article",
        { class: "card" },
        w.status,
        w.list,
        from === "map" ? null : h("div", { class: "row centre" }, mapButton()),
      ),
    }),
    undefined,
    true,
  );
  w.paint();
  return () => {
    w.end();
    leave();
  };
}
