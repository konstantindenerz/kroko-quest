/** Maths task types: c, m, n, b, f, r and w. */
import { h } from "../dom.js";
import { icon } from "../icons.js";
import { sound, tone } from "../sound.js";
import { equationRow, maths as mx, token } from "../markup.js";
import { byLabel, labelButtons } from "../keys.js";
import { button } from "../parts.js";
import { T } from "../text.de.js";
import { asList, shuffle } from "../../core/util.js";
import { checkMath, columnCalc, mathTiles, treeLayout } from "../../core/maths.js";
import { column, tree } from "./scenes.js";
import { assemble, choiceSlot } from "./slot.js";

/** On a small screen the pad stays in sight and the picture above it scrolls to the place that is filled next. */
const showPlace = (card) => card.querySelector(".cur")?.scrollIntoView({ block: "nearest" });

/** Number pad with matching keyboard keys. */
function numberPad(card, ctx, { digit, back, ok }) {
  const press = (k) => {
    if (ctx.busy()) return;
    if (k === "ok") return ok();
    sound.tap();
    if (k === "back") back();
    else digit(k);
    showPlace(card);
  };
  const key = (k) =>
    h("button", {
      type: "button",
      class: `key${k === "ok" ? " ok" : ""}`,
      data: { k },
      onclick: () => press(k),
      "aria-label": k === "back" ? T.erase : null,
      html: k === "ok" ? T.ok : k === "back" ? icon("erase") : k,
    });
  const pad = h("div", { class: "pad" }, [..."123456789", "back", "0", "ok"].map(key));
  card.append(pad);
  const okKey = pad.querySelector(".ok");
  return {
    ready(on) {
      okKey.disabled = !on;
    },
    keys(e) {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") press("back");
      else if (e.key === "Enter" && ctx.settled()) press("ok");
      else return false;
      return true;
    },
  };
}

const pressIndex = (buttons, e) => {
  const btn = buttons[parseInt(e.key, 10) - 1];
  btn?.click();
  return !!btn;
};

function choice(it, card, ctx) {
  const order = it.keep ? it.opts.map((_, i) => i) : shuffle(it.opts.map((_, i) => i));
  const field = choiceSlot();
  const buttons = order.map((i) => {
    const btn = h("button", { type: "button", class: "option", data: { i }, html: mx(it.opts[i]) });
    btn.addEventListener("click", () => {
      if (ctx.busy()) return;
      const ok = checkMath(it, i);
      field.put(btn, ctx.exam ? "picked" : ok ? "right" : "wrong");
      if (ctx.exam) btn.classList.add("picked");
      else {
        btn.classList.add(ok ? "right" : "wrong");
        buttons[order.indexOf(it.right)]?.classList.add("right");
      }
      ctx.answer(ok);
    });
    return btn;
  });
  card.append(
    field.line,
    h("div", { class: `options${it.opts.some((o) => String(o).length > 16) ? " long" : ""}` }, buttons),
  );
  return (e) => pressIndex(buttons, e);
}

function multiple(it, card, ctx) {
  const chosen = new Set();
  const right = new Set(asList(it.right));
  const buttons = it.opts.map((o, i) => {
    const btn = h("button", {
      type: "button",
      class: "option multi",
      "aria-pressed": "false",
      data: { i },
      html: `<i class="tick">${icon("check")}</i><span>${mx(o)}</span>`,
    });
    btn.addEventListener("click", () => {
      if (ctx.busy()) return;
      sound.tap();
      if (!chosen.delete(i)) chosen.add(i);
      btn.classList.toggle("picked", chosen.has(i));
      btn.setAttribute("aria-pressed", String(chosen.has(i)));
      done.disabled = !chosen.size;
    });
    return btn;
  });
  const done = button(
    "primary",
    T.check,
    () => {
      if (ctx.busy() || !chosen.size) return;
      if (!ctx.exam) {
        buttons.forEach((btn, i) => {
          btn.classList.remove("picked");
          if (right.has(i)) btn.classList.add("right");
          else if (chosen.has(i)) btn.classList.add("wrong");
        });
      }
      ctx.answer(checkMath(it, [...chosen]));
    },
    { id: "check", "data-key": "↵" },
  );
  done.disabled = true;
  card.append(
    h("div", { class: `options long${it.opts.every((o) => String(o).length < 26) ? " brief-ones" : ""}` }, buttons),
    done,
  );
  return (e) => {
    if (e.key !== "Enter") return pressIndex(buttons, e);
    if (ctx.settled()) done.click();
    return true;
  };
}

function number(it, card, ctx) {
  let value = "";
  const out = h("output", { class: "number", "aria-live": "polite" });
  const dock = h(
    "div",
    { class: "dock" },
    h(
      "div",
      { class: "number-row" },
      h("span", { class: "number-field" }, out, h("i", { class: "caret", "aria-hidden": "true" })),
      it.unit ? h("span", { class: "unit" }, it.unit) : null,
    ),
  );
  card.append(dock);
  const draw = () => {
    out.textContent = value;
    pad.ready(!!value);
  };
  const pad = numberPad(dock, ctx, {
    digit(d) {
      if (value.length < 9) value += d;
      draw();
    },
    back() {
      value = value.slice(0, -1);
      draw();
    },
    ok() {
      if (value) ctx.answer(checkMath(it, value));
    },
  });
  draw();
  return pad.keys;
}

const KEY_ALIAS = { "*": "·", "-": "−", "/": ":" };

const build = (it, card, ctx) =>
  assemble(card, ctx, {
    label: T.yourTerm,
    tiles: mathTiles(it),
    html: token,
    keys: KEY_ALIAS,
    check: (parts) => ctx.answer(checkMath(it, parts)),
  });

function find(it, card, ctx) {
  const right = asList(it.right);
  const buttons = it.toks.map((t, i) => {
    const btn = h("button", { type: "button", class: "token", data: { i }, html: it.rows ? equationRow(t) : token(t) });
    btn.addEventListener("click", () => {
      if (ctx.busy()) return;
      const ok = checkMath(it, i);
      if (ctx.exam) btn.classList.add("picked");
      else {
        btn.classList.add(ok ? "right" : "wrong");
        if (!ok) right.forEach((r) => buttons[r]?.classList.add("right"));
      }
      ctx.answer(ok);
    });
    return btn;
  });
  const box = h("div", { class: `tokens${it.rows ? " rows" : ""}` }, buttons);
  card.append(box);
  if (!it.rows) {
    // Keep the term on one line: shrink first, wrap only as a last resort.
    let size = innerWidth >= 600 ? 32 : 26;
    const fits = () => box.scrollWidth <= box.clientWidth + 1;
    box.style.setProperty("--fs", `${size}px`);
    while (size > 16 && !fits()) box.style.setProperty("--fs", `${(size -= 2)}px`);
    if (!fits()) box.classList.add("wrap");
  }
  labelButtons(buttons, it.rows ? [] : it.toks);
  if (it.rows)
    buttons.forEach((b, i) => {
      b.dataset.key = i + 1;
    });
  return (e) => {
    const btn = byLabel(buttons, e);
    btn?.click();
    return !!btn;
  };
}

function fillTree(it, card, ctx) {
  const layout = treeLayout(it.tree);
  const vals = layout.nodes.map(() => "");
  const marks = [];
  const box = h("div", { class: "tree-scroll field-box" });
  let cur = 0;
  let wrong = false;
  card.append(box);
  const draw = () => {
    box.innerHTML = tree(layout, { vals, cur, marks });
    pad.ready(cur >= 0 && !!vals[cur]);
  };
  const pad = numberPad(card, ctx, {
    digit(d) {
      if (cur >= 0 && vals[cur].length < 7) vals[cur] += d;
      draw();
    },
    back() {
      if (cur >= 0) vals[cur] = vals[cur].slice(0, -1);
      draw();
    },
    ok() {
      if (cur < 0 || !vals[cur]) return;
      const ok = Number(vals[cur]) === layout.nodes[cur].v;
      const last = cur + 1 >= layout.nodes.length;
      if (!ok) wrong = true;
      marks[cur] = ctx.exam ? "set" : ok ? "ok" : "bad";
      if (last || (!ok && !ctx.exam)) {
        cur = -1;
        draw();
        return ctx.answer(!wrong);
      }
      if (!ctx.exam) tone(620 + cur * 110, 0, 0.09, "sine");
      cur++;
      draw();
      showPlace(card);
    },
  });
  draw();
  return pad.keys;
}

function columnTask(it, card, ctx) {
  const want = columnCalc(it.op, it.a, it.b);
  const { n } = want;
  const res = Array(n).fill("");
  const car = Array(n).fill(0);
  const box = h("div", { class: "column-box field-box" });
  let cur = n - 1;
  card.append(box);
  const ready = () => {
    const first = res.findIndex((x) => x !== "");
    return first >= 0 && res.slice(first).every((x) => x !== "");
  };
  const draw = () => {
    box.innerHTML = column(it.op, it.a, it.b, { input: { res, car, cur } });
    box.querySelectorAll(".digit").forEach((btn) =>
      btn.addEventListener("click", () => {
        if (ctx.busy()) return;
        cur = Number(btn.dataset.i);
        sound.tap();
        draw();
      }),
    );
    box.querySelectorAll(".carry").forEach((btn) =>
      btn.addEventListener("click", () => {
        if (ctx.busy()) return;
        const i = Number(btn.dataset.i);
        car[i] = car[i] ? 0 : 1;
        sound.tap();
        draw();
      }),
    );
    box.querySelector(`.carry[data-i="${cur}"]`)?.setAttribute("data-key", "↑");
    pad.ready(ready());
  };
  const pad = numberPad(card, ctx, {
    digit(d) {
      res[cur] = d;
      if (cur > 0) cur--;
      draw();
    },
    back() {
      if (res[cur] !== "") res[cur] = "";
      else if (cur < n - 1) res[++cur] = "";
      draw();
    },
    ok() {
      if (!ready()) return;
      const ok = checkMath(it, res.join(""));
      const carriesRight = want.carry.every((x, i) => x === (car[i] || 0));
      cur = -1;
      draw();
      ctx.answer(ok, { near: ok && !carriesRight ? T.carriesMissing : "" });
    },
  });
  draw();
  // Arrow keys: another column, up sets or clears the small 1.
  return (e) => {
    if (e.key === "ArrowUp") box.querySelector(`.carry[data-i="${cur}"]`)?.click();
    else if (e.key === "ArrowLeft" && cur > 0) {
      cur--;
      draw();
    } else if (e.key === "ArrowRight" && cur >= 0 && cur < n - 1) {
      cur++;
      draw();
    } else return pad.keys(e);
    return true;
  };
}

export const maths = { c: choice, m: multiple, n: number, b: build, f: find, r: fillTree, w: columnTask };
