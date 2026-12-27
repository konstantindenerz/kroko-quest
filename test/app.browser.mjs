/**
 * Plays the built app in a real browser: npm run test:browser
 * Runs without WebGL first (everything must work with still images and the 2D run), then once with the 3D stage.
 * Screenshots go to shots/app/. An argument runs only the steps whose name contains it.
 * Set KROKO_WEBGL=swiftshader on machines without a graphics card, KROKO_DIST to test a build in another folder.
 */
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { launch, serve } from "./app-cdp.mjs";
import { checkMath, columnCalc, rightAnswer, treeLayout } from "../src/core/maths.js";
import { givesAway, rightOf } from "../src/core/english.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const shots = join(root, "shots/app");
mkdirSync(shots, { recursive: true });

const only = process.argv[2];
let failed = 0;
async function step(name, fn) {
  if (only && !name.includes(only)) return;
  const start = Date.now();
  try {
    await fn();
    console.log(`ok   ${name} (${((Date.now() - start) / 1000).toFixed(1)} s)`);
  } catch (err) {
    failed++;
    console.log(`FAIL ${name}\n     ${String(err.stack || err).split("\n").slice(0, 9).join("\n     ")}`);
  }
}

const server = await serve(process.env.KROKO_DIST || join(root, "dist"), "/kroko-quest/");
const url = `${server.url}?test`;
const K = "window.__kroko";
const DAY0 = Math.floor(Date.now() / 864e5);

/** A saved state with one profile. */
const seed = (more = {}) => ({ app: "kroko-quest", v: 1, ts: 1, cur: "a", profiles: { a: { name: "Robin", mute: true, ...more } } });
const stars = (ids, perfect = false) => Object.fromEntries(ids.map((id) => [id, { stars: perfect ? 3 : 2, perfect }]));

async function open(browser, { state, size = [390, 844], reduced = true, voice = false } = {}) {
  const page = await browser.page(...size, { reduced });
  // The machine may or may not have voices; the test decides.
  await page.cmd("Page.addScriptToEvaluateOnNewDocument", { source: `
    window.spoken = [];
    window.SpeechSynthesisUtterance = function (text) { this.text = text; };
    speechSynthesis.getVoices = () => ${voice ? '[{ lang: "en-GB", localService: true, name: "Test" }]' : "[]"};
    speechSynthesis.speak = (u) => spoken.push(u.text);` });
  await page.goto(url);
  if (state) {
    await page.ev(`localStorage.setItem("kroko-quest-v1", ${JSON.stringify(typeof state === "string" ? state : JSON.stringify(state))})`);
    await page.reload();
  }
  return page;
}

async function finish(page) {
  assert.deepEqual(page.errors, [], "no errors in the console");
  const foreign = page.requests.filter((r) => !r.startsWith(server.url) && !/^(data|blob|about):/.test(r));
  assert.deepEqual(foreign, [], "no requests to other servers");
  await page.close();
}

const shot = (page, name) => page.shot(join(shots, `${name}.png`));
const view = (page) => page.ev(`${K}.view`);
const current = (page) => page.ev(`(() => { const it = ${K}.G?.cur; return it ? JSON.parse(JSON.stringify(it)) : null; })()`);
const press = (page, selector) => page.ev(`document.querySelector(${JSON.stringify(selector)}).click()`);

/** Opens an island from the map. */
async function island(page, id, { fresh = true, choice = "#normal" } = {}) {
  if (fresh) await page.goto(url);
  await page.ev(`(() => { const st = ${K}.cat.stations.${id}; document.querySelector('.level[data-level="' + (st.level ?? 2) + '"]').click(); })()`);
  await press(page, `.island[data-id="${id}"]`);
  await page.sleep(50);
  if (await page.ev(`!!document.querySelector("${choice}")`)) await press(page, choice);
  await page.sleep(50);
}

/** Answers the visible task. right: false answers wrongly. */
async function answer(page, right = true) {
  const it = await current(page);
  const tile = (text) => page.ev(`[...document.querySelectorAll(".tray .tile:not(.used)")].find((b) => b.dataset.v === ${JSON.stringify(text)}).click()`);
  const key = (k) => press(page, `.key[data-k="${k}"]`);
  const digits = async (text) => { for (const d of String(text)) await key(d); };

  if (it.t === "v" || it.t === "t") {
    const field = it.t === "v" ? "#word" : "#typed";
    await page.ev(`(() => { const f = document.querySelector("${field}"); f.value = ${JSON.stringify(right ? [].concat(it.ans)[0] : "zzz")}; f.form.requestSubmit(); })()`);
  } else if (it.t === "c" && !it.ma) {
    await page.ev(`[...document.querySelectorAll(".option:not(:disabled)")].find((b) => (b.textContent === ${JSON.stringify(rightOf(it))}) === ${right}).click()`);
  } else if (it.t === "b" && !it.ma) {
    const order = [].concat(it.ans)[0].split("|");
    if (!right) order.reverse();
    for (const text of order) await tile(text);
  } else if (it.t === "k") {
    const want = ((it.h % 12) * 60 + it.m + (right ? 0 : 30)) % 720;
    await page.ev(`(() => { const c = document.querySelector(".clock-drag"); document.activeElement?.blur();
      for (let i = 0; i < 200 && Number(c.getAttribute("aria-valuenow")) !== ${want}; i++) document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
      document.querySelector(".clock-row + .btn").click(); })()`);
  } else if (it.t === "c") {
    await press(page, right ? `.option[data-i="${it.right}"]` : `.option:not([data-i="${it.right}"])`);
  } else if (it.t === "m") {
    const good = [].concat(it.right);
    for (const i of right ? good : [it.opts.findIndex((_, k) => !good.includes(k))]) await press(page, `.option[data-i="${i}"]`);
    await press(page, "#check");
  } else if (it.t === "f") {
    const good = [].concat(it.right);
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

/** Plays the open round to its end. wrong: positions to miss; stop ends early. */
async function playRound(page, { wrong = [], stop = () => false } = {}) {
  const seen = [];
  for (let i = 0; i < 260; i++) {
    const s = await page.ev(`(() => { const G = ${K}.G, has = (q) => !!document.querySelector(q); return { view: ${K}.view, mode: G?.mode, i: G?.i, busy: G?.busy,
      sheet: has("#sheet:not([hidden]) #next"), begin: has("#card #begin"), over: has("#home, #text"), solved: has(".solved") }; })()`);
    if (s.view !== "play" || s.over) return seen;
    if (s.sheet) await press(page, "#next");
    else if (s.begin) await press(page, "#begin");
    else if (s.solved) await page.ev(`document.querySelector("#word").form.requestSubmit()`);
    else if (!s.busy) {
      seen.push(await answer(page, !wrong.includes(s.i)));
      if (stop(seen)) return seen;
    }
    await page.sleep(s.mode === "exam" ? 60 : 20);
  }
  throw new Error(`The round does not end: ${await page.ev(`JSON.stringify({ i: ${K}.G.i, n: ${K}.G.queue.length, busy: ${K}.G.busy, t: ${K}.G.cur?.t, mode: ${K}.G.mode })`)}`);
}

const inside = (page, selector) => page.ev(`(() => { const b = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight && b.left >= 0 && b.right <= innerWidth; })()`);

/* ---------- Without WebGL ---------- */

const flat = await launch();

await step("first start: choose a name, no preset profiles", async () => {
  const page = await open(flat, { reduced: false });
  assert.equal(await view(page), "welcome");
  assert.equal(await page.ev(`document.querySelectorAll(".legal a").length`), 2, "imprint and privacy are linked on the first screen");
  await page.sleep(1300);
  await shot(page, "390-welcome");
  await page.click("#begin");
  assert.equal(await view(page), "welcome", "an empty name is not accepted");
  assert.ok((await page.ev(`document.querySelector(".form-note").textContent`)).length);
  await page.click("#name");
  await page.type("Robin");
  await page.key("Enter");
  assert.equal(await view(page), "map");
  await page.sleep(600);
  await shot(page, "390-map-start");
  assert.equal(await page.ev(`document.querySelectorAll(".island").length`), 4);
  assert.ok(await page.ev("document.documentElement.scrollHeight <= innerHeight + 1"), "the map needs no scrolling");
  await page.click("#who");
  assert.deepEqual(await page.ev(`[...document.querySelectorAll(".legal a")].map((a) => a.getAttribute("href"))`), ["../legal-disclosure/", "../privacy-policy/"]);
  await page.reload();
  assert.equal(await view(page), "map");
  await finish(page);
});

await step("vocabulary: typed on the keyboard, help letter by letter, solution to copy", async () => {
  const page = await open(flat, { state: seed({ mute: false }), voice: true });
  await page.click('.level[data-level="2"]');
  await page.click('.island[data-id="s9"]');
  await page.sleep(100);
  if (await page.ev(`!!document.querySelector("#normal")`)) await page.click("#normal");
  await page.until(`document.querySelector("#word")`);
  const it = await current(page);
  assert.equal(it.t, "v");
  const word = [].concat(it.ans)[0];
  assert.equal(await page.ev("document.activeElement.id"), "word", "ready to type at once");
  assert.deepEqual(await page.ev(`["autocomplete", "autocorrect", "autocapitalize", "spellcheck"].map((a) => document.querySelector("#word").getAttribute(a))`), ["off", "off", "none", "false"]);
  assert.equal(await page.ev(`document.querySelectorAll(".tile").length`), 0, "no tiles");
  await shot(page, "390-vocab");

  await page.type(word.slice(0, -1));
  await page.key("Enter");
  await page.until(`document.querySelector(".letter.ok")`);
  assert.ok(await page.ev(`document.querySelectorAll(".letter:not(.ok)").length > 0`));
  assert.ok(!(await page.ev(`document.querySelector("#card").innerText.replace(/\\s/g, "").includes(${JSON.stringify(word.replace(/\s/g, ""))})`)), "the solution stays hidden");
  assert.equal(await page.ev(`${K}.p.it[${JSON.stringify(it.id)}].w`), 1);
  await shot(page, "390-vocab-compare");
  await page.type("qq");
  await page.key("Enter");
  await page.until(`document.querySelector(".letter.hint")`);
  await shot(page, "390-vocab-help");
  await page.type("qq");
  await page.key("Enter");
  await page.until(`document.querySelector(".word-help .solution")`);
  await shot(page, "390-vocab-copy");
  await page.type(await page.ev(`document.querySelector(".word-help .solution").textContent`));
  await page.key("Enter");
  await page.until(`document.querySelector(".solved")`);
  assert.equal(await page.ev(`${K}.G.queue.at(-1).id`), it.id, "a copied word returns at the end");
  assert.equal(await page.ev(`${K}.p.it[${JSON.stringify(it.id)}].c`), 0, "copying is not knowing");
  assert.ok((await page.ev("spoken.length")) > 0, "the word is spoken");
  await page.key("Enter");
  await page.until(`${K}.G.i === 1`);

  // Correct at once, with the capital letter and apostrophe a phone may produce
  const second = await current(page);
  const text = [].concat(second.ans)[0];
  await page.type(text[0].toUpperCase() + text.slice(1).replace("'", "’"));
  await page.key("Enter");
  await page.until(`document.querySelector(".solved")`);
  await shot(page, "390-vocab-right");
  assert.equal(await page.ev(`${K}.p.it[${JSON.stringify(second.id)}].c`), 1);

  // On-screen keyboard: only the upper half remains
  await page.key("Enter");
  await page.until(`${K}.G.i === 2`);
  await page.size(390, 420);
  await page.sleep(300);
  assert.ok(await page.ev(`document.querySelector(".view-play").classList.contains("keyboard")`));
  await shot(page, "390-vocab-keyboard");
  for (const sel of ["#card .hint", "#card .question", "#word", "#check"]) assert.ok(await inside(page, sel), `${sel} stays visible above the on-screen keyboard`);
  await page.size(390, 844);

  const at = await page.ev(`${K}.G.queue[${K}.G.i].id`);
  await page.reload();
  await page.click("#go");
  await page.until(`${K}.G?.cur`);
  assert.equal((await current(page)).id, at, "a reload continues with the same word");
  await playRound(page);
  assert.ok((await page.ev(`${K}.p.st.s9.stars`)) >= 1);
  await page.sleep(300);
  await shot(page, "390-result");
  await finish(page);
});

await step("english: every island, second try after the rule, no revealing transcripts", async () => {
  const page = await open(flat, { state: seed() });
  const types = new Set();
  for (const id of ["s1", "s2", "s3", "s4", "s5", "s6", "s7", "s8", "s10", "s11"]) {
    await island(page, id);
    if (id === "s1") {
      await shot(page, "390-task-english");
      await answer(page, false);
      await page.sleep(300);
      await shot(page, "390-task-wrong");
    }
    if (id === "s10" || id === "s11") await shot(page, `390-${id}`);
    const seen = await playRound(page, { wrong: id === "s8" ? [0, 1] : [], stop: () => false });
    seen.forEach((it) => types.add(it.t));
    if (id === "s11") assert.ok(!seen.some(givesAway), "no solution shown as a transcript");
    assert.ok(await page.ev(`${K}.p.st.${id}?.stars >= 1`), id);
  }
  assert.ok(["c", "b", "k", "v"].every((t) => types.has(t)), [...types].join());
  await finish(page);
});

await step("maths: every island, boss won and lost", async () => {
  const page = await open(flat, { state: seed({ subj: "ma" }) });
  const types = new Set();
  await press(page, '.island[data-id="m1"]');
  await page.sleep(100);
  await shot(page, "390-island-intro");
  for (let n = 1; n <= 12; n++) {
    await island(page, `m${n}`);
    const seen = await playRound(page, { wrong: n === 5 ? [1] : [] });
    seen.forEach((it) => types.add(it.t));
    assert.ok(seen.length >= 8, `m${n}`);
    assert.ok(await page.ev(`${K}.p.st.m${n}?.stars >= 1`), `m${n}`);
  }
  assert.deepEqual([...types].sort(), ["b", "c", "f", "m", "n", "r", "w"]);
  await island(page, "m5", { choice: "#boss" });
  await shot(page, "390-boss");
  await playRound(page);
  assert.equal(await page.ev(`${K}.p.st.m5.perfect`), true);
  await island(page, "m6", { choice: "#boss" });
  await playRound(page, { wrong: [0], stop: (list) => list.length === 1 });
  await page.sleep(100);
  await page.click("#next");
  await page.until(`document.querySelector("#begin")`);
  await shot(page, "390-boss-lost");
  await finish(page);
});

await step("maths: every task type fits the screen", async () => {
  for (const size of [[390, 844], [820, 1180]]) {
    const page = await open(flat, { size, state: seed({ subj: "ma" }) });
    const done = new Set();
    for (let n = 1; n <= 12 && done.size < 7; n++) {
      await island(page, `m${n}`);
      for (let i = 0; i < 10; i++) {
        const it = await current(page);
        if (!it || (await page.ev(`!!document.querySelector("#home")`))) break;
        assert.ok(await page.ev(`document.querySelector(".desk").scrollWidth <= innerWidth`), `${it.t} is too wide`);
        if (!done.has(it.t)) await shot(page, `${size[0]}-maths-${it.t}`);
        done.add(it.t);
        await answer(page);
        await page.sleep(40);
        await page.ev(`document.querySelector("#next")?.click()`);
        await page.sleep(40);
      }
    }
    assert.equal(done.size, 7);
    await finish(page);
  }
});

await step("rewards: chest, gear, surf by keys, swipe and buttons, high score", async () => {
  const page = await open(flat, { state: seed({ st: stars(["s1", "s2", "s3", "s4"]) }), reduced: false });
  await page.sleep(500);
  await shot(page, "390-map-chest");
  await page.click("#go");
  assert.equal(await view(page), "chest");
  await page.sleep(500);
  await page.click("#open");
  await page.sleep(300);
  await shot(page, "390-chest");
  assert.equal(await page.ev(`${K}.p.rw.games`), 5);
  assert.equal(await page.ev(`${K}.p.gear`), "headphones");
  await page.click("#to-surf");
  await page.sleep(400);
  await shot(page, "390-surf-start");
  await page.click("#to-gear");
  assert.equal(await page.ev(`document.querySelectorAll(".gear-item:not(:disabled)").length`), 1);
  await page.click(".gear-item:not(:disabled)");
  assert.equal(await page.ev(`${K}.p.gear`), null, "gear can be taken off");
  await page.click(".gear-item:not(:disabled)");
  assert.equal(await page.ev(`${K}.p.gear`), "headphones");
  await page.click("#back");
  await page.click("#start");
  assert.equal(await page.ev(`${K}.p.rw.games`), 4);
  await page.sleep(2500);
  await shot(page, "390-surf-2d");
  await page.key("ArrowLeft");
  await page.key("ArrowUp");
  await page.click("#right");
  await page.click("#jump");
  const touch = (type, x, y) => page.cmd("Input.dispatchTouchEvent", { type, touchPoints: x ? [{ x, y }] : [] });
  await touch("touchStart", 200, 400);
  await touch("touchMove", 280, 402);
  await touch("touchEnd");
  await page.click("#pause");
  assert.ok(await page.ev(`!document.querySelector(".pause-card").hidden`));
  await page.click("#go-on");
  await page.sleep(1500);
  await page.click("#pause");
  await page.click("#stop");
  await page.until(`document.querySelector("#result")`);
  const best = await page.ev(`${K}.p.rw.best`);
  assert.ok(best > 0);
  await page.sleep(300);
  await shot(page, "390-surf-result");
  await page.reload();
  assert.equal(await page.ev(`${K}.p.rw.best`), best, "the high score is saved");
  await finish(page);
});

await step("surf: a full run ends by itself", async () => {
  const page = await open(flat, { state: seed({ rw: { games: 1 } }) });
  await page.click("#surf");
  await page.click("#start");
  await page.until(`document.querySelector("#result")`, 90000);
  assert.ok(await page.ev(`document.querySelector("#start").disabled`), "no play is left");
  await finish(page);
});

await step("daily mix, writing island, finale, trophy", async () => {
  const islands = Array.from({ length: 11 }, (_, i) => `s${i + 1}`);
  const page = await open(flat, { state: seed({ st: stars(islands), rw: { chests: { "en-w1.1": 1, "en-w1.2": 1 } } }) });
  const write = (text) => page.ev(`(() => { const t = document.querySelector("#text"); t.value = ${JSON.stringify(text)}; t.dispatchEvent(new Event("input")); })()`);
  await page.click("#mix");
  await playRound(page);
  assert.equal(await page.ev(`${K}.p.rw.games`), 1);
  await page.sleep(100);
  await shot(page, "390-mix-result");

  await island(page, "s12");
  await write("my name is Robin. i like music and cats and dogs and long walks at night");
  await page.ev(`document.querySelectorAll(".check input").forEach((c) => c.click())`);
  await page.click("#text-check");
  assert.ok(await page.ev(`document.querySelectorAll(".findings li").length > 1`));
  await shot(page, "390-writing");
  const letter = "My name is Robin. I'm twelve years old. I'm from Germany. I like music and I have a dog. My favourite colour is blue.";
  await write(letter);
  await page.click("#text-check");
  await page.until(`${K}.p.st.s12`);

  await page.goto(url);
  await page.click("#go");
  assert.equal(await view(page), "chest");
  await page.click("#open");
  await page.click("#onward");
  await page.sleep(300);
  await shot(page, "390-map-finale");
  await page.click(".island.finale");
  await shot(page, "390-finale-intro");
  await page.click("#begin");
  const start = await playRound(page, { wrong: [1], stop: (list) => list.length === 6 });
  await page.sleep(400);
  await page.reload();
  await page.click("#go");
  await playRound(page, { wrong: [20] });
  assert.ok(await page.ev(`!!document.querySelector("#text")`), "the finale ends with the writing task");
  await write(`${letter} Bye!`);
  await page.click("#text-check");
  await page.until(`document.querySelector("#home")`);
  await page.sleep(200);
  await shot(page, "390-finale-result");
  const exam = await page.ev(`${K}.p.exams["en-w1"][0]`);
  assert.ok(exam.parts.length >= 3 && exam.pts < exam.total, JSON.stringify(exam));
  assert.equal(await page.ev(`${K}.p.it[${JSON.stringify(start[1].id)}].w`), 1, "a mistake from the finale is remembered");
  await press(page, "#home");
  await page.until(`${K}.view === "trophy"`);
  await page.sleep(300);
  await shot(page, "390-trophy");
  await page.click("#onward");
  await page.click("#worlds");
  await shot(page, "390-worlds");
  await page.click('.world-sign.done[data-world="en-w1"]');
  await page.click('.level[data-level="2"]');
  assert.equal(await page.ev(`document.querySelectorAll(".island").length`), 5, "a finished world stays playable");
  await finish(page);
});

await step("profiles: create, switch, rename, delete, dates, import", async () => {
  const page = await open(flat, { state: seed({ st: stars(["s1"]) }) });
  await page.click(".who");
  await page.click("#new-name");
  await page.type("Kim");
  await page.click("#add");
  assert.equal(await page.ev(`${K}.p.name`), "Kim");
  await page.click(".who");
  await shot(page, "390-profiles");
  await page.click(".profile:not(.on) .rename");
  await page.ev(`(() => { const f = document.querySelector(".profile form"); f.querySelector("input").value = "Robina"; f.requestSubmit(); })()`);
  assert.ok(await page.ev(`document.querySelector(".profiles").innerText.includes("Robina")`));
  await page.click(".profile:not(.on) .profile-pick");
  assert.equal(await page.ev(`${K}.p.name`), "Robina");
  await page.click(".who");
  await page.ev(`(() => { const d = document.querySelector("#date-en"); d.value = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10); d.dispatchEvent(new Event("change")); })()`);
  await page.click(".profile:not(.on) .remove");
  await page.sleep(100);
  await shot(page, "390-ask");
  await page.click("dialog .danger");
  await page.sleep(100);
  assert.equal(await page.ev(`Object.keys(${K}.db.profiles).length`), 1);
  const pick = (content) => page.ev(`(async () => { const f = document.querySelector("#import-file"), d = new DataTransfer(); d.items.add(new File([${JSON.stringify(content)}], "x.json")); f.files = d.files; f.dispatchEvent(new Event("change")); await new Promise((r) => setTimeout(r, 150)); })()`);
  await pick("nonsense");
  assert.ok((await page.ev(`document.querySelector("#import-note").textContent`)).length > 10);
  await pick(JSON.stringify({ v: 3, profiles: { z: { name: "Alt", st: { s13: { stars: 3, perfect: true } }, it: {} } } }));
  assert.ok(await page.ev(`Object.values(${K}.db.profiles).some((p) => p.name === "Alt" && p.st.s9.stars === 3)`));
  await page.click("#back");
  assert.ok(await page.ev(`!!document.querySelector(".tag")`), "the map counts the days");
  await finish(page);
});

await step("an unreadable state stays untouched", async () => {
  const page = await open(flat, { state: "{broken" });
  assert.equal(await view(page), "welcome");
  await shot(page, "390-broken");
  await page.click("#name");
  await page.type("Kim");
  await page.key("Enter");
  await page.click(".island");
  assert.equal(await page.ev(`localStorage.getItem("kroko-quest-v1")`), "{broken");
  await finish(page);
});

await step("learning report", async () => {
  const page = await open(flat, { state: seed({
    st: { ...stars(["s1", "s2"], true), ...stars(["s3"]) },
    log: [{ t: Date.now() - 1e7, s: "en", id: "s3", k: "isl", ok: 5, n: 7, miss: [] }],
  }) });
  await page.ev(`Object.values(${K}.cat.items).filter((i) => i.sid === "s3").slice(0, 2).forEach((i) => { ${K}.p.it[i.id] = { c: 0, w: 2, lw: ${DAY0 - 1}, d: 0 }; })`);
  await page.click(".who");
  await page.click("#report");
  await page.sleep(200);
  await shot(page, "390-report");
  assert.ok(await page.ev(`document.querySelector(".report-card").innerText.length > 200`));
  await page.size(820, 1180);
  await shot(page, "820-report");
  await finish(page);
});

await step("layout: no sideways scrolling, targets large enough, labels apart", async () => {
  for (const [w, h] of [[320, 640], [390, 844], [820, 1180], [1280, 800]]) {
    const page = await open(flat, { size: [w, h], state: seed({ st: stars(["s1", "s2", "s3", "s4"]), rw: { games: 2 } }) });
    const check = async (where) => {
      const small = await page.ev(`[...document.querySelectorAll("button, input:not([type=file]):not([type=checkbox])")].filter((e) => e.offsetParent && (e.offsetHeight < 43 || e.offsetWidth < 43)).map((e) => e.className + " " + e.offsetWidth + "x" + e.offsetHeight)`);
      assert.deepEqual(small, [], `${where} at ${w}`);
      assert.ok(await page.ev("document.documentElement.scrollWidth <= innerWidth"), `${where} at ${w} scrolls sideways`);
    };
    for (const level of [0, 2]) {
      await page.click(`.level[data-level="${level}"]`);
      await page.sleep(250);
      await check(`map ${level + 1}`);
      await shot(page, `${w}-map-${level + 1}`);
      const boxes = await page.ev(`[document.querySelector(".islands"), ...document.querySelectorAll(".island")].map((e, i) => { const b = e.getBoundingClientRect(); return i ? [b.left, b.top, b.right, b.bottom] : [0, document.querySelector(".top").getBoundingClientRect().bottom, innerWidth, document.querySelector(".deck").getBoundingClientRect().top]; })`);
      const [scene, ...labels] = boxes; // free water between head-up display and controls
      labels.forEach((a, i) => {
        assert.ok(a[0] >= scene[0] - 1 && a[1] >= scene[1] - 1 && a[2] <= scene[2] + 1 && a[3] <= scene[3] + 1, `label ${i} leaves the scene at ${w}, level ${level + 1}`);
        labels.slice(i + 1).forEach((b) => assert.ok(a[2] <= b[0] + 1 || b[2] <= a[0] + 1 || a[3] <= b[1] + 1 || b[3] <= a[1] + 1, `labels overlap at ${w}, level ${level + 1}`));
      });
    }
    await page.click("#surf");
    await check("surf");
    await page.click(".back");
    await page.click(".who");
    await check("profiles");
    await page.click(".back");
    await island(page, "s9", { fresh: false });
    await page.until(`document.querySelector("#word")`);
    await check("vocabulary");
    if (w >= 820) await shot(page, `${w}-vocab`);
    await finish(page);
    // Back on the map the open round has the longest text on the main button
    const again = await open(flat, { size: [w, h], state: seed({ st: stars(["s1"]) }) });
    await island(again, "s2", { fresh: false });
    await answer(again);
    await again.sleep(100);
    await again.goto(url);
    await again.until(`document.querySelector("#go")`);
    await again.sleep(300);
    assert.match(await again.ev(`document.querySelector("#go").innerText`), /von/);
    const cut = await again.ev(`[...document.querySelectorAll(".deck button")].filter((e) => { const b = e.getBoundingClientRect(); return b.left < 0 || b.right > innerWidth; }).map((e) => e.id || e.className)`);
    assert.deepEqual(cut, [], `controls inside the window at ${w}`);
    await finish(again);
  }
});

await step("full screen: switched on by the start button, never forced again", async () => {
  const page = await open(flat, { state: seed({ st: stars(["s1"]) }) });
  const full = () => page.ev("!!document.fullscreenElement");
  assert.equal(await full(), false);
  await page.click("#go");
  await page.until("!!document.fullscreenElement", 3000);
  await page.sleep(300);
  assert.equal(await page.ev("document.fullscreenElement === document.documentElement"), true, "the whole page, not only the canvas");
  assert.ok(await inside(page, ".hud .back") && await inside(page, "#board"), "display and board stay visible");
  await page.click(".hud .fullscreen");
  await page.until("!document.fullscreenElement", 3000);
  await page.click("#back");
  await page.click("#go");
  await page.sleep(400);
  assert.equal(await full(), false, "leaving is respected");
  await page.goto(url);
  await page.click("#go");
  await page.sleep(400);
  assert.equal(await full(), false, "also after a restart");
  const key = (target) => page.ev(`(() => { const e = new KeyboardEvent("keydown", { key: "f", bubbles: true, cancelable: true }); (${target}).dispatchEvent(e); return e.defaultPrevented; })()`);
  assert.equal(await key("document.body"), true, "F switches");
  await page.ev(`document.body.append(Object.assign(document.createElement("input"), { id: "probe" }))`);
  assert.equal(await key(`document.querySelector("#probe")`), false, "F is a letter while typing");
  await page.ev(`document.querySelector("#probe").remove()`);
  await finish(page);

  // A device without the function, or one that refuses: no button, no error
  for (const how of ["delete Element.prototype.requestFullscreen; delete Element.prototype.webkitRequestFullscreen;", "Element.prototype.requestFullscreen = () => Promise.reject(new TypeError('no'));"]) {
    const other = await flat.page(390, 844, { reduced: true });
    await other.cmd("Page.addScriptToEvaluateOnNewDocument", { source: how });
    await other.goto(url);
    await other.ev(`localStorage.setItem("kroko-quest-v1", ${JSON.stringify(JSON.stringify(seed()))})`);
    await other.reload();
    await other.click("#go");
    await other.sleep(300);
    assert.equal(await other.ev(`[...document.querySelectorAll(".fullscreen")].every((b) => b.hidden)`), true);
    await finish(other);
  }
});

await step("keyboard only: visible focus reaches the first island", async () => {
  const page = await open(flat, { state: seed() });
  let id = "";
  for (let i = 0; i < 25 && !id; i++) {
    await page.key("Tab");
    id = await page.ev(`document.activeElement.dataset.id || ""`);
  }
  assert.ok(id);
  assert.notEqual(await page.ev("getComputedStyle(document.activeElement).outlineStyle"), "none");
  await page.key("Enter");
  await page.until(`${K}.view === "play"`);
  await finish(page);
});

await flat.close();

/* ---------- With the 3D stage ---------- */

const deep = await launch({ webgl: process.env.KROKO_WEBGL || (process.platform === "darwin" ? "metal" : "swiftshader") });

await step("3D stage: map, task, chest and surf", async () => {
  for (const size of [[390, 844], [820, 1180]]) {
    const w = size[0];
    const page = await open(deep, { size, state: seed({ st: stars(["s1", "s2", "s3", "s4"]), gear: "shades" }), reduced: false });
    assert.equal(await page.ev(`${K}.p.gear`), null, "the shades are part of Kroko now");
    await page.until(`document.body.dataset.stage === "ready"`, 60000);
    await page.sleep(2000);
    await shot(page, `${w}-3d-map`);
    await page.click('.level[data-level="2"]');
    await page.sleep(2000);
    await shot(page, `${w}-3d-map-finale`);
    await page.click('.level[data-level="0"]');
    await page.click("#go");
    await page.until(`document.querySelector("#open") && !document.querySelector(".board.arriving")`, 6000);
    await page.sleep(500);
    await page.click("#open");
    await page.sleep(1500);
    await shot(page, `${w}-3d-chest`);
    await page.until(`!document.querySelector(".board.away")`, 9000);
    await page.sleep(400);
    await page.click("#to-surf");
    await page.until(`document.querySelector("#start") && !document.querySelector(".board.arriving")`, 6000);
    await page.sleep(500);
    await page.click("#start");
    await page.sleep(4000);
    await shot(page, `${w}-3d-surf`);
    await page.click("#pause");
    await page.click("#stop");
    await page.until(`document.querySelector("#result")`);
    await page.sleep(1500);
    await page.click("#back");
    await page.sleep(1500);
    await page.click('.level[data-level="0"]');
    await page.sleep(1600);
    await page.click('.island[data-id="s2"]');
    await page.until(`${K}.view === "play"`, 10000);
    await page.until(`!document.querySelector(".board.arriving")`, 6000);
    await page.sleep(500);
    if (await page.ev(`!!document.querySelector("#normal")`)) await page.click("#normal");
    await page.sleep(1200);
    await shot(page, `${w}-3d-task`);
    await answer(page);
    await page.sleep(300);
    await shot(page, `${w}-3d-right`);
    // The neon frame of the scene follows the board, and leaving flies back to the map
    assert.equal(await page.ev(`document.querySelector("#board").dataset.tone`), "good");
    await page.click("#back");
    await page.until(`document.querySelectorAll(".island.lit").length === 4`, 6000);
    await finish(page);
  }
});

await step("3D surfing: inside a level Kroko never leaves his board", async () => {
  const islands = Array.from({ length: 11 }, (_, i) => `s${i + 1}`);
  const page = await open(deep, { state: seed({ st: stars(islands), rw: { chests: { "en-w1.1": 1, "en-w1.2": 1, "en-w1.3": 1 } } }), reduced: false });
  // Looks ten times a second; two looks in a row on land inside a level count as a mistake
  await page.cmd("Page.addScriptToEvaluateOnNewDocument", { source: `window.dry = []; window.wet = 0; { let last = false; setInterval(() => {
    const where = window.__kroko?.view, at = document.querySelector("canvas.stage")?.dataset.kroko;
    if (!at || !["map", "play"].includes(where)) { last = false; return; }
    if (at === "surf") { wet++; last = false; } else { if (last) dry.push(where + " " + (window.__kroko.G?.mode || "")); last = true; } }, 100); }` });
  const check = async (what, least = 8) => {
    const [dry, wet] = await page.ev("[dry, wet]");
    assert.deepEqual([...new Set(dry)], [], `${what}: Kroko stands on land`);
    assert.ok(wet >= least, `${what}: watched for long enough (${wet})`);
    await page.ev("void (wet = 0)");
  };
  const arrived = async () => { await page.until(`!document.querySelector(".board.arriving")`, 6000); await page.sleep(500); };
  const fresh = async () => { await page.goto(url); await page.until(`document.body.dataset.stage === "ready"`, 60000); await page.sleep(600); };

  await fresh();
  await page.sleep(1200);
  await check("map");
  await island(page, "s2", { fresh: false, choice: "#none" });
  await arrived();
  await check("flight and introduction");
  await press(page, "#normal, #begin");
  await page.sleep(900);
  await answer(page, true);
  await page.sleep(1300);
  await check("stunt");
  await playRound(page, { wrong: [1, 2, 3] });
  await page.sleep(1500);
  await check("second try, repeated mistakes and result");
  await press(page, "#home");
  await page.sleep(1500);
  await check("way back");
  await page.click("#mix");
  await arrived();
  await playRound(page);
  await page.sleep(900);
  await check("daily mix");
  await fresh();
  await island(page, "s12", { fresh: false });
  await arrived();
  await check("writing task");
  await fresh();
  await page.click('.level[data-level="2"]');
  await page.sleep(1500);
  await page.click(".island.finale");
  await arrived();
  await press(page, "#begin");
  await playRound(page, { stop: (list) => list.length === 5 });
  await check("finale");
  await fresh();
  await page.ev(`[...document.querySelectorAll(".subject")].at(-1).click()`);
  await page.sleep(1600);
  await check("map of the other subject");
  await island(page, "m1", { fresh: false, choice: "#boss" });
  await arrived();
  await playRound(page, { stop: (list) => list.length === 3 });
  await page.sleep(900);
  await check("boss");
  await finish(page);
});

await deep.close();
await server.close();
console.log(failed ? `${failed} step(s) failed` : "All browser steps passed");
process.exitCode = failed ? 1 : 0;
