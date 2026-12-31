/**
 * Typing a vocabulary word (type v).
 * Wrong word: first show letter by letter what is right and what is missing, then first letter and length,
 * then the solution, to be typed or simply passed. The input keeps the focus so the on-screen keyboard stays open.
 * A word with a card gets its card back after the second mistake. Its first question (role first) starts with the
 * first letters, see core/learn.js.
 */
import { announce, focusSoon, h, replay } from "../dom.js";
import { flag, icon } from "../icons.js";
import { button } from "../parts.js";
import { canSpeak, sound, speak } from "../sound.js";
import { T } from "../text.de.js";
import { asList } from "../../core/util.js";
import { ROLE } from "../../core/learn.js";
import { checkWord, diffLetters, helpMask, nextStage, STAGE, startMask } from "../../core/vocab.js";
import { TYPING } from "./english.js";
import { cardFacts } from "./card.js";

const shown = (ch) => (ch === " " ? "\u00a0" : ch);

/** One cell per letter. The cells light up one after the other. */
export function letterRow(cells) {
  const step = Math.min(45, 380 / Math.max(1, cells.length));
  const first = cells.findIndex((c) => c.s !== "ok");
  return h(
    "div",
    {
      class: `letters${first < 0 ? "" : " diff"}`,
      role: "img",
      "aria-label": cells.map((c) => T.letter(c.ch, c.s)).join(", "),
    },
    cells.map((c, i) =>
      h(
        "span",
        {
          // A right space is a gap between the words, not a box of its own
          class: `letter ${c.s}${c.ch === " " && c.s === "ok" ? " space" : ""}${i === first ? " first" : ""}`,
          style: `--d:${Math.round(i * step)}ms`,
          "aria-hidden": "true",
        },
        shown(c.ch),
      ),
    ),
  );
}

const maskRow = (target, mask = helpMask(target), label = T.helpLabel(target.charAt(0), target.length)) =>
  h(
    "div",
    { class: "letters", role: "img", "aria-label": label },
    mask.map((ch) =>
      h(
        "span",
        { class: `letter ${ch === "_" ? "blank" : ch === " " ? "space" : "hint"}`, "aria-hidden": "true" },
        ch === "_" ? "" : shown(ch),
      ),
    ),
  );
/** The first letter of every word: the help a new word starts with. */
const startRow = (target) => maskRow(target, startMask(target), T.startLabel(target.split(" ").length, target.length));

export function vocab(it, card, ctx) {
  const best = asList(it.ans)[0];
  const printed = it.card?.en;
  const guided = it.role === ROLE.FIRST && !!printed;
  const say = it.say || printed || best;
  let stage = ctx.stage;
  const input = h("input", {
    ...TYPING,
    id: "word",
    class: "field word",
    "aria-label": T.typeWord,
    "aria-describedby": "word-help",
    maxlength: 60,
  });
  const feedback = h("div", { class: "word-help", id: "word-help" });
  const hear = canSpeak()
    ? h(
        "button",
        {
          type: "button",
          class: "btn listen small",
          id: "say",
          onclick: () => {
            speak(say, { always: true });
            focusSoon(input);
          },
        },
        h("span", { html: icon("sound") }),
        T.hearWord,
      )
    : null;
  const check = button("primary", T.check, null, { type: "submit", id: "check", "data-key": "↵" });
  const skip = button("quiet small", T.needHelp, () => fail(null), { id: "help" });
  const pass = button("quiet", T.next, () => ctx.passed(), { id: "pass" });
  skip.hidden = ctx.exam;
  pass.hidden = true;
  const form = h(
    "form",
    { class: "word-form", onsubmit: submit },
    h("div", { class: "word-line", html: flag("en") }, input),
    h("div", { class: "row centre" }, check, skip, pass),
  );
  card.append(feedback, form);
  input.addEventListener("input", () => {
    if (!ctx.busy()) replay(input.parentElement, "typed-key");
  });

  /** Shows the help that belongs to the current stage. */
  function showHelp(result) {
    feedback.replaceChildren();
    const target = result?.target || best;
    // Comparing letters only helps when part of the word is right.
    const cells = result && stage < STAGE.COPY ? diffLetters(input.value, target) : [];
    const close = cells.filter((c) => c.s === "ok").length * 2 >= target.length;
    if (close) feedback.append(letterRow(cells));
    if (stage === STAGE.RETRY && result) feedback.append(h("p", null, close ? T.vocab.compare : T.vocab.other));
    // The first letters make room for the comparison: it shows the typed word in the boxes of the right one
    if (guided && stage < STAGE.HELP && !close) feedback.append(startRow(printed));
    if (stage === STAGE.HELP) feedback.append(maskRow(target), h("p", null, T.vocab.help(target.length)));
    if (stage === STAGE.COPY) {
      feedback.append(
        h("p", { class: "solution", lang: "en" }, printed || asList(it.ans).find((a) => a.startsWith(target)) || best),
        ...(printed ? cardFacts(it) : []),
        h("p", null, T.vocab.copy),
        ...(hear ? [hear] : []),
      );
    }
    if (it.tip && stage === STAGE.HELP) feedback.append(h("p", { class: "tip" }, it.tip));
    skip.hidden = stage === STAGE.COPY;
    pass.hidden = stage !== STAGE.COPY;
    const reveal = document.querySelector("#reveal");
    if (reveal) reveal.hidden = stage === STAGE.COPY;
  }

  function fail(result, to = 0) {
    if (ctx.busy()) return;
    const first = stage === STAGE.FREE;
    const shownBefore = stage === STAGE.COPY;
    // Asking for help skips the comparison, there is nothing to compare. A word with a card gets the card back
    // instead of a third guess, and at once where the first letters are already on the board.
    const up = printed && stage >= STAGE.RETRY ? STAGE.COPY : nextStage(stage);
    stage = to || (result ? up : guided ? STAGE.COPY : Math.max(STAGE.HELP, up));
    ctx.miss({ first, stage, shown: !!to });
    showHelp(result);
    announce(feedback.textContent);
    if (stage === STAGE.COPY) speak(say);
    // The wrong word goes away once the solution is there.
    if (stage === STAGE.COPY && !shownBefore) input.value = "";
    else input.select();
    focusSoon(input);
  }

  function submit(e) {
    e.preventDefault();
    if (ctx.busy()) return ctx.next();
    if (!input.value.trim()) return focusSoon(input);
    const result = checkWord(it, input.value);
    if (ctx.exam) return ctx.answer(result.ok || result.near === "case", { text: best });
    if (result.near === "case") {
      // The word is known; only the capital letter has to be fixed. This does not count as a mistake.
      feedback.replaceChildren(letterRow(diffLetters(input.value, result.target)), h("p", null, T.near.case));
      announce(T.near.case);
      sound.tap();
      return focusSoon(input);
    }
    if (!result.ok) return fail(result);
    feedback.replaceChildren(letterRow([...input.value.trim()].map((ch) => ({ ch, s: "ok" }))));
    if (hear) feedback.append(hear);
    form.classList.add("solved");
    check.textContent = T.next;
    skip.hidden = true;
    pass.hidden = true;
    const reveal = document.querySelector("#reveal");
    if (reveal) reveal.hidden = true;
    speak(say);
    // Focus stays in the input: Enter continues and the keyboard does not jump.
    ctx.solved({ clean: stage === STAGE.FREE, copied: stage === STAGE.COPY });
  }

  ctx.reveal = () => fail(null, STAGE.COPY);
  if (stage > STAGE.FREE || guided) showHelp(null);
  focusSoon(input);
  return null;
}
