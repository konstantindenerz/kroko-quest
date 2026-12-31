/** Plays tasks in the browser tests: reads the open task and answers it right or wrong through the real controls. */
import assert from "node:assert/strict";
import { buildCatalog } from "../src/core/catalog.js";
import { extras, subjects } from "../src/content/index.js";
import { expand } from "../src/core/progress.js";
import { checkMath, columnCalc, rightAnswer, treeLayout } from "../src/core/maths.js";
import { rightOf } from "../src/core/english.js";

const K = "window.__kroko";

export const current = (page) =>
  page.ev(`(() => { const it = ${K}.G?.cur; return it ? JSON.parse(JSON.stringify(it)) : null; })()`);
export const press = (page, selector) => page.ev(`document.querySelector(${JSON.stringify(selector)}).click()`);

/** Answers the visible task. right: false answers wrongly; null when that is impossible. */
export async function answer(page, right = true) {
  const it = await current(page);
  const tile = (text) =>
    page.ev(
      `[...document.querySelectorAll(".tray .tile:not(.used)")].find((b) => b.dataset.v === ${JSON.stringify(text)}).click()`,
    );
  const key = (k) => press(page, `.key[data-k="${k}"]`);
  const digits = async (text) => {
    for (const d of String(text)) await key(d);
  };

  if (it.t === "v" || it.t === "t") {
    const field = it.t === "v" ? "#word" : "#typed";
    await page.ev(
      `
        (() => {
          const f = document.querySelector("${field}");
          f.value = ${JSON.stringify(right ? [].concat(it.ans)[0] : "zzz")};
          f.form.requestSubmit();
        })()
      `,
    );
  } else if (it.t === "c" && !it.ma) {
    await page.ev(
      `
        [...document.querySelectorAll(".option:not(:disabled)")]
          .find((b) => (b.textContent === ${JSON.stringify(rightOf(it))}) === ${right})
          .click()
      `,
    );
  } else if (it.t === "b" && !it.ma) {
    const order = [].concat(it.ans)[0].split("|");
    if (!right) order.reverse();
    for (const text of order) await tile(text);
    await press(page, "#check");
  } else if (it.t === "k") {
    const want = ((it.h % 12) * 60 + it.m + (right ? 0 : 30)) % 720;
    await page.ev(`
      (() => {
        const c = document.querySelector(".clock-drag");
        document.activeElement?.blur();
        for (let i = 0; i < 200 && Number(c.getAttribute("aria-valuenow")) !== ${want}; i++)
          document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
        document.querySelector(".clock-row + .btn").click();
      })()
    `);
  } else if (it.t === "c") {
    await press(page, right ? `.option[data-i="${it.right}"]` : `.option:not([data-i="${it.right}"])`);
  } else if (it.t === "m") {
    const good = [].concat(it.right);
    for (const i of right ? good : [it.opts.findIndex((_, k) => !good.includes(k))])
      await press(page, `.option[data-i="${i}"]`);
    await press(page, "#check");
  } else if (it.t === "f") {
    const good = [].concat(it.right);
    if (!right && good.length === it.toks.length) return null; // every part is right here
    await press(page, `.token[data-i="${right ? good[0] : it.toks.findIndex((_, k) => !good.includes(k))}"]`);
  } else if (it.t === "b") {
    const tiles = rightAnswer(it);
    assert.ok(checkMath(it, tiles));
    for (const text of right ? tiles : tiles.slice(0, 1)) await tile(text);
    await press(page, "#check");
  } else if (it.t === "n") {
    await digits(right ? it.ans : Number(it.ans) + 1);
    await key("ok");
  } else if (it.t === "r") {
    for (const node of treeLayout(it.tree).nodes) {
      await digits(right ? node.v : node.v + 1);
      await key("ok");
      if (!right) break;
    }
  } else if (it.t === "w") {
    const res = [...String(columnCalc(it.op, it.a, it.b).res)].reverse();
    await digits(right ? res.join("") : res.map((d) => (Number(d) + 1) % 10).join(""));
    await key("ok");
  }
  return it;
}

function kinds(variants) {
  const cat = buildCatalog(subjects, extras),
    found = {};
  const add = (it, sid) => {
    const n = JSON.stringify([it.q, it.hint, it.opts, it.toks, it.scene, it.rule, it.card]).length;
    // Words with a card are a kind of their own: the card with its sentences is the longest view of a word
    (found[`${it.ma ? "ma" : "en"}-${it.t}${it.scene ? `-${it.scene.k}` : ""}${it.card ? "-word" : ""}`] ??= []).push({
      n,
      sid,
      it: JSON.parse(JSON.stringify(it)),
    });
  };
  for (const it of Object.values(cat.items)) add(it, it.sid);
  for (const { skill, st } of Object.values(cat.skills))
    for (let i = 0; i < variants; i++) for (const it of expand(skill, st)) add(it, st.id);
  return Object.entries(found);
}

/** The longest tasks of every type in both subjects. */
export const longest = (count = 2) =>
  kinds(6).flatMap(([kind, list]) =>
    list
      .sort((a, b) => b.n - a.n)
      .slice(0, count)
      .map((x) => ({ kind, ...x })),
  );

/** Every task of every island in both subjects; generated ones with one example each. */
export const everything = () => kinds(1).flatMap(([kind, list]) => list.map((x) => ({ kind, ...x })));
