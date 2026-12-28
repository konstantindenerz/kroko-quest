/** Free writing with a rule-based check (capitals, punctuation, typical slips). */
import { $, h, replay } from "../dom.js";
import { app, save } from "../app.js";
import { button } from "../parts.js";
import { sound } from "../sound.js";
import { askLine, counter, freshCard, later, leave, mineLabel, say, setTitle } from "../play.js";
import { setProgress } from "../screens/play-view.js";
import { T } from "../text.de.js";

export const wordCount = (text) => (text.match(/[A-Za-z'’]+/g) || []).length;

/**
 * spec: { hint, template, checks, min, check(text, min) -> [{ k, msg }] }.
 * In the exam the text is only collected; otherwise the player checks it first, then sees which kind of slip is
 * left, and only at the second try where it is.
 */
export function writingTask(spec, { exam = false, change, done }) {
  const { G } = app;
  const { st } = G;
  G.busy = true;
  G.cur = null;
  G.keys = null;
  setProgress();
  if (exam) $("#count").textContent = counter();
  say(T.play.write);

  const area = h("textarea", {
    id: "text",
    class: "field",
    rows: 7,
    lang: "en",
    autocomplete: "off",
    autocapitalize: "none",
    autocorrect: "off",
    spellcheck: "false",
    "aria-label": spec.hint,
    placeholder: spec.placeholder || "",
  });
  area.value = (exam ? G.text : app.p.drafts[st.id]) || "";
  let saving = 0;
  area.addEventListener("input", () => {
    if (exam) G.text = area.value;
    else app.p.drafts[st.id] = area.value;
    clearTimeout(saving);
    saving = later(() => (exam ? change?.() : save()), 400);
  });

  const checks = exam ? [] : spec.checks || [];
  const boxes = checks.map((text, i) =>
    h("label", { class: "check" }, h("input", { type: "checkbox", id: `check-${i}` }), h("span", null, text)),
  );
  const list = h("div", { class: "checks" }, boxes.length ? h("b", null, T.checkYourself) : null, boxes);
  const result = h("ul", { class: "findings", "aria-live": "polite" });
  const min = spec.min || 5;
  const enough = () => {
    if (wordCount(area.value) >= 12) return true;
    say(T.play.writeMore);
    return false;
  };
  let tries = 0;

  const finish = button(
    "quiet",
    T.done,
    () => {
      if (enough()) done(spec.check(area.value, min).length);
    },
    { id: "text-done" },
  );
  finish.hidden = true;
  const main = button(
    "primary",
    exam ? T.handIn : T.check,
    () => {
      if (exam) {
        G.text = area.value;
        return done();
      }
      if (!enough()) return;
      if (boxes.some((b) => !b.firstChild.checked)) {
        say(T.play.checkFirst);
        return replay(list, "shake");
      }
      const found = spec.check(area.value, min);
      tries++;
      if (!found.length) return done(0);
      finish.hidden = false;
      sound.tap();
      say(T.play.findings(found.length));
      result.replaceChildren(
        ...found.map((x) => h("li", null, tries === 1 ? T.findYourself(x.k) : x.msg)),
        tries === 1 ? h("li", { class: "soft" }, T.checkAgain) : "",
      );
    },
    { id: "text-check" },
  );

  freshCard("writing").append(
    askLine("pen", spec.hint),
    spec.template ? h("section", { class: "given" }, h("p", { class: "template", lang: "en" }, spec.template)) : "",
    mineLabel(),
    area,
    list,
    result,
    h("div", { class: "row" }, main, finish, exam ? "" : button("quiet", T.later, leave, { id: "text-later" })),
    h("p", { class: "soft" }, exam ? T.writingExamNote : T.writingNote),
  );
}
