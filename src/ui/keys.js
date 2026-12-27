/**
 * Playing with a real keyboard. Buttons carry the key that presses them; the marks are only visible where a keyboard is
 * in use (class "keys" on the root element).
 */
import { $ } from "./dom.js";

/** Keys for a row of parts: numbers, or letters where the parts are numbers themselves. */
export function labelButtons(buttons, texts) {
  const names = texts.some((t) => /^\d+$/.test(String(t).trim())) ? "abcdefghijklmnopqrstuvwxyz" : "1234567890";
  buttons.forEach((b, i) => {
    if (names[i]) b.dataset.key = names[i];
  });
}

export const byLabel = (buttons, e) => buttons.find((b) => b.dataset.key && b.dataset.key === e.key.toLowerCase());

/** Shows the marks: at once where a mouse suggests a computer, otherwise with the first key outside a text field. */
export function watchKeyboard() {
  const root = document.documentElement;
  const show = () => root.classList.add("keys");
  if (matchMedia("(hover: hover) and (pointer: fine)").matches) show();
  addEventListener(
    "keydown",
    (e) => {
      if (e.code && !e.target.matches?.("input, textarea")) show();
      // A key that is held down presses a button only once.
      if (e.repeat && (e.key === "Enter" || e.key === " ") && e.target.matches?.("button, a, summary, input")) {
        if (e.key === "Enter" || !e.target.matches("input")) e.preventDefault();
      }
    },
    true,
  );
}

/** Double presses and the key that gave the answer must not skip an explanation. */
const GUARD = 350;

/**
 * Enter, space and arrow right move on from the feedback, wherever the focus is. In a text field only Enter does.
 * Returns true when the key belongs to the feedback. since: when the feedback appeared, onward: moves on.
 */
export function movesOn(e, since, onward) {
  const field = e.target.matches?.("input, textarea");
  const other =
    e.target.matches?.("button, a, summary") &&
    e.target.id !== "next" &&
    e.target.closest("#sheet, .board-head, .hud, .word-help");
  if (!(e.key === "Enter" || ((e.key === " " || e.key === "ArrowRight") && !field))) return false;
  if (other && e.key !== "ArrowRight") return false;
  e.preventDefault();
  if (!e.repeat && Date.now() - since > GUARD) onward();
  return true;
}

/** Firefox presses a focused button when space is released. */
export function watchRelease() {
  addEventListener(
    "keyup",
    (e) => {
      if (e.key === " " && e.target === $("#next")) e.preventDefault();
    },
    true,
  );
}
