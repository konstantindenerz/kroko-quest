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
  h("button", { type: "button", class: `round ${cls}`, "aria-label": label, onclick, ...props },
    h("span", { class: "round-disc" }, h("span", { html: icon(name) }), badge === "" ? null : h("i", { class: "badge" }, String(badge))),
    caption ? h("span", { class: "round-text" }, caption) : null);

/** Three stars, the earned ones filled. Read out as one label. */
export const starRow = (n, { gold = false } = {}) =>
  h("span", { class: `stars${gold ? " gold" : ""}`, role: "img", "aria-label": T.starsOf3(n) },
    [1, 2, 3].map((i) => h("i", { class: i <= n ? "on" : "", html: icon("star") })));

function soundButton() {
  const btn = h("button", { type: "button", class: "chip icon-only", id: "sound", "aria-label": T.sound, onclick: () => {
    app.p.mute = !app.p.mute;
    setMuted(app.p.mute);
    save();
    draw();
    sound.tap();
  } });
  const draw = () => {
    btn.innerHTML = icon(app.p.mute ? "mute" : "sound");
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

/** Head-up display: lettering or a way back on the left, stars, sound and profile as one group on the right. */
export function hud({ back = null, flicker = false, extra = null } = {}) {
  const { p, cat } = app;
  const stars = subjectStars(cat, p, app.subj);
  const gained = shown.p === p.name && shown.subj === app.subj ? stars - shown.stars : 0;
  Object.assign(shown, { p: p.name, subj: app.subj, stars });
  const total = h("span", { class: "total-no" }, String(stars));
  if (gained > 0 && !calm()) countUp(total, stars - gained, stars);
  return h("header", { class: "hud" },
    back || h("h1", { class: "brand" }, wordmark({ size: "small", flicker })),
    h("div", { class: "hud-items" }, extra,
      h("span", { class: "chip gold", id: "total", role: "img", "aria-label": T.starsTotal(stars) }, h("span", { html: icon("star") }), total),
      soundButton(), fullscreenButton(),
      h("button", { type: "button", class: "chip who", id: "who", onclick: () => go("profiles"), "aria-label": T.profileOf(p.name) },
        h("span", { html: icon("user") }), h("span", { class: "who-name" }, p.name))));
}

export { soundButton };

export const legal = () => h("nav", { class: "legal", "aria-label": T.legal },
  h("a", { href: "../legal-disclosure/" }, T.imprint), h("a", { href: "../privacy-policy/" }, T.privacy));

export const backButton = (label = T.map, onclick = () => go("map")) =>
  h("button", { type: "button", class: "chip back", id: "back", onclick }, h("span", { html: icon("back") }), h("span", { class: "back-label" }, label));

/**
 * The board: a dark frame with a neon tube and a bright card inside. The tube is drawn by the 3D scene;
 * without it the same frame comes from CSS. Only the card scrolls.
 */
export const board = ({ id = "board", cls = "", bar = null, card }) =>
  h("section", { class: `board ${cls}`, id }, bar ? h("div", { class: "board-bar" }, bar) : null, h("div", { class: "board-body" }, card));

/** Changes the content of a board and lets it grow or shrink to the new height. */
export function morph(el, change) {
  const before = el.offsetHeight;
  change();
  const after = el.offsetHeight;
  if (calm() || !before || Math.abs(after - before) < 3 || el.classList.contains("arriving")) return;
  el.animate([{ height: `${before}px` }, { height: `${after}px` }], { duration: 260, easing: "cubic-bezier(.2,.8,.2,1)" });
}

/** Kroko's words. The bubble follows his head in the scene. beside: at his right side, otherwise above him. */
export function bubble(text, { beside = () => false, top = 60 } = {}) {
  const el = h("p", { class: "bubble", id: "bubble", "aria-live": "polite" }, text);
  let last = null;
  const place = (at) => {
    last = at;
    if (!el.isConnected || !at) return;
    const side = beside();
    const w = el.offsetWidth;
    const tall = el.offsetHeight;
    const x = side ? at.x + Math.max(44, at.height * 0.2) : at.x - w / 2;
    const y = side ? at.y + 6 : at.y - tall - 14;
    const px = Math.max(8, Math.min(innerWidth - w - 8, x));
    const py = Math.max(top, y);
    el.dataset.side = side ? "right" : "top";
    el.classList.toggle("moving", !at.still);
    el.style.setProperty("--tail", `${Math.round(Math.max(18, Math.min(w - 18, at.x - px)))}px`);
    el.style.transform = `translate(${Math.round(px)}px, ${Math.round(py)}px)`;
  };
  world.onHead(place);
  requestAnimationFrame(() => place(last));
  el.refresh = () => place(last);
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
  return h("div", { class: "notice", role: "alert" }, h("p", null, text),
    app.blocked === "broken" && openProfiles ? button("small", T.storageRescue, openProfiles) : null);
}

/** Question inside the page instead of confirm(). Resolves to true or false. */
export function ask({ title, text, yes, no = T.cancel, danger = false }) {
  return new Promise((resolve) => {
    const dialog = h("dialog", { class: "ask", "aria-labelledby": "ask-title" },
      h("div", { class: "card" },
        h("h2", { id: "ask-title", class: "question" }, title),
        h("p", { class: "hint" }, text),
        h("div", { class: "row centre" },
          button("quiet", no, () => dialog.close("no"), { id: "ask-no" }),
          button(danger ? "danger" : "primary", yes, () => dialog.close("yes"), { id: "ask-yes" }))));
    dialog.addEventListener("close", () => {
      dialog.remove();
      resolve(dialog.returnValue === "yes");
    });
    document.body.append(dialog);
    dialog.showModal();
  });
}
