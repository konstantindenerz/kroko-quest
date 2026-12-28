/** English task types: choice (c), sentence tiles (b), typed gap or sentence (t) and setting the clock (k). */
import { esc, focusSoon, h } from "../dom.js";
import { sound } from "../sound.js";
import { filled } from "../markup.js";
import { button } from "../parts.js";
import { T } from "../text.de.js";
import { asList, shuffle } from "../../core/util.js";
import { checkTyped, phrase, rightOf, tilesOf } from "../../core/english.js";
import { clock } from "./scenes.js";
import { assemble, choiceSlot, endMark } from "./slot.js";

/** Switches off everything that would type for the player. */
export const TYPING = {
  type: "text",
  lang: "en",
  autocomplete: "off",
  autocapitalize: "none",
  autocorrect: "off",
  spellcheck: "false",
  enterkeyhint: "done",
  "data-gramm": "false",
  "data-lpignore": "true",
  "data-1p-ignore": "true",
};

/** The solution as text and with the gap filled. */
export const solution = (it) => {
  if (it.t === "k") {
    const text = `It's ${phrase(it.h, it.m)}.`;
    return { text, html: esc(text) };
  }
  const right = rightOf(it);
  return it.q.includes("___")
    ? { text: it.q.replace("___", right), html: filled(it.q, right) }
    : { text: right, html: esc(right) };
};

function choice(it, card, ctx) {
  const right = rightOf(it);
  const options = it.fix ? it.opts : shuffle(it.opts);
  const field = choiceSlot();
  const buttons = options.map((o) => {
    const btn = h("button", { type: "button", class: "option", lang: it.ma ? null : "en" }, o);
    btn.disabled = ctx.second && ctx.struck === o;
    btn.addEventListener("click", () => {
      if (ctx.busy()) return;
      const ok = o === right;
      const state = ctx.exam ? "picked" : ok ? "right" : "wrong";
      field.put(btn, state);
      btn.classList.add(state);
      ctx.answer(ok, { ...solution(it), struck: o });
    });
    return btn;
  });
  card.append(field.line, h("div", { class: `options${options.some((o) => o.length > 16) ? " long" : ""}` }, buttons));
  return (e) => {
    const btn = buttons[parseInt(e.key, 10) - 1];
    if (!btn || btn.disabled) return false;
    btn.click();
    return true;
  };
}

function build(it, card, ctx) {
  const answers = asList(it.ans);
  return assemble(card, ctx, {
    label: T.yourSentence,
    tiles: tilesOf(it),
    html: esc,
    end: endMark(it),
    lang: "en",
    check: (parts) => ctx.answer(answers.includes(parts.join("|")), solution(it)),
  });
}

function typed(it, card, ctx) {
  const gap = it.q.includes("___");
  const input = h("input", {
    ...TYPING,
    id: "typed",
    class: "field typed",
    placeholder: gap ? T.whatIsMissing : T.writeHere,
    "aria-label": it.hint,
  });
  card.append(
    h(
      "form",
      {
        class: "type-form",
        onsubmit: (e) => {
          e.preventDefault();
          if (ctx.busy()) return ctx.next();
          if (!input.value.trim()) return;
          const { ok, near } = checkTyped(it, input.value, { exam: ctx.exam });
          ctx.answer(ok, { ...solution(it), near: T.near[near] || "" });
        },
      },
      input,
      button("primary", T.check, null, { type: "submit", "data-key": "↵" }),
    ),
  );
  focusSoon(input);
  return null;
}

function setClock(it, card, ctx) {
  let t = ((it.h + 5) % 12) * 60 + ((it.m + 25) % 60);
  const face = h("div", {
    class: "clock-drag",
    role: "slider",
    tabindex: "0",
    "aria-label": T.minuteHand,
    "aria-valuemin": 0,
    "aria-valuemax": 719,
    html: clock(t),
  });
  const draw = () => {
    face.querySelector(".hour").setAttribute("transform", `rotate(${((t / 60) % 12) * 30} 100 100)`);
    face.querySelector(".minute").setAttribute("transform", `rotate(${(t % 60) * 6} 100 100)`);
    face.setAttribute("aria-valuenow", t);
    face.setAttribute("aria-valuetext", `${Math.floor(t / 60) || 12}:${String(t % 60).padStart(2, "0")}`);
  };
  const turn = (minutes) => {
    if (ctx.busy()) return;
    t = (t + minutes + 720) % 720;
    draw();
  };
  const follow = (e) => {
    const r = face.getBoundingClientRect();
    const x = e.clientX - r.left - r.width / 2;
    const y = e.clientY - r.top - r.height / 2;
    const m = (Math.round((((Math.atan2(x, -y) * 180) / Math.PI + 360) % 360) / 30) * 5) % 60;
    let d = m - (t % 60);
    if (d > 30) d -= 60;
    if (d < -30) d += 60;
    if (d) turn(d);
  };
  let drag = false;
  face.addEventListener("pointerdown", (e) => {
    if (ctx.busy()) return;
    drag = true;
    face.setPointerCapture?.(e.pointerId);
    follow(e);
  });
  face.addEventListener("pointermove", (e) => {
    if (drag) follow(e);
  });
  for (const name of ["pointerup", "pointercancel", "lostpointercapture"])
    face.addEventListener(name, () => {
      drag = false;
    });
  draw();
  const done = button(
    "primary",
    T.done,
    () => {
      if (ctx.busy()) return;
      ctx.answer(t === (it.h % 12) * 60 + it.m, solution(it));
    },
    { "data-key": "↵" },
  );
  card.append(
    h(
      "div",
      { class: "clock-row field-box" },
      button("quiet", T.hourLess, () => {
        turn(-60);
        sound.tap();
      }),
      face,
      button("quiet", T.hourMore, () => {
        turn(60);
        sound.tap();
      }),
    ),
    done,
  );
  return (e) => {
    if (e.key === "ArrowRight" || e.key === "ArrowUp") turn(5);
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") turn(-5);
    else if (e.key === "Enter" && ctx.settled()) done.click();
    else return false;
    return true;
  };
}

export const english = { c: choice, b: build, t: typed, k: setClock };
