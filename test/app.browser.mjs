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
import { answer, current, longest, press } from "./app-play.mjs";
import { givesAway, rightOf } from "../src/core/english.js";
import { columnCalc, rightAnswer, treeLayout } from "../src/core/maths.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const shots = join(root, "shots/app");
mkdirSync(shots, { recursive: true });

// KROKO_PART=flat or deep runs only the steps without or with the 3D scene, so that both can run at the same time
let phase = "flat";
const only = process.argv[2];
let failed = 0;
async function step(name, fn) {
  if (only && !name.includes(only)) return;
  if (process.env.KROKO_PART && process.env.KROKO_PART !== phase) return;
  const start = Date.now();
  try {
    await fn();
    console.log(`ok   ${name} (${((Date.now() - start) / 1000).toFixed(1)} s)`);
  } catch (err) {
    failed++;
    console.log(
      `FAIL ${name}\n     ${String(err.stack || err)
        .split("\n")
        .slice(0, 40)
        .join("\n     ")}`,
    );
  }
}

const server = await serve(process.env.KROKO_DIST || join(root, "dist"), "/kroko-quest/");
const url = `${server.url}?test`;
const K = "window.__kroko";
const DAY0 = Math.floor(Date.now() / 864e5);

/** A saved state with one profile. */
const seed = (more = {}) => ({
  app: "kroko-quest",
  v: 1,
  ts: 1,
  cur: "a",
  profiles: { a: { name: "Robin", mute: true, ...more } },
});
const stars = (ids, perfect = false) => Object.fromEntries(ids.map((id) => [id, { stars: perfect ? 3 : 2, perfect }]));

async function open(browser, { state, size = [390, 844], reduced = true, voice = false } = {}) {
  const page = await browser.page(...size, { reduced });
  // The machine may or may not have voices; the test decides.
  await page.cmd("Page.addScriptToEvaluateOnNewDocument", {
    source: `
    window.spoken = [];
    window.SpeechSynthesisUtterance = function (text) { this.text = text; };
    speechSynthesis.getVoices = () => ${voice ? '[{ lang: "en-GB", localService: true, name: "Test" }]' : "[]"};
    speechSynthesis.speak = (u) => spoken.push(u.text);`,
  });
  await page.goto(url);
  if (state) {
    await page.ev(
      `localStorage.setItem("kroko-quest-v1", ${JSON.stringify(typeof state === "string" ? state : JSON.stringify(state))})`,
    );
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

/** Chooses a world in the menu of the map. */
const toWorld = (page, id) => page.ev(`document.querySelector('.world-row[data-world="${id}"]').click()`);

/** Opens the profiles; on a phone they are behind the button with the figure. */
async function profiles(page) {
  if (await page.ev(`!!document.querySelector("#me")?.offsetParent`)) await page.click("#me");
  await page.click("#who");
}

/** Opens an island from the map. */
async function island(page, id, { fresh = true, choice = "#normal" } = {}) {
  if (fresh) await page.goto(url);
  await page.ev(
    `
      (() => {
        const st = ${K}.cat.stations.${id};
        document.querySelector('.level[data-level="' + (st.level ?? 2) + '"]').click();
      })()
    `,
  );
  await press(page, `.island[data-id="${id}"]`);
  await page.sleep(50);
  if (await page.ev(`!!document.querySelector("${choice}")`)) await press(page, choice);
  await page.sleep(50);
}

/** Plays the open round to its end. wrong: positions to miss; stop ends early. */
async function playRound(page, { wrong = [], stop = () => false } = {}) {
  const seen = [];
  for (let i = 0; i < 260; i++) {
    const s = await page.ev(`
        (() => {
          const G = ${K}.G,
            has = (q) => !!document.querySelector(q);
          return {
            view: ${K}.view,
            mode: G?.mode,
            i: G?.i,
            busy: G?.busy,
            sheet: has("#sheet:not([hidden]) #next"),
            begin: has("#card #begin"),
            over: has("#home, #text"),
            solved: has(".solved"),
          };
        })()
      `);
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
  throw new Error(
    `The round does not end: ${await page.ev(`JSON.stringify({ i: ${K}.G.i, n: ${K}.G.queue.length, busy: ${K}.G.busy, t: ${K}.G.cur?.t, mode: ${K}.G.mode })`)}`,
  );
}

const inside = (page, selector) =>
  page.ev(
    `
      (() => {
        const b = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
        return b.top >= 0 && b.bottom <= innerHeight && b.left >= 0 && b.right <= innerWidth;
      })()
    `,
  );

/* Without WebGL */

const flat = await launch();

await step("first start: choose a name, no preset profiles", async () => {
  const page = await open(flat, { reduced: false });
  assert.equal(await view(page), "welcome");
  assert.equal(
    await page.ev(`document.querySelectorAll(".legal a").length`),
    2,
    "imprint and privacy are linked on the first screen",
  );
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
  // The controls wait for the end of the first ride
  await page.until(`!document.querySelector(".view-map.sailing")`);
  assert.equal(await page.ev(`document.querySelectorAll(".island").length`), 4);
  assert.ok(await page.ev("document.documentElement.scrollHeight <= innerHeight + 1"), "the map needs no scrolling");
  await profiles(page);
  // Imprint and privacy are two taps away from the map, and so is the way back
  assert.deepEqual(await page.ev(`[...document.querySelectorAll(".legal a")].map((a) => a.getAttribute("href"))`), [
    "./impressum.html",
    "./datenschutz.html",
  ]);
  for (const file of ["impressum", "datenschutz"]) {
    await page.click(`.legal a[href="./${file}.html"]`);
    await page.until(`document.readyState === "complete" && location.pathname.endsWith("/${file}.html")`);
    assert.ok(await page.ev("document.documentElement.scrollWidth <= innerWidth"), `${file} fits the width`);
    await page.click('nav a[href="./"]');
    await page.until(`document.querySelector(".island")`);
    const saved = `JSON.parse(localStorage.getItem("kroko-quest-v1"))`;
    assert.equal(await page.ev(`Object.values(${saved}.profiles)[0].name`), "Robin", "the state survives the way back");
    await profiles(page);
  }
  await page.goto(url);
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
  assert.deepEqual(
    await page.ev(
      `
        ["autocomplete", "autocorrect", "autocapitalize", "spellcheck"].map((a) =>
          document.querySelector("#word").getAttribute(a),
        )
      `,
    ),
    ["off", "off", "none", "false"],
  );
  assert.equal(await page.ev(`document.querySelectorAll(".tile").length`), 0, "no tiles");
  await shot(page, "390-vocab");

  await page.type(word.slice(0, -1));
  await page.key("Enter");
  await page.until(`document.querySelector(".letter.ok")`);
  assert.ok(await page.ev(`document.querySelectorAll(".letter:not(.ok)").length > 0`));
  assert.notEqual(await page.ev(`[...document.querySelectorAll(".letter")].map((l) => l.textContent).join("")`), word);
  // Whole words only: "two" is no solution inside "Antwort"
  const whole = new RegExp(`(?<!\\p{L})${word.replace(/[^\p{L}\s]/gu, "\\$&")}(?!\\p{L})`, "u");
  assert.ok(
    !whole.test((await page.ev(`document.querySelector("#card").innerText`)).replace(/\s+/g, " ")),
    `the solution stays hidden: ${word}, ${await page.ev(`document.querySelector("#card").innerText`)}`,
  );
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
  await page.sleep(400); // a double press does not skip the solved word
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
  await page.sleep(400); // a double press does not skip the solved word
  await page.key("Enter");
  await page.until(`${K}.G.i === 2`);
  await page.size(390, 420);
  await page.sleep(300);
  assert.ok(await page.ev(`document.querySelector(".view-play").classList.contains("keyboard")`));
  await shot(page, "390-vocab-keyboard");
  for (const sel of ["#card .hint", "#card .question", "#word", "#check"])
    assert.ok(await inside(page, sel), `${sel} stays visible above the on-screen keyboard`);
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

await step("a way on from every task: reveal, pass, skip", async () => {
  const page = await open(flat, { state: seed() });
  await page.click('.level[data-level="0"]');
  const items = await page.ev(`
    (() => {
      const { items } = ${K}.cat, kinds = {};
      for (const it of Object.values(items)) (kinds[it.t] ||= it);
      return Object.values(kinds).map((it) => it.id);
    })()
  `);
  await island(page, "s1");
  const skills = await page.ev(`
    (() => {
      const kinds = {};
      for (const { skill } of Object.values(${K}.cat.skills)) {
        const it = [skill.gen()].flat()[0];
        kinds[it.t] ||= { ...it, ma: true, id: skill.key, key: skill.key, topic: "x" };
      }
      return Object.values(kinds);
    })()
  `);
  assert.ok(items.length >= 4 && skills.length >= 6, `${items.length} and ${skills.length} kinds of tasks`);
  const tasks = [
    ...items.map((id) => `${K}.cat.items[${JSON.stringify(id)}]`),
    ...skills.map((x) => JSON.stringify(x)),
  ];
  for (const size of [
    [320, 568],
    [390, 844],
    [1280, 800],
  ]) {
    await page.size(...size);
    for (const it of tasks) {
      await page.ev(`clearTimeout(${K}.G.timer); ${K}.G.i = 0; ${K}.showTask({ ...${it}, retry: false })`);
      await page.sleep(30);
      const kind = `${size[0]} ${await page.ev(`${K}.G.cur.t`)} ${await page.ev(`${K}.G.cur.id`)}`;
      assert.ok(await inside(page, "#reveal"), `${kind}: the button is visible`);
      const edge = await page.ev(
        `document.querySelector("#card").getBoundingClientRect().right - document.querySelector("#reveal").getBoundingClientRect().right`,
      );
      assert.ok(edge >= 0, `${kind}: the button is cut off`);
      await press(page, "#reveal");
      const on = `${K}.G.cur.t === "v" ? "#pass" : "#next"`;
      await page.sleep(30);
      assert.ok(await inside(page, await page.ev(on)), `${kind}: the way on is visible`);
      const before = await page.ev(`${K}.G.queue.length`);
      await press(page, await page.ev(on));
      assert.equal(await page.ev(`${K}.G.i`), 1, `${kind}: goes on`);
      assert.ok((await page.ev(`${K}.G.queue.length`)) <= before + 1, `${kind}: returns once at most`);
    }
  }
  await page.size(390, 844);

  // A whole round without a single answer ends, and so does the finale
  await island(page, "s9");
  for (let i = 0; i < 90 && !(await page.ev(`!!document.querySelector("#home")`)); i++) {
    await page.ev(
      `[...document.querySelectorAll("#begin, #next, #pass, #reveal")].find((b) => b.offsetParent)?.click()`,
    );
    await page.sleep(20);
  }
  assert.ok(await page.ev(`!!document.querySelector("#home")`), "a round of revealed tasks ends");
  assert.equal(await page.ev(`${K}.p.st.s9.stars`), 1);
  await island(page, "fin", { choice: "#begin" });
  assert.equal(await page.ev(`document.querySelector("#reveal").textContent`), "Überspringen");
  for (let i = 0; i < 90 && !(await page.ev(`!!document.querySelector("#text")`)); i++) {
    await page.ev(`document.querySelector("#reveal")?.click()`);
    assert.equal(await page.ev(`document.querySelectorAll("#sheet:not([hidden]), .solution").length`), 0);
    await page.sleep(300);
  }
  assert.ok(await page.ev(`!!document.querySelector("#text")`), "the finale can be skipped through");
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
  assert.ok(
    ["c", "b", "k", "v"].every((t) => types.has(t)),
    [...types].join(),
  );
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
  for (const size of [
    [390, 844],
    [820, 1180],
  ]) {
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
  assert.equal(await page.ev(`document.querySelectorAll(".gear-item.free").length`), 1);
  assert.equal(
    await page.ev(`[...document.querySelectorAll(".gear-pic")].every((i) => i.complete && i.naturalWidth > 0)`),
    true,
    "every part is a picture",
  );
  // Trying on a locked part shows it, but never keeps it
  await page.click('[data-gear="crown"]');
  assert.match(await page.ev(`document.querySelector("#gear-status").textContent`), /Anprobe: Krone/);
  assert.equal(await page.ev(`document.querySelectorAll(".gear-item.on").length`), 1);
  assert.equal(await page.ev(`${K}.p.gear`), "headphones", "his own part stays saved");
  await page.key("ArrowLeft");
  assert.equal(await page.ev("document.activeElement.dataset.gear"), "jacket2", "arrow keys lead through the parts");
  await page.click('[data-gear="crown"]');
  assert.match(
    await page.ev(`document.querySelector("#gear-status").textContent`),
    /trägt: Kopfhörer/,
    "a second tap ends it",
  );
  await page.click(".gear-item.free");
  assert.equal(await page.ev(`${K}.p.gear`), null, "gear can be taken off");
  await page.click(".gear-item.free");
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
  await page.ev("void (window.begun = performance.now())");
  await page.until(`document.querySelector("#result")`, 90000);
  const shown = await page.ev(`(performance.now() - window.begun) / 1000`);
  assert.ok(shown < 60, `a ride takes less than a minute: ${shown.toFixed(1)} s`);
  assert.ok(await page.ev(`!document.querySelector("#start")`), "no play is left");
  assert.match(await page.ev(`document.querySelector("#onward").innerText`), /^Weiter: /);
  await page.click("#onward");
  assert.equal(await view(page), "play");
  await page.goto(url);
  await page.click("#surf");
  assert.ok(await page.ev(`!document.querySelector("#get-play").disabled`), "a button leads to the next play");
  await page.click("#get-play");
  assert.equal(await view(page), "play");
  await finish(page);
});

await step("plays: two in a row, then a learning round; three good rounds bring one", async () => {
  const page = await open(flat, { state: seed({ rw: { games: 5 } }) });
  const ride = async () => {
    await page.click("#start");
    await page.sleep(500);
    await page.click("#pause");
    await page.click("#stop");
    await page.until(`document.querySelector("#result")`);
  };
  await page.click("#surf");
  await ride();
  assert.match(await page.ev(`document.querySelector("#onward").innerText`), /^Weiter: /);
  assert.ok(
    await page.ev(
      `
        ["#onward", "#start"].every((s) => {
          const b = document.querySelector(s).getBoundingClientRect(),
            c = document.querySelector(".card").getBoundingClientRect();
          return b.left >= c.left && b.right <= c.right;
        })
      `,
    ),
    "both buttons lie on the card",
  );
  assert.ok(
    await page.ev(
      `
        document.querySelector("#onward").offsetHeight >= document.querySelector("#start").offsetHeight &&
          document.querySelector("#start").innerText.trim() === "Noch mal surfen"
      `,
    ),
    "the way on is the main button",
  );
  await shot(page, "390-surf-again");
  await ride();
  const paused = async () => {
    assert.equal(await page.ev(`!!document.querySelector("#start")`), false);
    assert.ok(
      (await page.ev(`document.querySelector(".stock").innerText`)).includes(
        "Noch 3 Spiele. Erst eine Runde lernen, dann geht es weiter.",
      ),
    );
  };
  await paused();
  await shot(page, "390-surf-pause");
  await page.reload();
  await shot(page, "390-map-pause");
  await page.click("#surf");
  await paused();
  for (let i = 1; i <= 3; i++) {
    await island(page, "s2");
    await playRound(page);
    assert.ok(
      (await page.ev(`document.querySelector("#earned").innerText`)).includes(i < 3 ? `${i} von 3` : "1 Spiel"),
      await page.ev(`document.querySelector("#earned").innerText`),
    );
    if (i === 2) await shot(page, "390-result-earned");
    await press(page, "#home");
    await page.sleep(100);
    assert.equal(await page.ev(`document.querySelectorAll("#surf .pips .on").length`), i % 3);
  }
  assert.equal(await page.ev(`${K}.p.rw.games`), 4);
  await page.click("#surf");
  assert.ok(await page.ev(`!!document.querySelector("#start")`), "learning lifts the pause");
  await finish(page);
});

await step("surf stages: chosen before the ride, saved, locked until the finish", async () => {
  const page = await open(flat, { state: seed({ rw: { games: 5, stage: 2 } }) });
  await page.click("#surf");
  assert.deepEqual(
    await page.ev(
      `[...document.querySelectorAll(".stages button")].map((b) => [b.getAttribute("aria-checked"), b.disabled])`,
    ),
    [
      ["false", false],
      ["true", false],
      ["false", true],
    ],
  );
  await shot(page, "390-surf-stages");
  await page.click("#stage-1");
  assert.equal(await page.ev(`document.querySelector("#stage-1").getAttribute("aria-checked")`), "true");
  await page.click("#start");
  await page.sleep(500);
  await page.click("#pause");
  await page.click("#stop");
  await page.until(`document.querySelector("#result")`);
  assert.equal(await page.ev(`${K}.p.rw.stage`), 2, "a stopped ride opens nothing");
  await page.reload();
  assert.equal(await page.ev(`${K}.p.rw.stage`), 2, "the open stage is saved");
  await finish(page);
});

await step("daily mix, writing island, finale, trophy", async () => {
  const islands = Array.from({ length: 11 }, (_, i) => `s${i + 1}`);
  const page = await open(flat, {
    state: seed({ st: stars(islands), rw: { chests: { "en-w1.1": 1, "en-w1.2": 1 } } }),
  });
  const write = (text) =>
    page.ev(
      `
        (() => {
          const t = document.querySelector("#text");
          t.value = ${JSON.stringify(text)};
          t.dispatchEvent(new Event("input"));
        })()
      `,
    );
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
  const letter =
    "My name is Robin. I'm twelve years old. I'm from Germany. I like music and I have a dog. My favourite colour is blue.";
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
  assert.equal(
    await page.ev(`${K}.p.it[${JSON.stringify(start[1].id)}].w`),
    1,
    "a mistake from the finale is remembered",
  );
  await press(page, "#home");
  await page.until(`${K}.view === "trophy"`);
  await page.sleep(300);
  await shot(page, "390-trophy");
  await page.click("#onward");
  await page.click("#place");
  await shot(page, "390-place");
  // The next world is chosen now, the finished one stays in the menu
  assert.equal(await page.ev(`document.querySelector('.world-row[aria-pressed="true"]').dataset.world`), "en-w2");
  await page.click('.world-row[data-world="en-w1"]');
  await page.click('.level[data-level="2"]');
  assert.equal(await page.ev(`document.querySelectorAll(".island").length`), 5, "a finished world stays playable");
  await finish(page);
});

await step("menu of the map: worlds below their subject, one tap changes both", async () => {
  const seen = (q) =>
    `(() => { const e = document.querySelector('${q}'); return !!e?.checkVisibility({ visibilityProperty: true }); })()`;
  for (const [w, h] of [
    [260, 534],
    [320, 568],
    [390, 844],
    [844, 390],
    [1280, 800],
  ]) {
    const page = await open(flat, { size: [w, h], state: seed({ st: stars(["s1"]) }) });
    const at = `${w}x${h}: `;
    const place = () => page.ev(`document.querySelector("#place").innerText.replace(/\\s+/g, " ").trim()`);
    assert.match(await place(), /^Englisch · Welt 1$/, at);
    assert.equal(await page.ev(seen("#place-panel")), false, at + "closed at first");
    assert.equal(
      await page.ev(`document.querySelector("#place-panel .place-grade").textContent`),
      "Themen aus Klasse 5",
      at,
    );
    await page.click("#place");
    await page.sleep(80);
    if (w === 390 || w === 844) await shot(page, `${w}-place`);
    const menu = await page.ev(`
      [...document.querySelectorAll(".place-group")].map((g) => [
        g.querySelector("p").textContent,
        [...g.querySelectorAll(".world-row")].map((b) => b.dataset.world.slice(0, 2)),
      ])
    `);
    assert.deepEqual(menu, [
      ["Englisch", ["en", "en"]],
      ["Mathe", ["ma"]],
    ]);
    // Every row lies inside the window, is large enough and really gets the tap
    const bad = await page.ev(`
      [...document.querySelectorAll(".world-row")].filter((b) => {
        const r = b.getBoundingClientRect();
        const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return r.left < 0 || r.right > innerWidth || r.bottom > innerHeight || r.height < 44 || !b.contains(hit);
      }).map((b) => b.dataset.world)
    `);
    assert.deepEqual(bad, [], at + "rows out of reach");
    // The keyboard stays in the menu, Escape closes it and gives the focus back
    await page.key("ArrowDown");
    assert.equal(await page.ev("document.activeElement.dataset.world"), "en-w2", at);
    await page.key("Escape");
    assert.equal(await page.ev(seen("#place-panel")), false, at + "Escape");
    assert.equal(await page.ev("document.activeElement.id"), "place", at);
    // A tap beside the menu only closes it
    await page.click("#place");
    await page.ev(`document.elementFromPoint(innerWidth - 4, innerHeight - 4).click()`);
    assert.deepEqual([await page.ev(seen("#place-panel")), await view(page)], [false, "map"], at + "tap beside");
    for (const [id, name] of [
      ["ma-w1", "Mathe · Welt 1"],
      ["en-w2", "Englisch · Welt 2"],
    ]) {
      await page.click("#place");
      await page.click(`.world-row[data-world="${id}"]`);
      await page.sleep(80);
      assert.deepEqual([await page.ev(`${K}.world.id`), await place()], [id, name], at);
    }
    await page.reload();
    assert.equal(await place(), "Englisch · Welt 2", at + "the choice survives a restart");
    // Sound and profile: one tap away in a wide window, behind the figure on a phone
    const narrow = w < 600;
    assert.equal(await page.ev(seen("#sound")), !narrow, at + "sound");
    if (narrow) await page.click("#me");
    const mute = await page.ev(`${K}.p.mute`);
    await page.click("#sound");
    assert.equal(await page.ev(`${K}.p.mute`), !mute, at + "sound switches");
    if (w === 390) await shot(page, "390-me");
    await page.click("#who");
    assert.equal(await view(page), "profiles", at);
    await finish(page);
  }
});

await step("world 2: vocabulary by keyboard, own text and finale", async () => {
  const world2 = { world: { en: "en-w2" } };
  const page = await open(flat, { state: seed(world2) });
  await page.sleep(200);
  await shot(page, "390-w2-map");
  await press(page, '.island[data-id="en2s1"]');
  await page.sleep(100);
  await shot(page, "390-w2-intro");
  // From here on only the keyboard: the field has the focus, Enter checks and Enter goes on
  await page.key("Enter");
  let typed = 0;
  const seen = { card: 0, first: 0, word: 0 };
  for (let i = 0; i < 400 && !(await page.ev(`!!document.querySelector("#home")`)); i++) {
    const it = await current(page);
    const s = await page.ev(
      `({ sheet: !!document.querySelector("#sheet:not([hidden]) #next"), solved: !!document.querySelector(".solved"), focus: document.activeElement?.id })`,
    );
    if (s.sheet || s.solved) await page.key("Enter");
    else if (it?.t === "v") {
      // A card opens without the on-screen keyboard on a touch screen; the first key still lands in its field
      if (it.role !== "card") assert.equal(s.focus, "word", "the field has the focus without a tap");
      else assert.notEqual(s.focus, "word", "a card can be read before the keyboard opens");
      // A new word comes as a card first, then with its first letters, then without help
      const kind = it.role || (it.card ? "word" : "");
      if (kind === "card")
        assert.ok(!(await page.ev(`!!document.querySelector("#reveal")`)), "a card has nothing to reveal");
      if (kind === "first")
        assert.ok(await page.ev(`!!document.querySelector(".word-help .letter.hint")`), "the first letters are there");
      if (kind === "word") assert.ok(!(await page.ev(`!!document.querySelector(".word-help .letter")`)), "no help");
      // Flags say which language is given and which one is typed
      const flags = await page.ev(
        `[".question", ".card-de", ".word-line"].map((sel) => document.querySelector(sel + " > .flag")?.dataset.lang || "")`,
      );
      const given = kind === "card" || it.q.includes("___") ? "en" : "de";
      assert.deepEqual(flags, [given, kind === "card" ? "de" : "", "en"], `flags of ${it.q}`);
      await page.type(rightOf(it));
      typed++;
      if (kind && !seen[kind]++) await shot(page, `390-w2-${kind}`);
      if (it.q.includes("___") && it.printed) await shot(page, "390-w2-sentence");
      await page.key("Enter");
    } else if (it) await answer(page);
    await page.sleep(60);
  }
  assert.ok(typed >= 10, `ten words and sentences are typed, not ${typed}`);
  assert.deepEqual([seen.card, seen.first, seen.word], [5, 5, 5], "five new words: card, first and second question");
  await page.sleep(200);
  await shot(page, "390-w2-result");
  const st = await page.ev(`${K}.p.st.en2s1`);
  assert.deepEqual([st.stars, st.perfect], [3, false], "three stars, but gold needs every word");
  const result = await page.ev(`document.querySelector("#card").innerText`);
  assert.match(result, /Du kennst 5 von 22 Wörtern dieser Insel/);
  assert.match(result, /17 Wörter sind noch neu/);
  assert.match(result, /\d+ von \d+ beim ersten Versuch/);
  assert.ok(Number(/(\d+) von/.exec(result)[1]) < 12, "cards and first questions are not counted");

  // Two more packs on the same day, then the island suggests to go on tomorrow. Nothing is locked.
  for (const known of [10, 15]) {
    await island(page, "en2s1");
    await playRound(page);
    assert.equal(
      await page.ev(`${K}.cat.stations.en2s1.groups[0].items.filter((it) => ${K}.p.it[it.id]?.c > 0).length`),
      known,
    );
  }
  await island(page, "en2s1", { choice: "#none" });
  assert.equal(await page.ev(`document.querySelector("#begin").textContent`), "Morgen weiter");
  assert.match(
    await page.ev(`document.querySelector("#words").getAttribute("aria-label")`),
    /0 sicher, 15 gelernt, 7 neu/,
  );
  await shot(page, "390-w2-enough");
  await press(page, "#more");
  await page.sleep(100);
  // A wrong first question: the comparison, then the card again. Nothing is booked.
  let first = null;
  for (let i = 0; i < 20 && !first; i++) {
    const it = await current(page);
    if (it.role === "first") first = it;
    else {
      await answer(page);
      await page.sleep(60);
      await page.key("Enter");
      await page.sleep(60);
    }
  }
  for (const guess of ["zzz", "zzzz"]) {
    await page.ev(
      `(() => { const f = document.querySelector("#word"); f.value = "${guess}"; f.form.requestSubmit(); })()`,
    );
    await page.sleep(60);
  }
  assert.equal(await page.ev(`document.querySelector(".word-help .solution").textContent`), first.card.en);
  assert.ok(await page.ev(`!document.querySelector("#pass").hidden`), "the way on is there");
  assert.equal(await page.ev(`${K}.p.it[${JSON.stringify(first.id)}]`), undefined, "practice is not booked");
  await shot(page, "390-w2-card-again");
  // The round survives a restart with its cards
  await page.reload();
  await page.sleep(200);
  const run = await page.ev(`${K}.p.run.q.map((x) => x.role || "")`);
  assert.equal(run.filter((r) => r === "card").length, 5);
  assert.equal(run.filter((r) => r === "first").length, 5);

  await page.goto(url);
  await island(page, "en2s12", { choice: "#none" });
  await shot(page, "390-w2-choice");
  await page.click("#write");
  await page.ev(`
    (() => {
      const t = document.querySelector("#text");
      t.value = "Amira is eleven years old. She's a student at Coombe Dean. She likes maths. She plays tennis. Her hobbies are reading and music. She has a rabbit.";
      t.dispatchEvent(new Event("input"));
      document.querySelectorAll(".check input").forEach((c) => c.click());
    })()
  `);
  await shot(page, "390-w2-writing");
  await press(page, "#text-check");
  await page.until(`${K}.p.st.en2s12`);

  await page.goto(url);
  await island(page, "en2fin", { choice: "#begin" });
  await playRound(page);
  await page.until(`document.querySelector("#text")`);
  await shot(page, "390-w2-poster");
  const wide = await page.ev(`document.querySelector("#board").getBoundingClientRect().right - innerWidth`);
  assert.ok(wide <= 0, `the board of a long finale is ${wide} px too wide`);
  await page.ev(`
    (() => {
      const t = document.querySelector("#text");
      t.value = "Do you like music? Can you sing? Come and join our Samba Club! You can learn a cool dance. We meet in the Music area. It's on Monday at lunchtime.";
      t.dispatchEvent(new Event("input"));
    })()
  `);
  await press(page, "#text-check");
  await page.until(`document.querySelector("#home")`);
  const [exam] = await page.ev(`${K}.p.exams["en-w2"]`);
  assert.equal(exam.pts, exam.total, JSON.stringify(exam));
  await finish(page);
});

await step("profiles: create, switch, rename, delete, import", async () => {
  const page = await open(flat, { state: seed({ st: stars(["s1"]) }) });
  await profiles(page);
  await page.click("#new-name");
  await page.type("Kim");
  await page.click("#add");
  assert.equal(await page.ev(`${K}.p.name`), "Kim");
  await profiles(page);
  await shot(page, "390-profiles");
  await page.click(".profile:not(.on) .rename");
  await page.ev(
    `
      (() => {
        const f = document.querySelector(".profile form");
        f.querySelector("input").value = "Robina";
        f.requestSubmit();
      })()
    `,
  );
  assert.ok(await page.ev(`document.querySelector(".profiles").innerText.includes("Robina")`));
  await page.click(".profile:not(.on) .profile-pick");
  assert.equal(await page.ev(`${K}.p.name`), "Robina");
  await profiles(page);
  await page.click(".profile:not(.on) .remove");
  await page.sleep(100);
  await shot(page, "390-ask");
  await page.click("dialog .danger");
  await page.sleep(100);
  assert.equal(await page.ev(`Object.keys(${K}.db.profiles).length`), 1);
  await page.click("#more");
  const pick = (content) =>
    page.ev(
      `
        (async () => {
          const f = document.querySelector("#import-file"),
            d = new DataTransfer();
          d.items.add(new File([${JSON.stringify(content)}], "x.json"));
          f.files = d.files;
          f.dispatchEvent(new Event("change"));
          await new Promise((r) => setTimeout(r, 150));
        })()
      `,
    );
  await pick("nonsense");
  assert.ok((await page.ev(`document.querySelector("#import-note").textContent`)).length > 10);
  await pick(
    JSON.stringify({ v: 3, profiles: { z: { name: "Alt", st: { s13: { stars: 3, perfect: true } }, it: {} } } }),
  );
  assert.ok(await page.ev(`Object.values(${K}.db.profiles).some((p) => p.name === "Alt" && p.st.s9.stars === 3)`));
  await page.click("#back");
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
  const page = await open(flat, {
    state: seed({
      st: { ...stars(["s1", "s2"], true), ...stars(["s3"]) },
      log: [{ t: Date.now() - 1e7, s: "en", id: "s3", k: "isl", ok: 5, n: 7, miss: [] }],
    }),
  });
  await page.ev(
    `
      Object.values(${K}.cat.items)
        .filter((i) => i.sid === "s3")
        .slice(0, 2)
        .forEach((i) => {
          ${K}.p.it[i.id] = { c: 0, w: 2, lw: ${DAY0 - 1}, d: 0 };
        })
    `,
  );
  await profiles(page);
  await page.click("#report");
  await page.sleep(200);
  await shot(page, "390-report");
  assert.ok(await page.ev(`document.querySelector(".report-card").innerText.length > 200`));
  await page.size(820, 1180);
  await shot(page, "820-report");
  await finish(page);
});

await step("layout: no sideways scrolling, targets large enough, labels apart", async () => {
  for (const [w, h] of [
    [320, 640],
    [390, 844],
    [820, 1180],
    [1280, 800],
  ]) {
    const page = await open(flat, {
      size: [w, h],
      state: seed({ st: stars(["s1", "s2", "s3", "s4"]), rw: { games: 2 } }),
    });
    const check = async (where) => {
      const small = await page.ev(
        `
          [...document.querySelectorAll("button, input:not([type=file]):not([type=checkbox])")]
            .filter((e) => e.offsetParent && (e.offsetHeight < 43 || e.offsetWidth < 43))
            .map((e) => e.className + " " + e.offsetWidth + "x" + e.offsetHeight)
        `,
      );
      assert.deepEqual(small, [], `${where} at ${w}`);
      assert.ok(
        await page.ev("document.documentElement.scrollWidth <= innerWidth"),
        `${where} at ${w} scrolls sideways`,
      );
    };
    for (const level of [0, 2]) {
      await page.click(`.level[data-level="${level}"]`);
      await page.sleep(250);
      await check(`map ${level + 1}`);
      await shot(page, `${w}-map-${level + 1}`);
      const boxes = await page.ev(
        `
          [document.querySelector(".islands"), ...document.querySelectorAll(".island")].map((e, i) => {
            const b = e.getBoundingClientRect();
            return i
              ? [b.left, b.top, b.right, b.bottom]
              : [
                  0,
                  document.querySelector(".top").getBoundingClientRect().bottom,
                  innerWidth,
                  document.querySelector(".deck").getBoundingClientRect().top,
                ];
          })
        `,
      );
      const [scene, ...labels] = boxes; // free water between head-up display and controls
      labels.forEach((a, i) => {
        assert.ok(
          a[0] >= scene[0] - 1 && a[1] >= scene[1] - 1 && a[2] <= scene[2] + 1 && a[3] <= scene[3] + 1,
          `label ${i} leaves the scene at ${w}, level ${level + 1}`,
        );
        labels
          .slice(i + 1)
          .forEach((b) =>
            assert.ok(
              a[2] <= b[0] + 1 || b[2] <= a[0] + 1 || a[3] <= b[1] + 1 || b[3] <= a[1] + 1,
              `labels overlap at ${w}, level ${level + 1}`,
            ),
          );
      });
    }
    await page.click("#surf");
    await check("surf");
    await page.click("#back");
    await profiles(page);
    await check("profiles");
    await page.click("#back");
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
    const cut = await again.ev(
      `
        [...document.querySelectorAll(".deck button")]
          .filter((e) => {
            const b = e.getBoundingClientRect();
            return b.left < 0 || b.right > innerWidth;
          })
          .map((e) => e.id || e.className)
      `,
    );
    assert.deepEqual(cut, [], `controls inside the window at ${w}`);
    await finish(again);
  }
});

await step("no dead end: from every screen the visible exit, Escape and the back button lead to the map", async () => {
  const english = Array.from({ length: 11 }, (_, i) => `s${i + 1}`);
  const cleared = { st: stars(english), rw: { chests: { "en-w1.1": 1, "en-w1.2": 1, "en-w1.3": 1 } } };
  const click =
    (...all) =>
    async (page) => {
      for (const s of all) {
        await page.ev(`document.querySelector(${JSON.stringify(s)}).click()`);
        await page.sleep(80);
      }
    };
  const screens = {
    "surf without plays": [{}, click("#surf")],
    "surf with plays": [{ rw: { games: 3 } }, click("#surf")],
    "surf, running": [{ rw: { games: 3 } }, click("#surf", "#start")],
    "surf, paused": [{ rw: { games: 3 } }, click("#surf", "#start", "#pause")],
    "gear after surf": [{}, click("#surf", "#to-gear")],
    "gear after profiles": [{}, click(".who", "#to-gear")],
    "empty profile": [{}, click(".who")],
    more: [{}, click(".who", "#more")],
    "home screen": [{}, click(".who", "#more", "#homescreen")],
    report: [{}, click(".who", "#report")],
    introduction: [{}, (page) => island(page, "s2", { fresh: false, choice: "none" })],
    task: [{}, (page) => island(page, "s2", { fresh: false })],
    feedback: [
      {},
      async (page) => {
        await island(page, "s2", { fresh: false });
        await answer(page);
      },
    ],
    boss: [{ st: stars(["s2"]) }, (page) => island(page, "s2", { fresh: false, choice: "#boss" })],
    chest: [{ st: stars(["s1", "s2", "s3", "s4"]) }, click("#go")],
    "last island": [cleared, (page) => island(page, "fin", { fresh: false, choice: "none" })],
  };
  const ways = {
    "visible exit": async (page) => {
      const e = await page.ev(`
          (() => {
            const e = [
              "dialog[open] .danger",
              "dialog[open] button",
              ".pause-card:not([hidden]) #stop",
              "#back",
              "#pause",
              "#home",
              "#to-map",
            ]
              .map((q) => document.querySelector(q))
              .find((x) => x?.offsetParent);
            if (!e) return null;
            const b = e.getBoundingClientRect();
            const r = {
              id: e.id,
              w: b.width,
              h: b.height,
              seen: b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight,
              label: e.innerText.trim() || e.ariaLabel,
              board: !!e.closest(".board"),
            };
            e.click();
            return r;
          })()
        `);
      assert.ok(e, "no exit to be seen");
      assert.ok(e.seen && e.w >= 43 && e.h >= 43 && e.label, JSON.stringify(e));
    },
    Escape: (page) => page.key("Escape"),
    "back button": (page) => page.ev("history.back()"),
  };
  const trouble = [];
  for (const size of [
    [320, 600],
    [1280, 800],
  ])
    for (const [name, [state, go]] of Object.entries(screens))
      for (const [way, leave] of Object.entries(ways)) {
        const page = await open(flat, { size, state: seed(state) });
        try {
          await go(page);
          assert.notEqual(await view(page), "map");
          let steps = 0;
          while ((await view(page)) !== "map" && steps < 5) {
            await leave(page);
            steps++;
            await page.sleep(180);
          }
          assert.equal(await view(page), "map", `still on ${await view(page)} after ${steps} steps`);
          if (["task", "feedback"].includes(name))
            assert.ok(
              await page.ev(`${K}.p.run || document.querySelector("#go").innerText.includes("von")`),
              "the round is kept",
            );
        } catch (err) {
          trouble.push(`${size.join("x")} ${name}, ${way}: ${err.message.split("\n")[0]}`);
        }
        await finish(page);
      }
  // A tap beside the board closes a menu, but never a task
  for (const [name, closes] of [
    ["surf without plays", true],
    ["empty profile", true],
    ["report", true],
    ["task", false],
    ["introduction", false],
  ]) {
    const page = await open(flat, { size: [1280, 800], state: seed() });
    await screens[name][1](page);
    await page.sleep(300);
    for (const type of ["mousePressed", "mouseReleased"])
      await page.cmd("Input.dispatchMouseEvent", { type, x: 40, y: 600, button: "left", clickCount: 1 });
    await page.sleep(200);
    if (((await view(page)) === "map") !== closes) trouble.push(`tap beside the board: ${name}`);
    await finish(page);
  }
  assert.deepEqual(trouble, []);
});

await step("full screen: switched on by the start button, never forced again", async () => {
  const page = await open(flat, { state: seed({ st: stars(["s1"]) }) });
  const full = () => page.ev("!!document.fullscreenElement");
  assert.equal(await full(), false);
  await page.click("#go");
  await page.until("!!document.fullscreenElement", 3000);
  await page.sleep(300);
  assert.equal(
    await page.ev("document.fullscreenElement === document.documentElement"),
    true,
    "the whole page, not only the canvas",
  );
  assert.ok((await inside(page, "#back")) && (await inside(page, "#board")), "display and board stay visible");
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
  const key = (target) =>
    page.ev(
      `
        (() => {
          const e = new KeyboardEvent("keydown", { key: "f", bubbles: true, cancelable: true });
          ${target}.dispatchEvent(e);
          return e.defaultPrevented;
        })()
      `,
    );
  assert.equal(await key("document.body"), true, "F switches");
  await page.ev(`document.body.append(Object.assign(document.createElement("input"), { id: "probe" }))`);
  assert.equal(await key(`document.querySelector("#probe")`), false, "F is a letter while typing");
  await page.ev(`document.querySelector("#probe").remove()`);
  await finish(page);

  // A device without the function, or one that refuses: no button, no error
  for (const how of [
    "delete Element.prototype.requestFullscreen; delete Element.prototype.webkitRequestFullscreen;",
    "Element.prototype.requestFullscreen = () => Promise.reject(new TypeError('no'));",
  ]) {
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

await step("focus alone moves nothing; the compact layout needs an open on-screen keyboard", async () => {
  const PLACE = `
    [".board", ".figure", ".brand", ".hud", "input:not([type=file]), textarea"].flatMap((q) => {
      const b = document.querySelector(q)?.getBoundingClientRect();
      return b ? [b.x, b.y, b.width, b.height] : [0, 0, 0, 0];
    })
  `;
  const FIELD = `document.querySelector("#app input:not([type=file]), #app textarea")`;
  const long = longest(1),
    screens = {
      welcome: [null, async () => {}],
      profiles: [seed(), (page) => profiles(page)],
      rename: [
        seed(),
        async (page) => {
          await profiles(page);
          await page.click(".rename");
        },
      ],
      vocabulary: [
        seed({ st: stars(["s1", "s2", "s3", "s4", "s5", "s6", "s7", "s8"]) }),
        (page) => island(page, "s9", { fresh: false }),
      ],
      typed: [
        seed(),
        async (page) => {
          await island(page, "s1", { fresh: false });
          await page.ev(`${K}.showTask(${JSON.stringify(long.find((x) => !x.it.ma && x.it.t === "t").it)})`);
        },
      ],
      writing: [
        seed({ st: stars(Array.from({ length: 11 }, (_, i) => `s${i + 1}`)) }),
        (page) =>
          page.ev(
            `
              (() => {
                const st = Object.values(${K}.cat.stations).find((s) => s.write);
                document.querySelector('.level[data-level="' + st.level + '"]').click();
                setTimeout(() => document.querySelector('.island[data-id="' + st.id + '"]').click(), 60);
              })()
            `,
          ),
      ],
    };
  for (const size of [
    [320, 568],
    [390, 844],
    [844, 390],
    [800, 500],
    [1280, 800],
  ])
    for (const [name, [state, go]] of Object.entries(screens)) {
      const page = await open(flat, { size, state });
      if (!state) {
        await page.ev("localStorage.clear()");
        await page.reload();
      }
      await go(page);
      await page.until(`!!${FIELD}`);
      await page.sleep(350);
      await page.ev(`${FIELD}.blur()`);
      await page.sleep(80);
      const before = await page.ev(PLACE);
      await page.ev(`${FIELD}.focus({ preventScroll: true })`);
      await page.sleep(300);
      const after = await page.ev(PLACE);
      before.forEach((v, i) =>
        assert.ok(
          Math.abs(v - after[i]) <= 1,
          `${name} ${size.join("x")}: ${JSON.stringify(before)} became ${JSON.stringify(after)}`,
        ),
      );
      if (name === "welcome") {
        await page.click("#begin");
        await page.sleep(100);
        const noted = await page.ev(PLACE);
        before.forEach((v, i) =>
          assert.ok(Math.abs(v - noted[i]) <= 1, `welcome ${size.join("x")}: the note moves something`),
        );
      }
      await finish(page);
    }
});

await step("nothing to read is skipped: explanations stay until the player moves on", async () => {
  const page = await open(flat, { size: [1280, 800], state: seed({ st: stars(["s1"]) }) });
  await island(page, "s1", { fresh: false });
  const at = () => page.ev(`${K}.G.i`);
  const put = (it) =>
    page.ev(`clearTimeout(${K}.G.timer); ${K}.G.streak = 0; ${K}.G.i = 0; ${K}.showTask(${JSON.stringify(it)})`);
  const all = longest(1).map((x) => x.it),
    kinds = [
      all.find((x) => !x.ma && x.t === "c" && x.rule),
      all.find((x) => !x.ma && x.t === "t" && x.rule),
      all.find((x) => x.ma && x.t === "n" && x.why),
      all.find((x) => x.ma && x.t === "c" && x.why),
    ].filter(Boolean);
  assert.ok(kinds.length >= 3);
  for (const it of kinds)
    for (const key of ["Enter", " ", "ArrowRight"]) {
      if (key !== "Enter" && it.t === "t") continue; // there the focus stays in the text field
      await put(it);
      const i = await at();
      await answer(page);
      await page.key(key); // a second press in the same moment
      await page.key(key);
      assert.equal(await at(), i, `${it.id}: skipped by a double press`);
      await page.sleep(key === "Enter" ? 6200 : 500);
      assert.ok(
        await page.ev(
          `!document.querySelector("#sheet").hidden && document.querySelector("#sheet").innerText.length > 20`,
        ),
        `${it.id}: explanation is gone`,
      );
      assert.equal(await at(), i);
      await page.ev(`document.activeElement.matches("input") || document.activeElement.blur()`);
      await page.key(key);
      await page.key(key);
      await page.sleep(120);
      assert.equal(await at(), i + 1, `${it.id}: ${JSON.stringify(key)} moves on by exactly one task`);
    }
  await finish(page);
});

/** Answers the open task with keys alone. */
async function typeAnswer(page) {
  const it = await current(page),
    key = (k) => page.key(k);
  const text = async (t) => {
    for (const c of String(t)) await key(c);
  };
  const label = (sel) => page.ev(`document.querySelector(${JSON.stringify(sel)})?.dataset.key`);
  const nth = (pick) => page.ev(`[...document.querySelectorAll(".option")].findIndex((b) => ${pick}) + 1`);
  const byText = (t) =>
    page.ev(
      `[...document.querySelectorAll(".tray .tile:not(.used)")].find((b) => b.dataset.v === ${JSON.stringify(t)}).dataset.key`,
    );
  if (it.t === "v" || it.t === "t") {
    await page.type([].concat(it.ans)[0]);
    return key("Enter");
  }
  if (it.t === "c")
    return key(
      String(await nth(it.ma ? `b.dataset.i === "${it.right}"` : `b.textContent === ${JSON.stringify(rightOf(it))}`)),
    );
  if (it.t === "m") {
    for (const i of [].concat(it.right)) await key(String(i + 1));
    return key("Enter");
  }
  if (it.t === "f") return key(await label(`.token[data-i="${[].concat(it.right)[0]}"]`));
  if (it.t === "b") {
    const parts = it.ma ? rightAnswer(it) : [].concat(it.ans)[0].split("|");
    await key(await byText(parts[0]));
    await key("Backspace"); // takes the last part back
    assert.equal(await page.ev(`document.querySelectorAll(".answer-line .tile").length`), 0);
    for (const t of parts) await key(await byText(t));
    return key("Enter");
  }
  if (it.t === "n") {
    await text(it.ans);
    return key("Enter");
  }
  if (it.t === "k") {
    const want = (it.h % 12) * 60 + it.m;
    for (
      let i = 0;
      i < 200 &&
      (await page.ev(`Number(document.querySelector(".clock-drag").getAttribute("aria-valuenow"))`)) !== want;
      i++
    )
      await key("ArrowRight");
    return key("Enter");
  }
  if (it.t === "r") {
    for (const node of treeLayout(it.tree).nodes) {
      await text(node.v);
      await key("Enter");
    }
    return;
  }
  if (it.t === "w") {
    await text([...String(columnCalc(it.op, it.a, it.b).res)].reverse().join(""));
    return key("Enter");
  }
}

await step("keyboard only: a whole round in both subjects, from the map and back", async () => {
  for (const [subject, level, ids] of [
    ["en", 0, ["s2", "s3"]],
    ["en", 2, ["s9"]],
    ["ma", 0, ["m2"]],
    ["ma", 1, ["m6"]],
  ])
    for (const id of ids) {
      const page = await open(flat, { size: [1280, 800], state: seed({ st: stars(["s1", "s2", "m1", "m2"]) }) });
      if (subject === "ma") await toWorld(page, "ma-w1");
      await page.ev("document.activeElement.blur()");
      for (
        let i = 0;
        i < 4 && (await page.ev(`Number(document.querySelector(".level[aria-current]").dataset.level)`)) !== level;
        i++
      ) {
        await page.key(
          (await page.ev(`Number(document.querySelector(".level[aria-current]").dataset.level)`)) < level
            ? "ArrowRight"
            : "ArrowLeft",
        );
        await page.sleep(250);
      }
      for (let i = 0; i < 8 && (await page.ev("document.activeElement.dataset.id")) !== id; i++)
        await page.key("ArrowDown");
      assert.equal(await page.ev("document.activeElement.dataset.id"), id, "arrows reach the island");
      await page.key("Enter");
      await page.until(`${K}.view === "play"`);
      await page.sleep(400);
      if (!(await page.ev(`!!${K}.G.cur`))) await page.key("Enter");
      let n = 0;
      for (let i = 0; i < 400; i++) {
        const s = await page.ev(
          `
            (() => {
              const G = ${K}.G;
              return { over: !G || !!document.querySelector("#home"), busy: G?.busy, i: G?.i, id: G?.cur?.id };
            })()
          `,
        );
        if (s.over) break;
        await page.sleep(380);
        if (s.busy) await page.key("Enter");
        else {
          await typeAnswer(page);
          n++;
        }
        await page.sleep(60);
      }
      assert.ok(
        n >= 5 && (await page.ev(`!!document.querySelector("#home")`)),
        `${id}: the round ends after ${n} tasks`,
      );
      assert.ok(await page.ev(`${K}.p.st.${id}.stars === 3`), `${id}: everything right`);
      await page.sleep(400);
      for (let i = 0; i < 4 && (await view(page)) !== "map"; i++) {
        await page.key("Escape");
        await page.sleep(250);
      }
      assert.equal(await view(page), "map");
      await finish(page);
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
phase = "deep";

/* With the 3D stage */

const deep = await launch({
  webgl: process.env.KROKO_WEBGL || (process.platform === "darwin" ? "metal" : "swiftshader"),
});

await step("3D surf: without its code the ride is drawn in 2D", async () => {
  const page = await open(deep, { state: seed({ rw: { games: 2 } }), reduced: false });
  await page.cmd("Network.setBlockedURLs", { urls: ["*surf-view*"] });
  await page.reload();
  await page.until(`document.body.dataset.stage === "ready"`, 60000);
  await page.click("#surf");
  await page.click("#start");
  await page.until(`document.querySelector(".surf-2d")`);
  await page.sleep(600);
  await shot(page, "390-surf-2d-fallback");
  await page.key("ArrowUp");
  await page.click("#pause");
  await page.click("#stop");
  await page.until(`document.querySelector("#result")`);
  assert.equal(await page.ev(`${K}.p.rw.games`), 1, "the ride counts");
  assert.deepEqual(
    page.errors.filter((e) => !e.includes("ERR_BLOCKED")),
    [],
  );
  await page.close();
});

await step("3D surf: the growing score stays in the picture and off the lives", async () => {
  for (const size of [
    [390, 844],
    [844, 390],
    [1280, 720],
  ]) {
    const page = await open(deep, { size, state: seed({ rw: { games: 2 } }), reduced: false });
    await page.until(`document.body.dataset.stage === "ready"`, 60000);
    await page.click("#surf");
    await page.click("#start");
    const box = (q) => page.ev(`document.querySelector("${q}").getBoundingClientRect().toJSON()`);
    for (const points of ["2393", "48888"]) {
      await page.ev(`(() => {
        const el = document.querySelector(".run-score");
        el.textContent = "${points}";
        el.classList.add("bump");
        const [a] = el.getAnimations();
        a.pause();
        a.currentTime = 135;
      })()`);
      const [score, lives, pause] = [await box(".run-score"), await box(".lives"), await box("#pause")];
      assert.ok(score.left >= 0 && score.top >= 0, `${points} at ${size}: ${score.left}, ${score.top}`);
      assert.ok(score.bottom + 4 <= lives.top && score.right < pause.left, `${points} at ${size} covers something`);
    }
    await finish(page);
  }
});

await step("3D surf: leaving before the ride has loaded gives the play back", async () => {
  const page = await open(deep, { state: seed({ rw: { games: 2 } }), reduced: false });
  await page.until(`document.body.dataset.stage === "ready"`, 60000);
  await page.click("#surf");
  await page.ev(`void (${K}.stage.loadSurf = () => new Promise((resolve) => (window.arrive = resolve)))`);
  await page.click("#start");
  assert.deepEqual(await page.ev(`[${K}.view, ${K}.p.rw.games, ${K}.p.rw.row]`), ["run", 1, 1]);
  await page.key("Escape");
  await page.until(`${K}.view === "surf"`);
  assert.equal(await page.ev(`document.querySelectorAll("#stock .on").length`), 2, "the page shows it at once");
  assert.deepEqual(await page.ev(`[${K}.p.rw.games, ${K}.p.rw.row, ${K}.p.rw.plays]`), [2, 0, 0]);
  await page.ev("arrive()");
  await page.sleep(300);
  assert.notEqual(await page.ev(`${K}.stage.stats().mode`), "surf", "a late arrival starts nothing");
  await page.reload();
  assert.equal(await page.ev(`${K}.p.rw.games`), 2, "and it is saved");
  await finish(page);
});

await step("3D stage: map, task, chest and surf", async () => {
  for (const size of [
    [390, 844],
    [820, 1180],
  ]) {
    const w = size[0];
    const page = await open(deep, {
      size,
      state: seed({ st: stars(["s1", "s2", "s3", "s4"]), gear: "shades" }),
      reduced: false,
    });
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

/** Where Kroko's whole outline, the board and the bubble are on screen. */
const SEEN = `
  (() => {
    const s = ${K}.stage,
      c = s.debug.core,
      b = document.querySelector("#board").getBoundingClientRect(),
      u = document.querySelector("#bubble:not(.nowhere)")?.getBoundingClientRect(),
      h = document.querySelector(".hud-items, .brand").getBoundingClientRect();
    let l = 1e4,
      t = 1e4,
      r = -1e4,
      d = -1e4,
      under = 0,
      n = 0;
    for (const p of s.debug.kroko.outline()) {
      const q = c.project(p.x, p.y, p.z);
      l = Math.min(l, q.x);
      r = Math.max(r, q.x);
      t = Math.min(t, q.y);
      d = Math.max(d, q.y);
      n++;
      if (q.x > b.left - 5 && q.x < b.right + 5 && q.y > b.top - 5 && q.y < b.bottom + 5) under++;
    }
    const hit = (a, z) =>
        !!a &&
        !!z &&
        a.left < z.right - 1 &&
        a.right > z.left + 1 &&
        a.top < z.bottom - 1 &&
        a.bottom > z.top + 1,
      at = (x) => [x.left, x.top, x.width, x.height].map(Math.round);
    return {
      box: [l, t, r, d].map(Math.round),
      under,
      n,
      board: at(b),
      bubble: u ? at(u) : null,
      talk: hit(u, b) || hit(u, h) || (!!u && (u.left < 0 || u.top < 0 || u.right > innerWidth + 1)),
      w: innerWidth,
      h: innerHeight,
    };
  })()
`;

function assertSeen(s, where) {
  assert.equal(s.under, 0, `${where}: the board covers Kroko ${JSON.stringify(s)}`);
  assert.ok(
    s.box[0] >= -1 && s.box[1] >= -1 && s.box[2] <= s.w + 1 && s.box[3] <= s.h + 1,
    `${where}: Kroko leaves the window ${JSON.stringify(s)}`,
  );
  assert.ok(s.box[3] - s.box[1] > 70, `${where}: Kroko is too small ${JSON.stringify(s)}`);
  assert.ok(!s.talk, `${where}: the bubble covers something ${JSON.stringify(s)}`);
}

await step("3D room: Kroko is seen from snout to board in every window", async () => {
  const sizes = [
    [320, 568],
    [320, 600],
    [360, 640],
    [375, 667],
    [390, 844],
    [393, 720],
    [568, 320],
    [844, 390],
    [768, 1024],
    [1280, 800],
    [970, 550],
    [800, 500],
    [700, 600],
    [900, 600],
    [1024, 768],
    [1440, 900],
  ];
  const tasks = longest(),
    state = seed({ st: stars(["s1"]) });
  const views = {
    intro: (page) => page.ev(`${K}.G || document.querySelector('.island[data-id="s2"]').click()`),
    surf: (page) => page.ev(`document.querySelector("#surf").click()`),
    gear: (page) => page.ev(`document.querySelector("#to-gear").click()`),
  };
  // The first screen
  const first = await open(deep, { size: sizes[0] });
  await first.ev(`localStorage.clear()`);
  const early = [];
  for (const size of sizes) {
    await first.size(...size);
    await first.reload();
    await first.until(`document.body.dataset.stage === "ready"`, 60000);
    await first.sleep(500);
    const s = await first.ev(SEEN);
    if (process.env.KROKO_SHOTS) await shot(first, `room-${size.join("x")}-welcome`);
    try {
      assertSeen(s, `welcome ${size.join("x")}`);
    } catch (err) {
      early.push(err.message.split("\n")[0]);
    }
  }
  assert.deepEqual(early, []);
  await finish(first);
  // Every window is checked, then all trouble is reported together
  const all = {},
    trouble = [];
  const check = (fn) => {
    try {
      fn();
    } catch (err) {
      trouble.push(err.message.split("\n")[0]);
    }
  };
  const walk = async (page, size, key) => {
    for (const [name, go] of Object.entries(views)) {
      if (name !== "gear") {
        await page.ev(`document.querySelector("#back")?.click()`);
        await page.sleep(120);
      }
      await go(page);
      await page.sleep(260);
      const s = await page.ev(SEEN);
      if (process.env.KROKO_SHOTS) await shot(page, `room-${size.join("x")}-${key}-${name}`);
      check(() => assertSeen(s, `${name} ${size.join("x")} ${key}`));
      (all[`${size} ${name}`] ??= {})[key] = s;
    }
  };
  const page = await open(deep, { size: sizes[0], state });
  await page.until(`document.body.dataset.stage === "ready"`, 60000);
  for (const size of sizes) {
    // Opened in this size, then reached from another one while the view is open
    await page.size(...size);
    await page.reload();
    await page.until(`document.body.dataset.stage === "ready"`, 60000);
    await page.sleep(500);
    await walk(page, size, "loaded");
    await page.ev(`document.querySelector("#back").click(); document.querySelector("#back")?.click()`);
    await page.sleep(150);
    await page.ev(`document.querySelector('.island[data-id="s2"]').click()`);
    await page.sleep(200);
    await page.size(...(size[0] > 600 ? [390, 844] : [1280, 800]));
    await page.sleep(350);
    await page.size(...size);
    await page.sleep(400);
    const gap = await page.ev(`${K}.boardGap()`);
    check(() =>
      assert.ok(
        !gap?.title ||
          (gap.title.y >= gap.y - 4 && gap.title.x >= gap.x - 4 && gap.title.right <= gap.x + gap.width + 4),
        `${size}: the frame opens beside its title ${JSON.stringify(gap)}`,
      ),
    );
    const s = await page.ev(SEEN),
      first = all[`${size} intro`].loaded;
    if (process.env.KROKO_SHOTS) await shot(page, `room-${size.join("x")}-resized-intro`);
    check(() => assertSeen(s, `after a resize to ${size}`));
    check(() =>
      s.box
        .concat(s.board)
        .forEach((v, i) =>
          assert.ok(
            Math.abs(v - first.box.concat(first.board)[i]) <= (i < 4 ? 9 : 2),
            `${size}: the same layout after a resize ${JSON.stringify([first, s])}`,
          ),
        ),
    );
    for (const { kind, it } of tasks) {
      await page.ev(`${K}.showTask(${JSON.stringify(it)})`);
      await page.sleep(90);
      const seen = await page.ev(SEEN);
      if (process.env.KROKO_SHOTS === "all") await shot(page, `room-${size.join("x")}-${kind}`);
      check(() => assertSeen(seen, `${kind} ${size.join("x")}`));
      const whole = await page.ev(
        `
          (() => {
            const b = document.querySelector("#board").getBoundingClientRect();
            return b.width <= innerWidth && b.bottom <= innerHeight + 1;
          })()
        `,
      );
      check(() => assert.ok(whole, `${kind} ${size}: the board stays inside`));
    }
  }
  assert.equal(trouble.length, 0, trouble.join("\n     "));
  await finish(page);
});

await step("3D first ride: Kroko is whole in every frame, the islands stay, the controls come last", async () => {
  const LOOK = `
    (() => {
      const d = ${K}.stage.debug,
        c = d.core;
      let l = 1e9,
        t = 1e9,
        r = -1e9,
        b = -1e9;
      for (const q of d.kroko.outline()) {
        const s = c.project(q.x, q.y, q.z);
        l = Math.min(l, s.x);
        r = Math.max(r, s.x);
        t = Math.min(t, s.y);
        b = Math.max(b, s.y);
      }
      return {
        box: [l, t, r, b].map(Math.round),
        w: innerWidth,
        h: innerHeight,
        isles: d.S.isles.map((x) => x.name).join(),
        at: d.S.isles.map((x) => [x.x, x.z]),
        hud: +getComputedStyle(document.querySelector(".view-map .top") || document.body).opacity,
        riding: !!d.trip,
      };
    })()
  `;
  for (const size of [
    [390, 844],
    [320, 568],
    [1280, 720],
    [844, 390],
  ]) {
    const page = await open(deep, { size, reduced: false });
    await page.ev("localStorage.clear()");
    await page.reload();
    await page.until(`document.body.dataset.stage === "ready"`, 60000);
    await page.sleep(3600);
    const before = await page.ev(LOOK);
    assert.match(before.isles, /^isle\./, "the real islands are there on the first screen");
    await page.ev(`document.querySelector("#name").value = "Robin"; document.querySelector("#begin").click()`);
    // Stepped by hand: the same frames on every machine
    let frames = 0;
    for (; frames < 60; frames++) {
      const s = await page.ev(`(() => { ${K}.stage.debug.step(0.05); return (${LOOK}); })()`),
        where = `${size.join("x")} frame ${frames}`;
      if (!s.riding) break;
      assert.ok(
        s.box[0] >= 0 && s.box[1] >= 0 && s.box[2] <= s.w && s.box[3] <= s.h,
        `${where}: Kroko leaves the picture ${JSON.stringify(s.box)}`,
      );
      assert.equal(s.isles, before.isles, `${where}: other islands`);
      assert.equal(s.hud, 0, `${where}: the controls lie over the ride`);
      if (process.env.KROKO_SHOTS && frames % 5 === 0)
        await shot(page, `ride-${size.join("x")}-${String(frames).padStart(2, "0")}`);
    }
    assert.ok(frames > 8, `${size}: he rides (${frames} frames)`);
    await page.until(
      `!document.querySelector(".sailing") && getComputedStyle(document.querySelector(".top")).opacity === "1"`,
      8000,
    );
    await finish(page);
  }
});

await step("greeting: stays until the player chooses, other lines wait for the reader", async () => {
  const seen = `
    (() => {
      const b = document.querySelector("#bubble");
      return b.className.includes("on") &&
        +getComputedStyle(b).opacity > 0.9 &&
        getComputedStyle(b).visibility !== "hidden"
        ? b.textContent
        : "";
    })()
  `;
  const plain = await launch();
  for (const browser of [plain, deep]) {
    const page = await open(browser, { size: [390, 844], reduced: false });
    await page.ev("localStorage.clear()");
    await page.reload();
    await page.until(`document.body.dataset.stage`, 60000);
    await page.sleep(browser === deep ? 3600 : 500);
    await page.ev(`document.querySelector("#name").value = "Robin"; document.querySelector("#begin").click()`);
    await page.until(`!!${seen}`, 12000);
    // Looked at again and again: it must not flicker while he bobs on the waves
    for (let i = 0; i < 60; i++) {
      assert.match(await page.ev(seen), /ich bin Kroko/, `the greeting stays (${(i / 4).toFixed(1)} s)`);
      await page.sleep(250);
    }
    await page.reload();
    await page.until(`!!${seen}`, 12000);
    assert.match(await page.ev(seen), /ich bin Kroko/, "not yet answered: it comes again");
    await page.ev(`document.querySelector("#following").click()`);
    await page.until(`!!${seen}`, 12000);
    assert.doesNotMatch(await page.ev(seen), /ich bin Kroko/, "read after the first choice");
    await page.sleep(5000);
    assert.ok(await page.ev(seen), "other lines stay at least six seconds");
    await page.until(`document.querySelector("#bubble.faded")`, 12000);
    await page.sleep(1300);
    if (browser === deep) {
      const at = await page.ev(
        `
          (() => {
            const d = ${K}.stage.debug,
              k = d.kroko,
              q = d.core.project(k.x, k.y + k.s, k.z);
            return [q.x, q.y];
          })()
        `,
      );
      for (const type of ["mousePressed", "mouseReleased"])
        await page.cmd("Input.dispatchMouseEvent", { type, x: at[0], y: at[1], button: "left", clickCount: 1 });
      await page.sleep(500);
      assert.ok(await page.ev(seen), "a tap on Kroko shows the line once more");
    }
    await finish(page);
  }
  await plain.close();
});

await step("3D gear: parts are worn at once, a locked one only until he leaves", async () => {
  const page = await open(deep, {
    size: [1280, 720],
    reduced: false,
    state: seed({ st: stars(["s1", "s2", "s3", "s4"]), gear: "cap", rw: { chests: { "en-w1.1": 1, "en-w1.2": 1 } } }),
  });
  await page.until(`document.body.dataset.stage === "ready"`, 60000);
  const wears = () =>
    page.ev(
      `["shades", "headphones", "cap", "chain", "crown", "jacket2"].filter((g) => ${K}.stage.debug.kroko.wears(g))`,
    );
  await page.ev(`document.querySelector("#surf").click()`);
  await page.sleep(300);
  await page.ev(`document.querySelector("#to-gear").click()`);
  await page.sleep(1500);
  assert.deepEqual(await wears(), ["shades", "cap"]);
  for (const g of ["headphones", "crown", "chain", "jacket2"]) {
    await page.ev(`document.querySelector('[data-gear="${g}"]').click()`);
    assert.deepEqual((await wears()).sort(), ["shades", g].sort());
    for (let i = 0; i < 8; i++) {
      await page.sleep(180);
      assertSeen(await page.ev(SEEN), `pose with ${g}`);
    }
  }
  await page.ev(`document.querySelector("#exit, .exit").click()`);
  await page.sleep(400);
  assert.deepEqual((await wears()).sort(), ["headphones", "shades"], "outside he wears his own part again");
  assert.equal(await page.ev(`${K}.p.gear`), "headphones");
  await finish(page);
});

await step("3D ride to an island: Kroko stays whole in the picture", async () => {
  for (const size of [
    [390, 844],
    [1280, 720],
  ])
    for (const id of ["s2", "s4"]) {
      const page = await open(deep, { size, reduced: false, state: seed({ st: stars(["s1", "s2", "s3"]) }) });
      await page.until(`document.body.dataset.stage === "ready"`, 60000);
      await page.sleep(2500);
      await page.ev(`document.querySelector('.island[data-id="${id}"]').click()`);
      const out = [];
      for (let i = 0; i < 40; i++) {
        const s = await page.ev(
          `
            (() => {
              const d = ${K}.stage.debug,
                c = d.core;
              d.step(0.05);
              let l = 1e9,
                t = 1e9,
                r = -1e9,
                b = -1e9;
              for (const q of d.kroko.outline()) {
                const p = c.project(q.x, q.y, q.z);
                l = Math.min(l, p.x);
                r = Math.max(r, p.x);
                t = Math.min(t, p.y);
                b = Math.max(b, p.y);
              }
              return { box: [l, t, r, b].map(Math.round), w: innerWidth, h: innerHeight, riding: !!d.trip };
            })()
          `,
        );
        if (!s.riding) break;
        if (s.box[0] < -1 || s.box[1] < -1 || s.box[2] > s.w + 1 || s.box[3] > s.h + 1) out.push([i, s.box]);
      }
      assert.deepEqual(out, [], `${size.join("x")} to ${id}`);
      await finish(page);
    }
});

await step("first ride: Enter starts it without ending it, a second key ends it", async () => {
  const page = await open(deep, { size: [1280, 720], reduced: false });
  await page.ev("localStorage.clear()");
  await page.reload();
  await page.until(`document.body.dataset.stage === "ready"`, 60000);
  await page.sleep(3600);
  await page.click("#name");
  await page.type("Robin");
  await page.key("Enter");
  await page.sleep(500);
  assert.ok(
    await page.ev(`!!document.querySelector(".sailing") && !!${K}.stage.debug.trip`),
    "the ride goes on after the Enter that started it",
  );
  await page.sleep(200);
  await page.key("Enter");
  await page.sleep(100);
  assert.ok(
    await page.ev(
      `!document.querySelector(".sailing") && !${K}.stage.debug.trip && document.body.dataset.view === "map"`,
    ),
    "the second one ends it and starts nothing",
  );
  await finish(page);
});

await step("3D map: clean from 260 px width up, also after a resize", async () => {
  const CLEAN = `
    (() => {
      const out = [],
        W = innerWidth,
        box = (e) => e.getBoundingClientRect(),
        seen = [...document.querySelectorAll(".top button, .deck button, .island")].filter(
          (e) => box(e).width && getComputedStyle(e).visibility !== "hidden",
        );
      for (const e of seen) {
        const b = box(e);
        if (b.left < -0.5 || b.right > W + 0.5) out.push("outside: " + (e.id || e.className));
        for (const x of e.querySelectorAll("span, b, small")) {
          const q = box(x);
          if (q.width && (q.left < -0.5 || q.right > W + 0.5)) out.push("text outside: " + (e.id || e.className));
        }
      }
      for (const e of document.querySelectorAll(".island-name")) {
        const r = document.createRange(),
          t = e.firstChild;
        for (const m of t.data.matchAll(/[^\\s-]+-?/g)) {
          r.setStart(t, m.index);
          r.setEnd(t, m.index + m[0].length);
          if (new Set([...r.getClientRects()].map((q) => Math.round(q.top))).size > 1)
            out.push("word broken: " + m[0]);
        }
      }
      const top = Math.max(
          ...[...document.querySelectorAll(".top button, .bay-name")].map((e) => box(e).bottom).filter(Boolean),
        ),
        deck = box(document.querySelector("#go")).top;
      for (const e of document.querySelectorAll(".island.lit")) {
        const b = box(e);
        if (b.top < top - 1 || b.bottom > deck + 1) out.push("sign under the controls: " + e.dataset.id);
      }
      const small = document.querySelector("#go small");
      if (small && small.scrollWidth > small.clientWidth + 1) out.push("target cut off");
      if (document.documentElement.scrollWidth > W) out.push("scrolls sideways");
      return [
        out,
        box(document.querySelector("canvas.stage")).width === W ? "" : "scene is not as wide as the window",
      ]
        .flat()
        .filter(Boolean);
    })()
  `;
  const state = seed({ st: stars(["s1", "m1"]) });
  const page = await open(deep, { size: [1280, 800], state });
  await page.until(`document.body.dataset.stage === "ready"`, 60000);
  const trouble = [];
  for (const subject of [0, 1]) {
    await toWorld(page, ["en-w1", "ma-w1"][subject]);
    for (const level of [0, 1, 2]) {
      await page.ev(`document.querySelector('.level[data-level="${level}"]').click()`);
      for (const [w, h] of [
        [260, 534],
        [320, 568],
        [393, 720],
        [261, 600],
        [844, 390],
        [800, 500],
        [1280, 800],
        [300, 620],
      ]) {
        await page.size(w, h);
        await page.sleep(260);
        trouble.push(...(await page.ev(CLEAN)).map((x) => `${w}x${h}, subject ${subject}, level ${level}: ${x}`));
        if (process.env.KROKO_SHOTS) await shot(page, `map-${w}x${h}-${subject}${level}`);
      }
    }
  }
  assert.equal(trouble.length, 0, trouble.join("\n     "));
  await finish(page);
});

await step("3D surfing: inside a level Kroko never leaves his board", async () => {
  const islands = Array.from({ length: 11 }, (_, i) => `s${i + 1}`);
  const page = await open(deep, {
    state: seed({ st: stars(islands), rw: { chests: { "en-w1.1": 1, "en-w1.2": 1, "en-w1.3": 1 } } }),
    reduced: false,
  });
  // Looks ten times a second; two looks in a row on land inside a level count as a mistake
  await page.cmd("Page.addScriptToEvaluateOnNewDocument", {
    source: `
      window.dry = [];
      window.wet = 0;
      {
        let last = false;
        setInterval(() => {
          const where = window.__kroko?.view,
            at = document.querySelector("canvas.stage")?.dataset.kroko;
          if (!at || !["map", "play"].includes(where)) {
            last = false;
            return;
          }
          if (at === "surf") {
            wet++;
            last = false;
          } else {
            if (last) dry.push(where + " " + (window.__kroko.G?.mode || ""));
            last = true;
          }
        }, 100);
      }
    `,
  });
  const check = async (what, least = 8) => {
    const [dry, wet] = await page.ev("[dry, wet]");
    assert.deepEqual([...new Set(dry)], [], `${what}: Kroko stands on land`);
    assert.ok(wet >= least, `${what}: watched for long enough (${wet})`);
    await page.ev("void (wet = 0)");
  };
  const arrived = async () => {
    await page.until(`!document.querySelector(".board.arriving")`, 6000);
    await page.sleep(500);
  };
  const fresh = async () => {
    await page.goto(url);
    await page.until(`document.body.dataset.stage === "ready"`, 60000);
    await page.sleep(600);
  };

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
  await toWorld(page, "ma-w1");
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
