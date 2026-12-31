/**
 * The card of a new word: the word as the list prints it, its meaning, its printed sentences and the tip. The player
 * copies the word once. Nothing is judged here; the questions come afterwards, see core/learn.js.
 * On a touch screen the card opens without the on-screen keyboard, so that all of it can be read first; a tap on the
 * field opens the keyboard, and then word and meaning stay above it (see .keyboard .type-l in the styles).
 */
import { announce, esc, focusSoon, h } from "../dom.js";
import { flag, icon } from "../icons.js";
import { button } from "../parts.js";
import { canSpeak, sound, speak } from "../sound.js";
import { T } from "../text.de.js";
import { checkWord, diffLetters } from "../../core/vocab.js";
import { TYPING } from "./english.js";
import { letterRow } from "./vocab.js";

/** The printed sentence with the word set off. */
const example = (s) => {
  const [, before, word, after] = /^(.*)\[(.+)\](.*)$/.exec(s) || [null, s, "", ""];
  return h("p", {
    class: "card-ex",
    lang: "en",
    html: `${esc(before)}${word ? `<mark>${esc(word)}</mark>` : ""}${esc(after)}`,
  });
};

/** What a card adds to the word: meaning (where the task does not show it already), sentences, tip. */
export function cardFacts(it, { meaning = false } = {}) {
  return [
    meaning ? h("p", { class: "card-de", html: flag("de") + esc(it.de || it.q) }) : null,
    ...it.card.ex.map(example),
    it.tip ? h("p", { class: "tip" }, it.tip) : null,
  ].filter(Boolean);
}

export function learnCard(it, card, ctx) {
  const target = it.card.en;
  const input = h("input", {
    ...TYPING,
    id: "word",
    class: "field word",
    "aria-label": T.card.type,
    "aria-describedby": "word-help",
    maxlength: 60,
    placeholder: T.card.here,
  });
  const touch = matchMedia("(hover: none) and (pointer: coarse)").matches;
  const feedback = h("div", { class: "word-help", id: "word-help" });
  const hear = canSpeak()
    ? h(
        "button",
        {
          type: "button",
          class: "btn listen small",
          id: "say",
          onclick: () => {
            speak(target, { always: true });
            if (!touch) focusSoon(input);
          },
        },
        h("span", { html: icon("sound") }),
        T.hearWord,
      )
    : null;
  const check = button("primary", T.check, null, { type: "submit", id: "check", "data-key": "↵" });
  const form = h(
    "form",
    { class: "word-form", onsubmit: submit },
    h("div", { class: "word-line", html: flag("en") }, input),
    h("div", { class: "row centre" }, check, hear),
  );
  card.append(feedback, form);

  function submit(e) {
    e.preventDefault();
    if (ctx.busy()) return ctx.next();
    if (!input.value.trim()) return focusSoon(input);
    const result = checkWord(it, input.value);
    if (!result.ok) {
      const text = result.near === "case" ? T.near.case : T.card.again;
      feedback.replaceChildren(letterRow(diffLetters(input.value, result.target)), h("p", null, text));
      // The comparison needs the place of the sentences and the tip; word and meaning stay
      card.closest(".task")?.classList.add("slip");
      announce(text);
      sound.tap();
      return focusSoon(input);
    }
    feedback.replaceChildren(letterRow([...input.value.trim()].map((ch) => ({ ch, s: "ok" }))));
    form.classList.add("solved");
    check.textContent = T.next;
    speak(target);
    // Focus stays in the input: Enter continues and the keyboard does not jump.
    ctx.learned();
  }

  if (touch) document.activeElement?.blur?.();
  else focusSoon(input);
  // A key pressed while the field is not focused belongs to the field.
  return (e) => {
    if (e.key.length === 1) focusSoon(input);
    return false;
  };
}
