/** Maths task types: c, m, n, b, f, r and w. */
import { h } from "../dom.js";
import { icon } from "../icons.js";
import { sound, tone } from "../sound.js";
import { equationRow, maths as mx, token } from "../markup.js";
import { button } from "../parts.js";
import { T } from "../text.de.js";
import { asList, shuffle } from "../../core/util.js";
import { checkMath, columnCalc, mathTiles, treeLayout } from "../../core/maths.js";
import { column, tree } from "./scenes.js";

/** Number pad with matching keyboard keys. */
function numberPad(card, ctx, { digit, back, ok }) {
  const press = (k) => {
    if (ctx.busy()) return;
    if (k === "ok") return ok();
    sound.tap();
    if (k === "back") back();
    else digit(k);
  };
  const key = (k) => h("button", {
    type: "button", class: `key${k === "ok" ? " ok" : ""}`, data: { k }, onclick: () => press(k),
    "aria-label": k === "back" ? T.erase : null, html: k === "ok" ? T.ok : k === "back" ? icon("erase") : k,
  });
  const pad = h("div", { class: "pad" }, [..."123456789", "back", "0", "ok"].map(key));
  card.append(pad);
  const okKey = pad.querySelector(".ok");
  return {
    ready(on) { okKey.disabled = !on; },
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
  const buttons = order.map((i) => {
    const btn = h("button", { type: "button", class: "option", data: { i }, html: mx(it.opts[i]) });
    btn.addEventListener("click", () => {
      if (ctx.busy()) return;
      const ok = checkMath(it, i);
      if (ctx.exam) btn.classList.add("picked");
      else {
        btn.classList.add(ok ? "right" : "wrong");
        buttons[order.indexOf(it.right)]?.classList.add("right");
      }
      ctx.answer(ok);
    });
    return btn;
  });
  card.append(h("div", { class: `options${it.opts.some((o) => String(o).length > 16) ? " long" : ""}` }, buttons));
  return (e) => pressIndex(buttons, e);
}

function multiple(it, card, ctx) {
  const chosen = new Set();
  const right = new Set(asList(it.right));
  const buttons = it.opts.map((o, i) => {
    const btn = h("button", { type: "button", class: "option multi", "aria-pressed": "false", data: { i }, html: `<i class="tick">${icon("check")}</i><span>${mx(o)}</span>` });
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
  const done = button("primary", T.check, () => {
    if (ctx.busy() || !chosen.size) return;
    if (!ctx.exam) {
      buttons.forEach((btn, i) => {
        btn.classList.remove("picked");
        if (right.has(i)) btn.classList.add("right");
        else if (chosen.has(i)) btn.classList.add("wrong");
      });
    }
    ctx.answer(checkMath(it, [...chosen]));
  }, { id: "check" });
  done.disabled = true;
  card.append(h("div", { class: "options long" }, buttons), done);
  return (e) => pressIndex(buttons, e);
}

function number(it, card, ctx) {
  let value = "";
  const out = h("output", { class: "number", "aria-live": "polite" });
  card.append(h("div", { class: "number-row" }, out, it.unit ? h("span", { class: "unit" }, it.unit) : null));
  const draw = () => {
    out.textContent = value;
    pad.ready(!!value);
  };
  const pad = numberPad(card, ctx, {
    digit(d) { if (value.length < 9) value += d; draw(); },
    back() { value = value.slice(0, -1); draw(); },
    ok() { if (value) ctx.answer(checkMath(it, value)); },
  });
  draw();
  return pad.keys;
}

const KEY_ALIAS = { "*": "·", "-": "−", "/": ":" };

function build(it, card, ctx) {
  const placed = [];
  const line = h("div", { class: "answer-line", role: "group", "aria-label": T.yourTerm });
  const done = button("primary", T.check, () => {
    if (!ctx.busy() && placed.length) ctx.answer(checkMath(it, placed.map((p) => p.t)));
  }, { id: "check" });
  done.disabled = true;
  const tiles = shuffle(mathTiles(it)).map((t) => {
    const tile = h("button", { type: "button", class: "tile", data: { v: t }, html: token(t) });
    tile.addEventListener("click", () => {
      if (ctx.busy() || tile.classList.contains("used")) return;
      sound.tap();
      tile.classList.add("used");
      const copy = h("button", { type: "button", class: "tile", html: token(t) });
      const entry = { t, copy };
      placed.push(entry);
      line.append(copy);
      done.disabled = false;
      copy.addEventListener("click", () => {
        if (ctx.busy()) return;
        placed.splice(placed.indexOf(entry), 1);
        copy.remove();
        tile.classList.remove("used");
        done.disabled = !placed.length;
      });
    });
    return tile;
  });
  card.append(line, h("div", { class: "tray" }, tiles), done);
  return (e) => {
    if (e.key === "Backspace") {
      placed.at(-1)?.copy.click();
      return true;
    }
    if (e.key === "Enter" && ctx.settled()) {
      done.click();
      return true;
    }
    const want = KEY_ALIAS[e.key] || e.key;
    const tile = tiles.find((x) => !x.classList.contains("used") && x.dataset.v === want);
    tile?.click();
    return !!tile;
  };
}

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
  return null;
}

function fillTree(it, card, ctx) {
  const layout = treeLayout(it.tree);
  const vals = layout.nodes.map(() => "");
  const marks = [];
  const box = h("div", { class: "tree-scroll" });
  let cur = 0;
  let wrong = false;
  card.append(box);
  const draw = () => {
    box.innerHTML = tree(layout, { vals, cur, marks });
    pad.ready(cur >= 0 && !!vals[cur]);
  };
  const pad = numberPad(card, ctx, {
    digit(d) { if (cur >= 0 && vals[cur].length < 7) vals[cur] += d; draw(); },
    back() { if (cur >= 0) vals[cur] = vals[cur].slice(0, -1); draw(); },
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
  const box = h("div", { class: "column-box" });
  let cur = n - 1;
  card.append(box);
  const ready = () => {
    const first = res.findIndex((x) => x !== "");
    return first >= 0 && res.slice(first).every((x) => x !== "");
  };
  const draw = () => {
    box.innerHTML = column(it.op, it.a, it.b, { input: { res, car, cur } });
    box.querySelectorAll(".digit").forEach((btn) => btn.addEventListener("click", () => {
      if (ctx.busy()) return;
      cur = Number(btn.dataset.i);
      sound.tap();
      draw();
    }));
    box.querySelectorAll(".carry").forEach((btn) => btn.addEventListener("click", () => {
      if (ctx.busy()) return;
      const i = Number(btn.dataset.i);
      car[i] = car[i] ? 0 : 1;
      sound.tap();
      draw();
    }));
    pad.ready(ready());
  };
  const pad = numberPad(card, ctx, {
    digit(d) { res[cur] = d; if (cur > 0) cur--; draw(); },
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
  return pad.keys;
}

export const maths = { c: choice, m: multiple, n: number, b: build, f: find, r: fillTree, w: columnTask };
