/**
 * Full screen for the whole page, so that the head-up display, boards and typing come along.
 * The start buttons switch it on; whoever leaves it is never forced back in. The choice belongs to the device, not to
 * a profile.
 */
import { h } from "./dom.js";
import { icon } from "./icons.js";
import { sound } from "./sound.js";
import { T } from "./text.de.js";

const KEY = "kroko-quest-fullscreen";
const root = document.documentElement;
const request = root.requestFullscreen || root.webkitRequestFullscreen;
const exit = document.exitFullscreen || document.webkitExitFullscreen;

let refused = false;
let choice = read(); // "on", "off" or "" before the first decision

function read() {
  try {
    return localStorage.getItem(KEY) || "";
  } catch {
    return "";
  }
}

function remember(value) {
  choice = value;
  try {
    localStorage.setItem(KEY, value);
  } catch {
    /* counts for this visit only */
  }
}

const active = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
/** Started from the home screen: there are no bars to hide. */
export const installed = () =>
  !!navigator.standalone || ["fullscreen", "standalone"].some((mode) => matchMedia(`(display-mode: ${mode})`).matches);
const possible = () =>
  !refused && !!request && !!exit && !!(document.fullscreenEnabled ?? document.webkitFullscreenEnabled);

function draw() {
  const usable = possible() && (active() || !installed());
  document.body.dataset.fullscreen = usable ? (active() ? "on" : "off") : "none";
  for (const btn of document.querySelectorAll(".fullscreen")) {
    btn.hidden = !usable;
    const word = `<span class="menu-word fullscreen-word" aria-hidden="true">${T.fullscreen}</span>`;
    btn.innerHTML = icon(active() ? "shrink" : "expand") + word;
    btn.setAttribute("aria-label", active() ? T.fullscreenOff : T.fullscreenOn);
  }
}

/** Must run inside a tap or key press. A refusal only hides the button. */
async function enter() {
  try {
    await request.call(root, { navigationUI: "hide" });
  } catch {
    refused = true;
    draw();
  }
}

async function toggle() {
  if (!possible()) return;
  if (!active()) {
    remember("on");
    await enter();
  } else {
    remember("off");
    try {
      await exit.call(document);
    } catch {
      /* already left */
    }
  }
}

/** The small button in the head-up display. */
export function fullscreenButton() {
  const btn = h("button", {
    type: "button",
    class: "chip icon-only fullscreen",
    onclick: () => {
      sound.tap();
      toggle();
    },
  });
  queueMicrotask(draw);
  return btn;
}

/** Buttons with data-start lead into the game and switch the full screen on, unless the player has left it before. */
export function watchFullscreen() {
  document.addEventListener(
    "click",
    (e) => {
      if (
        e.isTrusted &&
        e.target.closest?.("[data-start]") &&
        choice !== "off" &&
        possible() &&
        !active() &&
        !installed()
      )
        enter();
    },
    true,
  );
  addEventListener("keydown", (e) => {
    if (
      e.defaultPrevented ||
      e.key.toLowerCase() !== "f" ||
      e.repeat ||
      e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      !possible()
    )
      return;
    if (e.target.matches?.("input, textarea, select")) return;
    e.preventDefault();
    toggle();
  });
  for (const name of ["fullscreenchange", "webkitfullscreenchange"]) {
    document.addEventListener(name, () => {
      remember(active() ? "on" : "off"); // also after Escape or a swipe of the system
      draw();
    });
  }
}
