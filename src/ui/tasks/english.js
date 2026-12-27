/** English task types: choice (c), sentence tiles (b), typed gap or sentence (t) and setting the clock (k). */
import { esc, focusSoon, h } from "../dom.js";
import { sound } from "../sound.js";
import { filled } from "../markup.js";
import { button } from "../parts.js";
import { T } from "../text.de.js";
import { asList, shuffle } from "../../core/util.js";
import { checkTyped, phrase, rightOf, tilesOf } from "../../core/english.js";
import { clock } from "./scenes.js";

/** Switches off everything that would type for the player. */
export const TYPING = {
  type: "text", lang: "en", autocomplete: "off", autocapitalize: "none", autocorrect: "off", spellcheck: "false",
  enterkeyhint: "done", "data-gramm": "false", "data-lpignore": "true", "data-1p-ignore": "true",
};

const solution = (it) => {
  const right = rightOf(it);
  return it.q.includes("___") ? { text: it.q.replace("___", right), html: filled(it.q, right) } : { text: right, html: esc(right) };
};

function choice(it, card, ctx) {
  const right = rightOf(it);
  const options = it.fix ? it.opts : shuffle(it.opts);
  const buttons = options.map((o) => {
    const btn = h("button", { type: "button", class: "option", lang: it.ma ? null : "en" }, o);
    btn.disabled = ctx.second && ctx.struck === o;
    btn.addEventListener("click", () => {
      if (ctx.busy()) return;
      const ok = o === right;
      btn.classList.add(ctx.exam ? "picked" : ok ? "right" : "wrong");
      ctx.answer(ok, { ...solution(it), struck: o });
    });
    return btn;
  });
  card.append(h("div", { class: `options${options.some((o) => o.length > 16) ? " long" : ""}` }, buttons));
  return (e) => {
    const btn = buttons[parseInt(e.key, 10) - 1];
    if (!btn || btn.disabled) return false;
    btn.click();
    return true;
  };
}

function build(it, card, ctx) {
  const answers = asList(it.ans);
  const need = answers[0].split("|").length;
  const placed = [];
  const line = h("div", { class: "answer-line", "aria-label": T.yourSentence, role: "group" });
  const tray = h("div", { class: "tray" });
  const check = () => ctx.answer(answers.includes(placed.map((p) => p.t).join("|")), solution(it));
  const tiles = shuffle(tilesOf(it)).map((t) => {
    const tile = h("button", { type: "button", class: "tile", lang: "en", data: { v: t } }, t);
    tile.addEventListener("click", () => {
      if (ctx.busy() || tile.classList.contains("used")) return;
      sound.tap();
      tile.classList.add("used");
      const copy = h("button", { type: "button", class: "tile", lang: "en" }, t);
      const entry = { t, tile, copy };
      placed.push(entry);
      line.append(copy);
      copy.addEventListener("click", () => {
        if (ctx.busy()) return;
        placed.splice(placed.indexOf(entry), 1);
        copy.remove();
        tile.classList.remove("used");
      });
      if (placed.length === need) check();
    });
    return tile;
  });
  tray.append(...tiles);
  card.append(line, tray);
  return (e) => {
    if (e.key === "Backspace") {
      placed.at(-1)?.copy.click();
      return true;
    }
    const tile = tiles.find((x) => !x.classList.contains("used") && x.dataset.v.toLowerCase() === e.key.toLowerCase());
    tile?.click();
    return !!tile;
  };
}

function typed(it, card, ctx) {
  const gap = it.q.includes("___");
  const input = h("input", { ...TYPING, id: "typed", class: "field typed", placeholder: gap ? T.whatIsMissing : T.writeHere, "aria-label": it.hint });
  card.append(h("form", { class: "type-form", onsubmit: (e) => {
    e.preventDefault();
    if (ctx.busy()) return ctx.next();
    if (!input.value.trim()) return;
    const { ok, near } = checkTyped(it, input.value, { exam: ctx.exam });
    ctx.answer(ok, { ...solution(it), near: T.near[near] || "" });
  } }, input, button("primary", T.check, null, { type: "submit" })));
  focusSoon(input);
  return null;
}

function setClock(it, card, ctx) {
  let t = ((it.h + 5) % 12) * 60 + ((it.m + 25) % 60);
  const face = h("div", { class: "clock-drag", role: "slider", tabindex: "0", "aria-label": T.minuteHand, "aria-valuemin": 0, "aria-valuemax": 719, html: clock(t) });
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
  face.addEventListener("pointermove", (e) => { if (drag) follow(e); });
  for (const name of ["pointerup", "pointercancel", "lostpointercapture"]) face.addEventListener(name, () => { drag = false; });
  draw();
  const done = button("primary", T.done, () => {
    if (ctx.busy()) return;
    const text = `It's ${phrase(it.h, it.m)}.`;
    ctx.answer(t === (it.h % 12) * 60 + it.m, { text, html: esc(text) });
  });
  card.append(
    h("div", { class: "clock-row" },
      button("quiet", T.hourLess, () => { turn(-60); sound.tap(); }), face, button("quiet", T.hourMore, () => { turn(60); sound.tap(); })),
    done);
  return (e) => {
    if (e.key === "ArrowRight" || e.key === "ArrowUp") turn(5);
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") turn(-5);
    else return false;
    return true;
  };
}

export const english = { c: choice, b: build, t: typed, k: setClock };
