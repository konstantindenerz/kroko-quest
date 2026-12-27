/**
 * The place for the answer, the same for all tasks: a dashed field that is visible from the start. Parts fly into it,
 * a tapped choice is shown in it.
 */
import { calm, h } from "../dom.js";
import { byLabel, labelButtons } from "../keys.js";
import { button } from "../parts.js";
import { sound } from "../sound.js";
import { shuffle } from "../../core/util.js";
import { T } from "../text.de.js";

const seen = {}; // the hint is only needed for the first tasks of a kind

const hintFor = (kind, text) =>
  (seen[kind] = (seen[kind] || 0) + 1) <= 3 ? h("span", { class: "slot-hint" }, text) : null;

const fly = (el, tile) => {
  if (calm()) return;
  const from = tile.getBoundingClientRect();
  const to = el.getBoundingClientRect();
  el.animate([{ transform: `translate(${from.x - to.x}px, ${from.y - to.y}px)` }, { transform: "none" }], {
    duration: 200,
    easing: "cubic-bezier(.2,.9,.3,1)",
  });
};

/** For a choice: one tap decides, the field shows what was chosen. */
export function choiceSlot() {
  const line = h("div", { class: "answer-line choice-line", "aria-hidden": "true" }, hintFor("choice", T.tapOne));
  return {
    line,
    put(btn, state) {
      const copy = h("span", { class: `picked-answer ${state}`, html: btn.innerHTML });
      line.replaceChildren(copy);
      fly(copy, btn);
    },
  };
}

/**
 * Putting an answer together from parts.
 * tiles: texts in any order, html(text): how a part looks, end: punctuation that is not part of the solution and
 * already stands there, keys: other characters on the keyboard for a part, check(texts): judges.
 */
export function assemble(card, ctx, { label, tiles, html, end = "", lang = null, keys = {}, check }) {
  const placed = [];
  const caret = h("i", { class: "caret", "aria-hidden": "true" });
  const line = h(
    "div",
    { class: "answer-line", role: "group", "aria-label": label },
    caret,
    hintFor("parts", T.tapParts),
    end ? h("span", { class: "end-mark" }, end) : null,
  );
  const done = button(
    "primary",
    T.check,
    () => {
      if (!ctx.busy() && placed.length) check(placed.map((p) => p.t));
    },
    { id: "check", "data-key": "↵" },
  );
  const refresh = () => {
    line.classList.toggle("filled", placed.length > 0);
    done.disabled = !placed.length;
  };
  const buttons = shuffle(tiles).map((t) => {
    const tile = h("button", { type: "button", class: "tile", lang, data: { v: t }, html: html(t) });
    tile.addEventListener("click", () => {
      if (ctx.busy() || tile.classList.contains("used")) return;
      sound.tap();
      const copy = h("button", { type: "button", class: "tile", lang, html: html(t) });
      const entry = { t, copy };
      copy.addEventListener("click", () => {
        if (ctx.busy()) return;
        placed.splice(placed.indexOf(entry), 1);
        copy.remove();
        tile.classList.remove("used");
        refresh();
      });
      placed.push(entry);
      line.insertBefore(copy, caret);
      refresh();
      fly(copy, tile);
      tile.classList.add("used");
    });
    return tile;
  });
  labelButtons(
    buttons,
    buttons.map((b) => b.dataset.v),
  );
  refresh();
  card.append(line, h("div", { class: "tray" }, buttons), done);
  return (e) => {
    if (e.key === "Backspace") {
      placed.at(-1)?.copy.click();
      return true;
    }
    if (e.key === "Enter" && ctx.settled()) {
      done.click();
      return true;
    }
    const want = (keys[e.key] || e.key).toLowerCase();
    const named = byLabel(buttons, e);
    const tile = named
      ? named.classList.contains("used")
        ? null
        : named
      : buttons.find((x) => !x.classList.contains("used") && x.dataset.v.toLowerCase() === want);
    tile?.click();
    return !!tile;
  };
}

/** Statements end with a full stop, questions with a question mark. Signs carry none. */
export const endMark = (it) => {
  if (it.scene?.k === "sign") return "";
  const question = /Frage/.test(it.hint) || (/\?$/.test(it.q || "") && /auf Englisch|Reihenfolge/.test(it.hint));
  return question ? "?" : ".";
};
