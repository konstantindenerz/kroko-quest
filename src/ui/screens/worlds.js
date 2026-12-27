/** World selection: the archipelagos on the open sea. The chosen one turns to the front, choosing it flies there. */
import { h } from "../dom.js";
import { icon } from "../icons.js";
import { app, go, save, useSubject, useWorld } from "../app.js";
import { backButton, button, hud, mapButton } from "../parts.js";
import { sound } from "../sound.js";
import { ring, setBoard, show, world as scene } from "../world.js";
import { worldState } from "../../core/progress.js";
import { themeOf } from "../../core/themes.js";
import { T } from "../text.de.js";

/** All worlds of all subjects. A subject with a single world gets a dark outline that promises nothing but "soon". */
const fleet = () =>
  app.cat.subjects.flatMap((s) => [
    ...s.worlds.map((w) => ({ id: w.id, world: w, subject: s, theme: themeOf(w), state: worldState(app.p, w) })),
    ...(s.worlds.length < 2 ? [{ id: `${s.id}-soon`, subject: s, soon: true }] : []),
  ]);

function sign(x, choose) {
  if (x.soon)
    return h(
      "button",
      {
        type: "button",
        class: "world-sign soon",
        data: { world: x.id },
        "aria-label": T.soonLabel(x.subject.name),
        onclick: () => choose(x),
      },
      h("small", null, x.subject.name),
      h("b", null, T.soon),
    );
  const { state: s, world: w } = x;
  const status = s.done ? T.worldDone : s.started ? T.worldLevel(s.current + 1, w.levels.length) : T.worldNew;
  const place = T.worldPlace(x.subject.name, w.no);
  return h(
    "button",
    {
      type: "button",
      class: `world-sign${s.done ? " done" : ""}`,
      data: { world: w.id },
      style: `--neon: var(--neon-${x.theme.neon[1]})`,
      "aria-label": T.worldSign(place, w.name, status, T.starsOf(s.stars, s.max)),
      onclick: () => choose(x),
    },
    h("small", null, place),
    h("b", null, w.name),
    h(
      "span",
      { class: "world-facts" },
      s.done ? h("span", { class: "cup", html: icon("trophy") }) : null,
      h("span", { class: "gold-text", html: icon("star") }),
      `${s.stars}/${s.max}`,
      h("span", null, `· ${status}`),
    ),
  );
}

export function worlds(root) {
  const list = fleet();
  let at = Math.max(
    0,
    list.findIndex((x) => x.world === app.world),
  );
  let gone = false;

  const enter = () => {
    const x = list[at];
    if (x.soon) return;
    if (x.world !== app.world) {
      if (x.subject.id !== app.subj) useSubject(x.subject.id);
      useWorld(x.world);
      save();
    }
    sound.tap();
    go("map");
  };
  const pick = (i) => {
    at = (i + list.length) % list.length;
    sound.tap();
    scene.turn(list[at].id);
    if (!scene.ready) place(ring(list, list[at].id));
    draw();
  };
  const choose = (x) => {
    if (list[at] === x) enter();
    else pick(list.indexOf(x));
  };

  const signs = list.map((x) => sign(x, choose));
  const main = button("primary big", T.enterWorld, enter, { id: "enter" });
  const arrow = (d, label) =>
    h("button", {
      type: "button",
      class: "arrow large",
      id: d < 0 ? "prev" : "following",
      "aria-label": label,
      html: icon(d < 0 ? "left" : "right"),
      onclick: () => pick(at + d),
    });
  const deck = h(
    "div",
    { class: "deck" },
    h("div", { class: "deck-row" }, arrow(-1, T.prevWorld), main, arrow(1, T.followingWorld)),
    h("div", { class: "deck-row" }, mapButton()),
  );
  const sea = h("main", { class: "islands" }, h("h2", { class: "sr-only", "data-focus": true }, T.pickWorld), signs);
  root.append(hud({ back: backButton() }), sea, deck);

  const draw = () => {
    signs.forEach((el, i) => {
      el.setAttribute("aria-current", String(i === at));
    });
    main.disabled = !!list[at].soon;
    main.textContent = list[at].soon ? T.soon : T.enterWorld;
  };
  const place = (marks) => {
    if (gone) return;
    list.forEach((x, i) => {
      const a = marks.find((m) => m.id === x.id);
      const el = signs[i];
      el.classList.toggle("lit", !!a?.visible);
      el.classList.toggle("near", !!a?.chosen);
      if (!a) return;
      const half = el.offsetWidth / 2;
      const y = Math.min(a.y, deck.offsetTop - el.offsetHeight - 8);
      el.style.transform = `translate(${Math.round(a.chosen ? Math.max(half + 8, Math.min(innerWidth - half - 8, a.x)) : a.x)}px, ${Math.round(y)}px) translateX(-50%) scale(${0.72 + 0.28 * a.near})`;
    });
  };
  draw();
  setBoard(null);
  show("worlds", {
    worlds: list.map(({ id, theme, state, soon }) => ({ id, theme, soon, done: !!state?.done })),
    current: list[at].id,
    bay: app.level,
    inset: { top: 60, bottom: Math.round(root.offsetHeight - deck.offsetTop + 70) },
    onAnchors: place,
  });

  let from = null;
  const down = (e) => {
    from = e.target.closest(".deck, .hud") ? null : e.clientX;
  };
  const up = (e) => {
    if (from == null) return;
    const dx = e.clientX - from;
    from = null;
    if (Math.abs(dx) < 50) return;
    root.addEventListener(
      "click",
      (c) => {
        c.stopPropagation();
        c.preventDefault();
      },
      { capture: true, once: true },
    );
    setTimeout(() => pick(at - Math.sign(dx)));
  };
  const keys = (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      pick(at + (e.key === "ArrowLeft" ? -1 : 1));
    }
  };
  root.addEventListener("pointerdown", down);
  root.addEventListener("pointerup", up);
  addEventListener("keydown", keys);
  return () => {
    gone = true;
    removeEventListener("keydown", keys);
  };
}
