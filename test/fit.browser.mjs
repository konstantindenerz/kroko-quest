/**
 * Does everything fit on the board without scrolling? Every task of every island in both subjects, before the answer,
 * after a right and after a wrong one, and every menu, in all window sizes.
 *   node test/fit.browser.mjs            all parts at the same time (KROKO_PARTS, default 3)
 *   KROKO_FIT=quick                      only the longest tasks of each type
 *   KROKO_SIZES=320x568,320x600          only these window sizes
 * Allowed to scroll: reading texts, writing, the report and windows lower than 420 px.
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { launch, serve } from "./app-cdp.mjs";
import { answer, everything, longest } from "./app-play.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const only = process.env.KROKO_SIZES?.split(",");
const SIZES = [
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
].filter((size) => !only || only.includes(size.join("x")));
const LOW = 420;
const part = process.argv[2];
const parts = Number(process.env.KROKO_PARTS) || 3;

if (part === undefined) {
  const start = Date.now();
  const results = await Promise.all(
    Array.from(
      { length: parts },
      (_, i) =>
        new Promise((resolve) => {
          let out = "";
          const child = spawn(process.execPath, [fileURLToPath(import.meta.url), String(i)], { env: process.env });
          process.on("exit", () => child.kill());
          for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => process.exit(1));
          child.stdout.on("data", (d) => {
            out += d;
          });
          child.stderr.on("data", (d) => {
            out += d;
          });
          child.on("close", () => {
            try {
              resolve(JSON.parse(out.trim().split("\n").at(-1)));
            } catch {
              resolve({ crash: out.slice(-1500) });
            }
          });
        }),
    ),
  );
  const crashed = results.filter((r) => r.crash);
  const views = results.flatMap((r) => r.views || []);
  const sum = (k) => results.reduce((n, r) => n + (r[k] || 0), 0);
  const group = (list) =>
    Object.entries(Object.groupBy(list, (v) => v.what))
      .map(
        ([what, l]) =>
          `  ${what}: ${l.length} (${[...new Set(l.map((v) => v.size))].join(", ")}; at most ${Math.max(...l.map((v) => v.over))} px)${l[0].id ? ` e.g. ${l.sort((a, b) => b.over - a.over)[0].id}` : ""}`,
      )
      .sort()
      .join("\n");
  const bad = views.filter((v) => !v.allowed),
    fine = views.filter((v) => v.allowed);
  console.log(
    `${sum("n")} views measured in ${((Date.now() - start) / 1000).toFixed(0)} s, ${(100 * (1 - views.length / sum("n"))).toFixed(2)} % without scrolling`,
  );
  if (fine.length) console.log(`Allowed to scroll: ${fine.length}\n${group(fine)}`);
  if (bad.length) console.log(`TOO LONG: ${bad.length}\n${group(bad)}`);
  const pages = Object.entries(
    results.reduce((all, r) => {
      for (const [k, n] of Object.entries(r.pages || {})) all[k] = (all[k] || 0) + n;
      return all;
    }, {}),
  );
  if (pages.length)
    console.log(
      `On two pages: ${pages.reduce((n, [, x]) => n + x, 0)}\n${pages
        .map(([k, n]) => `  ${k}: ${n}`)
        .sort()
        .join("\n")}`,
    );
  const small = [...new Set(results.flatMap((r) => r.small || []))];
  if (small.length) console.log(`TOO SMALL\n  ${small.join("\n  ")}`);
  for (const c of crashed) console.log(`CRASH\n${c.crash}`);
  process.exit(bad.length || small.length || crashed.length ? 1 : 0);
}

// A part ends when the test that started it is gone.
if (!process.stdin.isTTY) process.stdin.resume().on("end", () => process.exit(1));
const dist = process.env.KROKO_DIST || join(root, "dist");
if (!existsSync(dist)) throw new Error(`No build in ${dist}`);
const server = await serve(dist, "/kroko-quest/");
const browser = await launch();
const page = await browser.page(390, 844, { reduced: true });
await page.goto(`${server.url}?test`);
const all = Object.fromEntries(["s1", "s2", "m1"].map((id) => [id, { stars: 2 }]));
const store = (more) =>
  page.ev(
    `localStorage.setItem("kroko-quest-v1", ${JSON.stringify(JSON.stringify({ app: "kroko-quest", v: 1, ts: 1, cur: "a", profiles: { a: { name: "Robin", mute: true, st: all, ...more } } }))})`,
  );
await store({});
await page.reload();

const out = { n: 0, views: [], small: [], pages: {} };
const MEASURE = `
  (() => {
    const b = document.querySelector(".board-body"),
      px = (e) => parseFloat(getComputedStyle(e).fontSize),
      small = [];
    const see = (sel, least, what) => {
      for (const e of b.querySelectorAll(sel)) {
        if (!e.offsetParent) continue;
        if (what === "type" ? px(e) < least - 0.05 : e.offsetHeight < least && !e.closest(".judged"))
          small.push(what + " " + sel + " " + (what === "type" ? px(e) : e.offsetHeight));
      }
    };
    see(".ask-text b, .question, .option, .tile", 18, "type");
    see(".hint, .soft, .rule, .why, .mine-label span, .choice-facts, li", 15, "type");
    see("button:not(.token, .digit), .key", 44, "height");
    return {
      over: b.scrollHeight - b.clientHeight,
      small,
      read: !!b.querySelector(".paper"),
      pages: !!b.querySelector("#peek")?.offsetParent,
    };
  })()
`;
const FRAME = `new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))`;
async function measure(what, { allowed = false, id = "" } = {}) {
  for (const size of SIZES) {
    await page.size(...size);
    await page.ev(FRAME);
    const m = await page.ev(MEASURE),
      name = size.join("x");
    out.n++;
    if (m.pages) {
      // two pages: what is given and the answers
      out.pages[`${what} ${name}`] = (out.pages[`${what} ${name}`] || 0) + 1;
      await page.ev(`document.querySelector("#peek").click()`);
      await page.ev(FRAME);
      const second = await page.ev(MEASURE);
      m.over = Math.max(m.over, second.over);
      m.small.push(...second.small);
      await page.ev(`document.querySelector("#peek").click()`);
    }
    if (m.over > 1) out.views.push({ what, size: name, over: m.over, id, allowed: allowed || m.read || size[1] < LOW });
    for (const s of m.small) out.small.push(`${what}: ${s} (${name})`);
  }
  await page.size(390, 844);
}

const mine = (i) => i % parts === Number(part);
if (Number(part) === 0) {
  // Menus and introductions
  const click = async (s) => {
    await page.ev(`document.querySelector(${JSON.stringify(s)}).click()`);
    await page.sleep(120);
  };
  const map = async (more) => {
    await store(more);
    await page.reload();
  };
  await page.ev("localStorage.clear()");
  await page.reload();
  await measure("welcome");
  await map({});
  await click("#surf");
  await measure("surf without plays");
  await click("#to-gear");
  await measure("gear, all locked");
  await map({ rw: { games: 7, best: 340, chests: { "en-w1.1": 1, "en-w1.2": 1 } }, gear: "cap" });
  await click("#surf");
  await measure("surf with plays");
  await map({ rw: { games: 3, row: 2, rounds: 1, stage: 3, best: 340 } });
  await click("#surf");
  await measure("surf, learning first");
  await map({ rw: { games: 7, best: 340, chests: { "en-w1.1": 1, "en-w1.2": 1 } }, gear: "cap" });
  await click("#surf");
  await click("#to-gear");
  await measure("gear, some free");
  await map({});
  await click("#who");
  await measure("profiles");
  await click("#more");
  await measure("profiles, more");
  await click("#back");
  await click("#report");
  await measure("report", { allowed: true });
  const places = await page.ev(
    `
      Object.values(__kroko.cat.worlds).flatMap((w) => [
        ...w.levels.flatMap((l, i) => l.islands.map((s) => [s.id, w.subj, i, w.id])),
        [w.finale.id, w.subj, w.levels.length - 1, w.id],
      ])
    `,
  );
  for (const [id, subj, level, world] of places) {
    await map({ world: { [subj]: world } });
    await click(`.world-row[data-world="${world}"]`);
    await click(`.level[data-level="${level}"]`);
    await click(`.island[data-id="${id}"]`);
    if (await page.ev(`!!document.querySelector("#text")`)) await measure("writing", { allowed: true, id });
    else if (!(await page.ev(`!!__kroko.G?.cur`))) await measure("introduction", { id });
  }
  // Results: a round, the daily mix and the test paper with every task missed, each page of the lists as well
  const results = {
    "result of a round": ["s3", "finishRound"],
    "result of the test": ["fin", "finishExam"],
    "result of the maths test": ["mfin", "finishExam"],
  };
  for (const [what, [id, run]] of Object.entries(results)) {
    const [, , level, world] = places.find((x) => x[0] === id);
    await map({});
    await click(`.world-row[data-world="${world}"]`);
    await click(`.level[data-level="${level}"]`);
    await click(`.island[data-id="${id}"]`);
    await page.ev(`document.querySelector("#normal")?.click()`);
    await page.sleep(150);
    // Every task missed: long questions and solutions, and every topic is weak
    await page.ev(`
      (() => {
        const G = __kroko.G;
        G.wrong = G.queue.map((it) => ({
          id: it.id,
          q: it.q || it.hint || "",
          sol: it.ma ? __kroko.solutionText(it) : "They are at a new school in Plymouth now.",
          ma: !!it.ma,
          part: it.part,
        }));
        G.miss = G.queue.length;
        G.byTopic = Object.fromEntries(G.queue.map((it) => [it.topic || it.part || it.id, { bad: 3, ok: 0 }]));
        __kroko.${run}();
      })()
    `);
    await page.sleep(150);
    await measure(what);
    for (
      let i = 0;
      i < 60 && (await page.ev(`!!document.querySelector("#details-next") || !document.querySelector(".paging")`));
      i++
    ) {
      await page.ev(`(document.querySelector("#details-next") || document.querySelector("#details"))?.click()`);
      await measure(`${what}, lists`);
    }
  }
}
await store({});
await page.reload();
await page.ev(`document.querySelector('.island[data-id="s1"]').click()`);
await page.sleep(150);
const list =
  process.env.KROKO_FIT === "menus"
    ? []
    : (process.env.KROKO_FIT === "quick" ? longest(3) : everything()).filter((_, i) => mine(i));
for (const { kind, it } of list) {
  const put = async () => {
    await page.ev(`__kroko.G.streak = 0; __kroko.showTask(${JSON.stringify(it)})`);
    await page.ev(FRAME);
  };
  const stay = () => page.ev(`clearTimeout(__kroko.G.timer)`);
  await put();
  await measure(kind, { id: it.id });
  await answer(page);
  await stay();
  await page.ev(FRAME);
  await measure(`${kind} right`, { id: it.id });
  await put();
  if (!(await answer(page, false))) continue;
  await stay();
  await page.ev(FRAME);
  await measure(`${kind} wrong`, { id: it.id });
  if (!it.card) continue;
  // A word with a card: the card, a slip while copying, the first question and the card that comes back
  const show = async (role) => {
    await page.ev(`__kroko.G.streak = 0; __kroko.showTask(${JSON.stringify({ ...it, role })})`);
    await page.ev(FRAME);
  };
  await show("card");
  await measure("card", { id: it.id });
  await answer(page, false);
  await page.ev(FRAME);
  await measure("card wrong", { id: it.id });
  await show("first");
  await measure("card, first question", { id: it.id });
  await answer(page, false);
  await stay();
  await page.ev(FRAME);
  await measure("card, first question wrong", { id: it.id });
  await answer(page, false);
  await stay();
  await page.ev(FRAME);
  if (!(await page.ev(`!!document.querySelector(".word-help .card-ex, .word-help .solution")`)))
    throw new Error(`The card of ${it.id} did not come back after the second mistake`);
  await measure("card back after a mistake", { id: it.id });
}
if (page.errors.length) throw new Error(page.errors.slice(0, 3).join("\n"));
out.small = [...new Set(out.small)].slice(0, 60);
await browser.close();
server.close();
console.log(JSON.stringify(out));
process.exit();
