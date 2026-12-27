/** Building blocks shared by several screens. */
import { h } from "./dom.js";
import { icon } from "./icons.js";
import { app, go, save } from "./app.js";
import { setMuted, sound } from "./sound.js";
import { wordmark } from "./wordmark.js";
import { subjectStars } from "../core/progress.js";
import { T } from "./text.de.js";

export const button = (cls, content, onclick, props = {}) =>
  h("button", { type: "button", class: `btn ${cls}`, onclick, ...props }, content);

export const withIcon = (name, text) => [h("span", { class: "ico", html: icon(name) }), h("span", null, text)];

/** Three stars, the earned ones filled. Read out as one label. */
export const starRow = (n, { gold = false } = {}) =>
  h("span", { class: `stars${gold ? " gold" : ""}`, role: "img", "aria-label": T.starsOf3(n) },
    [1, 2, 3].map((i) => h("i", { class: i <= n ? "on" : "", html: icon("star") })));

function soundButton() {
  const btn = h("button", { type: "button", class: "chip icon-only", "aria-label": T.sound, onclick: () => {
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

/** Header of the map and the overview screens. */
export function header() {
  const { p, cat } = app;
  return h("header", { class: "hud" },
    h("h1", { class: "brand" }, wordmark({ size: "small" })),
    h("div", { class: "hud-items" },
      h("span", { class: "chip gold", id: "total", role: "img", "aria-label": T.starsTotal(subjectStars(cat, p, app.subj)) },
        h("span", { html: icon("star") }), String(subjectStars(cat, p, app.subj))),
      soundButton(),
      h("button", { type: "button", class: "chip who", id: "who", onclick: () => go("profiles"), "aria-label": T.profileOf(p.name) },
        h("span", { html: icon("user") }), h("span", { class: "who-name" }, p.name))));
}

export function footer() {
  return h("footer", { class: "foot" },
    h("p", null, T.privacyLine),
    h("nav", { "aria-label": T.legal },
      h("a", { href: "../legal-disclosure/" }, T.imprint),
      h("a", { href: "../privacy-policy/" }, T.privacy)));
}

export const backButton = (label = T.toMap, onclick = () => go("map")) =>
  button("quiet back", withIcon("back", label), onclick, { id: "back" });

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
      h("h2", { id: "ask-title" }, title),
      h("p", null, text),
      h("div", { class: "row" },
        button("quiet", no, () => dialog.close("no"), { id: "ask-no" }),
        button(danger ? "danger" : "primary", yes, () => dialog.close("yes"), { id: "ask-yes" })));
    dialog.addEventListener("close", () => {
      dialog.remove();
      resolve(dialog.returnValue === "yes");
    });
    document.body.append(dialog);
    dialog.showModal();
  });
}
