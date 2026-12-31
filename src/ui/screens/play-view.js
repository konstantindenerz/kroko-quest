/** The task view: Kroko on his island and the board beside or below him. */
import { $, h } from "../dom.js";
import { icon } from "../icons.js";
import { app, go } from "../app.js";
import { board, bubble } from "../parts.js";
import { isWide } from "../fit.js";
import { arrive, setBoard, show, world } from "../world.js";
import { counter, dispose, leave } from "../play.js";
import { bayOf } from "./map.js";
import { MIX_ID } from "../../core/catalog.js";
import { nextStation, subjectStars } from "../../core/progress.js";
import { fullscreenButton } from "../fullscreen.js";
import { T } from "../text.de.js";

export const roundTone = () => (["boss", "exam"].includes(app.G?.mode) ? "boss" : "idle");

/** Opens the task view, or resets it when it is already open, so that Kroko stays in place between rounds. */
export function mountPlay() {
  if (app.view !== "play") return go("play");
  $("#sheet").hidden = true;
  world.tone(roundTone());
  setStreak();
}

/** One small light per task on the frame of the board. */
export function setProgress() {
  const { G } = app;
  const share = G.total ? Math.min(G.i, G.total) / G.total : 0;
  const row = $("#progress");
  row.setAttribute("aria-valuenow", Math.round(share * 100));
  if (row.childElementCount !== G.total) row.replaceChildren(...Array.from({ length: G.total }, () => h("i")));
  [...row.children].forEach((bulb, i) => {
    // A card and the first question after it are never missed: only the question that counts can be.
    const missed = G.mode !== "exam" && G.queue[i] && !G.queue[i].role && G.wrong.some((w) => w.id === G.queue[i].id);
    bulb.className = i < G.i ? (missed ? "on miss" : "on") : i === G.i ? "now" : "";
  });
  $("#count").textContent = G.total ? counter() : "";
}

/** The streak grows brighter with every correct answer. */
export function setStreak() {
  const el = $("#streak");
  const n = app.G?.streak || 0;
  if (!el) return;
  el.classList.toggle("off", n < 2);
  el.style.setProperty("--heat-level", Math.min(1, n / 8));
  el.replaceChildren(h("span", { html: icon("flame") }), h("b", null, String(n)));
  el.setAttribute("aria-label", T.streak(n));
}

export function play(root) {
  const { G } = app;
  const figure = h("div", { class: "figure", id: "figure" });
  const progress = h("div", {
    class: "bulbs",
    id: "progress",
    role: "progressbar",
    "aria-label": T.progress,
    "aria-valuemin": 0,
    "aria-valuemax": 100,
  });
  const sign = board({
    exit: { to: leave },
    bar: [progress, h("span", { class: "count", id: "count" })],
    card: [
      h("article", { class: "card", id: "card" }),
      h("section", { class: "sheet", id: "sheet", hidden: true, "aria-live": "polite" }),
    ],
  });
  root.append(
    h(
      "header",
      { class: "hud" },
      h(
        "div",
        { class: "hud-items" },
        h("span", { class: "streak off", id: "streak", role: "img" }),
        h(
          "span",
          {
            class: "chip gold",
            id: "total",
            role: "img",
            "aria-label": T.starsTotal(subjectStars(app.cat, app.p, app.subj)),
          },
          h("span", { html: icon("star") }),
          String(subjectStars(app.cat, app.p, app.subj)),
        ),
        fullscreenButton(),
      ),
    ),
    figure,
    bubble(T.play.start),
    h("main", { class: "desk" }, sign),
  );
  setStreak();

  const { world: place, st } = G;
  const level = st.finale ? place.levels.length - 1 : (st.level ?? app.level);
  const island = st.id === MIX_ID ? nextStation(app.p, place, level).id : st.id;
  arrive(
    sign,
    show("play", {
      island,
      figure,
      face: () => (isWide() ? "right" : "down"),
      bay: level,
      map: bayOf(place, level, island),
    }),
    roundTone(),
  );
  return () => {
    setBoard(null);
    dispose();
  };
}
