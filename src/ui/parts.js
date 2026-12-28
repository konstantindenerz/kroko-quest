/** Building blocks shared by all views: buttons, head-up display, the board, Kroko's speech bubble. */
import { $, calm, h, replay } from "./dom.js";
import { icon } from "./icons.js";
import { app, go, save } from "./app.js";
import { setMuted, sound } from "./sound.js";
import { world } from "./world.js";
import { fullscreenButton } from "./fullscreen.js";
import { wordmark } from "./wordmark.js";
import { subjectStars } from "../core/progress.js";
import { T } from "./text.de.js";

export const button = (cls, content, onclick, props = {}) =>
  h("button", { type: "button", class: `btn ${cls}`, onclick, ...props }, content);

export const withIcon = (name, text) => [h("span", { class: "ico", html: icon(name) }), h("span", null, text)];

/** Round game button. small: short caption below, badge: number at the edge. */
export const round = (name, label, onclick, { caption = "", badge = "", cls = "", ...props } = {}) =>
  h(
    "button",
    { type: "button", class: `round ${cls}`, "aria-label": label, onclick, ...props },
    h(
      "span",
      { class: "round-disc" },
      h("span", { html: icon(name) }),
      badge === "" ? null : h("i", { class: "badge" }, String(badge)),
    ),
    caption ? h("span", { class: "round-text" }, caption) : null,
  );

/** Three stars, the earned ones filled. Read out as one label. */
export const starRow = (n, { gold = false } = {}) =>
  h(
    "span",
    { class: `stars${gold ? " gold" : ""}`, role: "img", "aria-label": T.starsOf3(n) },
    [1, 2, 3].map((i) => h("i", { class: i <= n ? "on" : "", html: icon("star") })),
  );

function soundButton() {
  const btn = h("button", {
    type: "button",
    class: "chip icon-only",
    id: "sound",
    "aria-label": T.sound,
    onclick: () => {
      app.p.mute = !app.p.mute;
      setMuted(app.p.mute);
      save();
      draw();
      sound.tap();
    },
  });
  const draw = () => {
    btn.innerHTML = `${icon(app.p.mute ? "mute" : "sound")}<span class="menu-word" aria-hidden="true">${
      app.p.mute ? T.soundOff : T.soundOn
    }</span>`;
    btn.setAttribute("aria-pressed", String(!app.p.mute));
  };
  draw();
  return btn;
}

const shown = { p: null, subj: null, stars: 0 };

/** New stars are counted up one by one, each with a small jump. */
function countUp(el, from, to) {
  el.textContent = String(from);
  let n = from;
  const step = () => {
    if (!el.isConnected || n >= to) return;
    el.textContent = String(++n);
    replay(el, "bump");
    setTimeout(step, 170);
  };
  setTimeout(step, 700);
}

/**
 * Head-up display: lettering or a way back on the left, stars, sound and profile as one group on the right.
 * menu: narrow windows keep sound, full screen and profile behind one button; the popups of the screen open it.
 */
export function hud({ back = null, flicker = false, extra = null, menu = null } = {}) {
  const { p, cat } = app;
  const stars = subjectStars(cat, p, app.subj);
  const gained = shown.p === p.name && shown.subj === app.subj ? stars - shown.stars : 0;
  Object.assign(shown, { p: p.name, subj: app.subj, stars });
  const total = h("span", { class: "total-no" }, String(stars));
  if (gained > 0 && !calm()) countUp(total, stars - gained, stars);
  const more = [
    soundButton(),
    fullscreenButton(),
    h(
      "button",
      {
        type: "button",
        class: "chip who",
        id: "who",
        onclick: () => go("profiles"),
        "aria-label": T.profileOf(p.name),
      },
      h("span", { html: icon("user") }),
      h("span", { class: "who-name" }, p.name),
    ),
  ];
  let rest = more;
  if (menu) {
    const panel = h("div", { class: "me-panel", id: "me-panel" }, more);
    const open = h("button", {
      type: "button",
      class: "me",
      id: "me",
      "aria-label": T.me,
      "aria-controls": "me-panel",
      html: icon("user"),
    });
    menu.add(open, panel);
    rest = [open, panel];
  }
  return h(
    "header",
    { class: "hud" },
    back || h("h1", { class: "brand" }, wordmark({ size: "small", flicker })),
    h(
      "div",
      { class: "hud-items" },
      extra,
      h(
        "span",
        { class: "chip gold", id: "total", role: "img", "aria-label": T.starsTotal(stars) },
        h("span", { html: icon("star") }),
        total,
      ),
      rest,
    ),
  );
}

export const legal = () =>
  h(
    "nav",
    { class: "legal", "aria-label": T.legal },
    h("a", { href: "./impressum.html" }, T.imprint),
    h("a", { href: "./datenschutz.html" }, T.privacy),
  );

/** The way out, always with the name of the place it leads to. */
export const backButton = (label = T.map, onclick = () => go("map"), cls = "chip back") => {
  app.exit = onclick;
  return h(
    "button",
    { type: "button", class: cls, id: "back", onclick },
    h("span", { html: icon("back") }),
    h("span", { class: "back-label" }, label),
  );
};

/** Quiet second way to the map at the end of a menu. */
export const mapButton = () => button("quiet small", withIcon("island", T.toMap), () => go("map"), { id: "to-map" });

/**
 * The board: a dark frame with a neon tube and a bright card inside. The tube is drawn by the 3D scene;
 * without it the same frame comes from CSS. The way out sits at the upper left of the frame on every board.
 * exit: { label, to }, by default the map.
 */
export const board = ({ id = "board", cls = "", bar = null, title = "", exit = {}, card }) =>
  h(
    "section",
    { class: `board ${cls}${title ? " titled" : ""}`, id },
    h(
      "div",
      { class: "board-head" },
      exit ? backButton(exit.label, exit.to, "exit") : null,
      h("h2", { class: "board-title", tabindex: "-1", "data-focus": !!title }, title ? h("span", null, title) : null),
      bar ? h("div", { class: "board-bar" }, bar) : null,
    ),
    h("div", { class: "board-body" }, card),
  );

/** Lettering that sits in the tube at the top of the board. Without a title the bar of the round stands there. */
export function setTitle(text, sub = "") {
  const el = $("#board .board-title");
  if (!el) return;
  el.replaceChildren(...(text ? [h("span", null, text)] : []), ...(text && sub ? [h("small", null, sub)] : []));
  el.closest(".board").classList.toggle("titled", !!text);
}

/** Changes the content of a board and lets it grow or shrink to the new height. */
export function morph(el, change) {
  const before = el.offsetHeight;
  change();
  const after = el.offsetHeight;
  if (calm() || !before || Math.abs(after - before) < 3 || el.classList.contains("arriving")) return;
  el.animate([{ height: `${before}px` }, { height: `${after}px` }], {
    duration: 260,
    easing: "cubic-bezier(.2,.8,.2,1)",
  });
}

/**
 * Kroko's words. The bubble follows his head but stays in the open scene: never over the board, the head-up display or
 * the edge. It sits above him or beside him, breaks into short lines when it must, and is left out where nothing fits.
 */
export function bubble(text) {
  const el = h("p", { class: "bubble", id: "bubble", "aria-live": "polite" }, text);
  let last = null,
    held = null;
  const place = (at) => {
    last = at;
    if (!el.isConnected || !at) return;
    const box = (sel) => {
      const r = $(sel)?.getBoundingClientRect();
      return r?.width ? r : null;
    };
    const board = box("#board:not(.away)");
    const kroko = box("#figure");
    const beside = board && board.left > innerWidth * 0.25;
    const area = {
      left: 8,
      right: beside ? board.left - 14 : innerWidth - 8,
      top: (box(".top") || box(".hud-items"))?.bottom + 4 || 8,
      bottom: board && !beside ? board.top - 10 : box(".deck")?.top || innerHeight,
    };
    const gap = kroko && !beside ? kroko.right + 6 : at.x + Math.max(40, at.height * 0.3);
    // The side it already has comes first, so that it does not jump to and fro while he bobs on the waves
    const spots = (kroko && !beside ? ["right", "top"] : ["top", "right", "left"]).sort(
      (a, b) => (b === held?.side) - (a === held?.side),
    );
    // On the map the names of the islands stay free
    const signs = [...document.querySelectorAll(".island.lit")].map((s) => s.getBoundingClientRect());
    const free = (x, y, w, tall) =>
      x >= area.left - 1 &&
      x + w <= area.right + 1 &&
      y >= area.top - 1 &&
      y + tall <= area.bottom + 1 &&
      !signs.some((s) => x < s.right && x + w > s.left && y < s.bottom && y + tall > s.top);
    let found = null;
    for (const side of spots) {
      const room =
        side === "top"
          ? area.right - area.left
          : side === "right"
            ? area.right - gap
            : at.x - Math.max(40, at.height * 0.3) - area.left;
      if (room < 84) continue;
      el.style.maxWidth = `${Math.floor(Math.min(room, 272))}px`;
      const w = el.offsetWidth,
        tall = el.offsetHeight;
      const x = side === "top" ? at.x - w / 2 : side === "right" ? gap : at.x - Math.max(40, at.height * 0.3) - w;
      const y = side === "top" ? at.y - tall - 14 : Math.max(area.top, Math.min(at.y - 4, area.bottom - tall));
      const left = Math.max(area.left, Math.min(area.right - w, x));
      if (w > room + 1 || !free(left, y, w, tall)) continue;
      found = { side, w, x: left, y };
      break;
    }
    // Nothing fits for a moment: the last good place stays, as long as it is free
    if (!found && held && at.still) {
      el.style.maxWidth = held.max;
      if (free(held.x, held.y, el.offsetWidth, el.offsetHeight)) found = held;
    }
    held = found && { ...found, max: el.style.maxWidth };
    el.classList.toggle("nowhere", !found);
    el.classList.toggle("moving", !at.still);
    if (!found) return;
    el.dataset.side = found.side;
    el.style.setProperty("--tail", `${Math.round(Math.max(18, Math.min(found.w - 18, at.x - found.x)))}px`);
    el.style.transform = `translate(${Math.round(found.x)}px, ${Math.round(found.y)}px)`;
  };
  world.onHead(place);
  requestAnimationFrame(() => place(last));
  el.refresh = () => place(last);
  /** Is this point on Kroko? */
  el.hits = (x, y) =>
    !!last &&
    Math.abs(x - last.x) < Math.max(26, last.height * 0.45) &&
    y > last.y - 12 &&
    y < last.y + last.height + 16;
  return el;
}

export function say(text) {
  const el = $("#bubble");
  if (!el) return;
  el.textContent = text;
  el.refresh?.();
  replay(el, "pop");
}

/** Warning when the state cannot be saved, with the way out. */
export function storageNotice(openProfiles) {
  if (!app.blocked) return null;
  const text = { off: T.storageOff, full: T.storageFull, broken: T.storageBroken }[app.blocked];
  return h(
    "div",
    { class: "notice", role: "alert" },
    h("p", null, text),
    app.blocked === "broken" && openProfiles ? button("small", T.storageRescue, openProfiles) : null,
  );
}

/** Question inside the page instead of confirm(). Resolves to true or false. */
export function ask({ title, text, yes, no = T.cancel, danger = false }) {
  return new Promise((resolve) => {
    const dialog = h(
      "dialog",
      { class: "ask", "aria-labelledby": "ask-title" },
      h(
        "div",
        { class: "card" },
        h("h2", { id: "ask-title", class: "question" }, title),
        h("p", { class: "hint" }, text),
        h(
          "div",
          { class: "row centre" },
          button("quiet", no, () => dialog.close("no"), { id: "ask-no" }),
          button(danger ? "danger" : "primary", yes, () => dialog.close("yes"), { id: "ask-yes" }),
        ),
      ),
    );
    dialog.addEventListener("close", () => {
      dialog.remove();
      resolve(dialog.returnValue === "yes");
    });
    document.body.append(dialog);
    dialog.showModal();
  });
}
