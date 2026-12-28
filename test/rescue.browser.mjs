// vite build && node test/rescue.browser.mjs [part of a step name]
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { launch, serve } from "./app-cdp.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), ".."),
  shots = join(root, "shots/rescue");
mkdirSync(shots, { recursive: true });
const server = await serve(process.env.KROKO_DIST || join(root, "dist"), "/kroko-quest/"),
  url = `${server.url}?test`;
const browser = await launch({
  webgl: process.env.KROKO_WEBGL || (process.platform === "darwin" ? "metal" : "swiftshader"),
});
let failed = 0;
async function step(name, fn) {
  if (process.argv[2] && !name.includes(process.argv[2])) return;
  const start = Date.now();
  try {
    const note = await fn();
    console.log(`ok   ${name} (${((Date.now() - start) / 1000).toFixed(1)} s)${note ? `: ${note}` : ""}`);
  } catch (err) {
    failed++;
    console.log(
      `FAIL ${name}\n     ${String(err.stack || err)
        .split("\n")
        .slice(0, 12)
        .join("\n     ")}`,
    );
  }
}
const R = "__kroko.stage.rescue";
async function open(w, h, { reduced = false, st = { s1: { stars: 2 } }, games = 0 } = {}) {
  const page = await browser.page(w, h, { reduced });
  await page.goto(url);
  const state = {
    app: "kroko-quest",
    v: 1,
    ts: 1,
    cur: "a",
    profiles: { a: { name: "Robin", mute: true, st, rw: { games } } },
  };
  await page.ev(`localStorage.setItem("kroko-quest-v1", ${JSON.stringify(JSON.stringify(state))})`);
  await page.reload();
  await page.until("document.body.dataset.stage === 'ready'", 30000);
  await page.until("__kroko.stage.stats().mode === 'map' && !__kroko.stage.stats().moving", 9000);
  await page.until(`!!${R}.state`, 9000); // the boat is loaded later than the rest
  await page.sleep(300);
  return page;
}
const finish = async (page) => {
  assert.deepEqual(page.errors, [], "no errors in the console");
  await page.close();
};

// Runs in the page: one ride, every frame checked
const SAIL = async () => {
  const s = __kroko.stage,
    d = s.debug,
    c = d.core,
    out = { talk: 0, bad: [], ways: 0, visible: 0, frames: 0 };
  s.skip();
  d.step(0.05);
  s.rescue.soon();
  for (let i = 0; i < 120 && !s.rescue.state().riding; i++) d.step(0.05);
  out.dir = s.rescue.state().dir;
  const el = document.querySelector(".rescue-bubble"),
    box = (e) => {
      const r = e.getBoundingClientRect();
      return { l: r.left, r: r.right, t: r.top, b: r.bottom, n: e.className || e.id };
    };
  const taken = () =>
    [
      ...document.querySelectorAll(
        ".island.lit, .hud-items, .brand, .arrow, .level, .bay-name, .subject, .world-pick, .deck .btn, .deck .round, .bubble.on:not(.faded):not(.nowhere)",
      ),
    ]
      .map(box)
      .filter((r) => r.r > r.l);
  const m = c.scene.meshes.find((x) => x.name === "rescue");
  for (let i = 0; i < 900 && s.rescue.state().riding; i++) {
    d.step(0.05);
    out.frames++;
    if (!s.rescue.state().talking) {
      if (el.classList.contains("on")) out.bad.push("silent, but the bubble stays");
      continue;
    }
    out.talk += 0.05;
    out.text = el.textContent;
    out.side = el.dataset.side;
    const b = box(el),
      k = d.kroko,
      a = c.project(k.x, k.y + 1.9 * k.s, k.z),
      f = c.project(k.x, k.y, k.z),
      w = (f.y - a.y) * 0.5;
    for (const r of [...taken(), { l: a.x - w, r: a.x + w, t: a.y, b: f.y, n: "kroko" }])
      if (b.l < r.r - 1 && b.r > r.l + 1 && b.t < r.b - 1 && b.b > r.t + 1) out.bad.push("covers " + r.n);
    if (b.l < 0 || b.r > innerWidth || b.t < 0) out.bad.push("outside " + JSON.stringify(b));
    const ends = [-1.9, 1.7].map(
      (z) => c.project(m.position.x + Math.sin(m.rotation.y) * z * m.scaling.y, 0.3, m.position.z).x,
    );
    if (Math.min(...ends) < 0 || Math.max(...ends) > innerWidth) out.bad.push("boat not whole in the picture " + ends);
    const head = c.project(
        m.position.x + Math.sin(m.rotation.y) * -0.42 * m.scaling.y,
        1.9 * m.scaling.y,
        m.position.z,
      ),
      tail = parseFloat(getComputedStyle(el).getPropertyValue("--tail"));
    const tip = out.side === "top" ? { x: b.l + tail, y: b.b } : { x: out.side === "right" ? b.l : b.r, y: b.t + tail };
    const unit = c.project(m.position.x, 0, m.position.z).y - c.project(m.position.x, m.scaling.y, m.position.z).y;
    if (Math.hypot(tip.x - head.x, tip.y - head.y) > unit * 1.2 + 40)
      out.bad.push("the tail misses him " + JSON.stringify([tip, head]));
  }
  out.bad = [...new Set(out.bad)].slice(0, 5);
  return out;
};

const SIZES = [
  [390, 844],
  [360, 640],
  [1280, 720],
  [1280, 480],
  [820, 1180],
  [1920, 1080],
  [844, 390],
];
for (const [w, h] of SIZES)
  await step(`map ${w}x${h}: the bubble rides along and covers nothing`, async () => {
    const page = await open(w, h),
      notes = [];
    for (const subject of ["en", "ma"])
      for (const bay of [0, 1, 2]) {
        await page.ev(
          `
            (() => {
              const s = document.querySelector('[data-subject="${subject}"]');
              if (s.getAttribute("aria-pressed") !== "true") s.click();
            })()
          `,
        );
        await page.sleep(500);
        await page.ev(`document.querySelector('.level[data-level="${bay}"]').click()`);
        await page.sleep(300);
        for (let i = 0; i < 2; i++) {
          const o = await page.ev(`(${SAIL})()`),
            at = `${subject} bay ${bay + 1}`;
          assert.deepEqual(o.bad, [], at);
          assert.ok(o.frames > 40, `${at}: the boat sails (${o.frames})`);
          if (o.talk) assert.ok(o.talk > 3.8 && o.talk < 4.3, `${at}: speaks ${o.talk.toFixed(2)} s`);
          notes.push(o.talk ? o.side[0] : "-");
        }
      }
    await finish(page);
    // Small phones leave too little sky for the words; there the boat mostly passes in silence
    if (h > 700 || w >= 1280)
      assert.ok(notes.filter((n) => n !== "-").length >= 8, `he can speak almost everywhere: ${notes.join("")}`);
    return `places ${notes.join("")}`;
  });

await step("timetable: rare, soon after a mastered island, hidden from screen readers", async () => {
  const page = await open(390, 844);
  assert.equal(await page.ev("document.querySelector('.rescue-bubble').getAttribute('aria-hidden')"), "true");
  assert.ok(await page.ev(`${R}.state().wait > 5`), "not at once");
  await page.ev(`${R}.soon()`);
  await page.until(`${R}.state().riding`, 6000);
  assert.ok(
    await page.ev(`(() => { const w = ${R}.state().wait; return w > 55 && w <= 90; })()`),
    "the next one in 60 to 90 s",
  );
  await page.ev("__kroko.p.st.s2 = { stars: 2 }; document.querySelector('.level[data-level=\"1\"]').click()");
  await page.sleep(100);
  assert.ok(await page.ev(`${R}.state().wait <= 9`), "soon after a mastered island");
  await finish(page);
});

await step("tasks: no bubble, the boat is gone before the player types", async () => {
  const page = await open(1280, 720);
  await page.ev(`${R}.soon()`);
  await page.until(`${R}.state().talking`, 12000);
  await page.click('.island[data-id="s2"]');
  await page.until("__kroko.stage.stats().mode === 'play' && !__kroko.stage.stats().moving", 6000);
  assert.deepEqual(
    await page.ev(
      `
        (() => {
          const s = ${R}.state();
          return [s.riding, s.talking, s.visible, !!document.querySelector(".rescue-bubble")];
        })()
      `,
    ),
    ["", false, false, false],
  );
  await page.ev(`${R}.soon()`);
  await page.sleep(3500);
  assert.equal(await page.ev(`${R}.state().visible`), false, "it does not come during a task");
  await finish(page);
});

await step("reduced motion: the boat rests in the bay", async () => {
  for (const [w, h] of [
    [390, 844],
    [1280, 720],
  ]) {
    const page = await open(w, h, { reduced: true });
    const at = `
        (() => {
          const m = __kroko.stage.debug.core.scene.meshes.find((m) => m.name === "rescue");
          return JSON.stringify([m.isVisible, m.position.asArray(), m.rotation.asArray()]);
        })()
      `;
    await page.until(`${R}.state().visible`, 4000);
    const a = await page.ev(at);
    assert.ok(a.startsWith("[true"), a);
    await page.sleep(700);
    assert.equal(await page.ev(at), a, "it does not move");
    await page.ev(`${R}.soon()`);
    await page.until(`${R}.state().talking`, 6000);
    await page.sleep(100);
    await page.shot(join(shots, `calm-${w}.png`));
    assert.equal(await page.ev(at), a);
    await page.until(`!${R}.state().talking`, 6000);
    assert.equal(await page.ev(`${R}.state().visible`), true);
    await finish(page);
  }
});

const LISTEN = () => {
  window.told = [];
  __kroko.stage.rescue.speaker = {
    look() {},
    fits(way) {
      told.push("fits");
      window.way = way;
      return true;
    },
    start: () => told.push("start"),
    move(at) {
      window.at = at;
      const k = way.kroko;
      if (at.top.x > k.left && at.top.x < k.right && at.top.y > k.top) told.push("over kroko");
    },
    end: () => told.push("end"),
  };
};

await step("mini game: passes once beside the course, never over Kroko", async () => {
  for (const [w, h] of [
    [390, 844],
    [1280, 720],
  ]) {
    const page = await open(w, h, { games: 3 });
    assert.equal(await page.ev(`${R}.pass()`), false, "only on the course");
    await page.click("#surf");
    await page.sleep(1300);
    await page.click("#start");
    await page.until("__kroko.stage.stats().mode === 'surf'", 6000);
    await page.ev(`(${LISTEN})()`);
    assert.equal(await page.ev(`${R}.pass({ side: ${w > 800 ? 1 : -1} })`), true);
    assert.equal(await page.ev(`${R}.pass()`), false, "one at a time");
    await page.until("told.includes('start')", 6000);
    await page.sleep(1200);
    await page.shot(join(shots, `surf-${w}.png`));
    const p = await page.ev("at.top");
    assert.ok(p.x > 0 && p.x < w && p.y > 0 && p.y < h, JSON.stringify(p));
    await page.until(`!${R}.state().riding`, 12000);
    assert.deepEqual(await page.ev("told"), ["fits", "start", "end"]);
    await finish(page);
  }
});

await step("mini game: he calls once before the finish and is gone with the ride", async () => {
  const page = await open(390, 844, { games: 3 });
  await page.click("#surf");
  await page.click("#start");
  await page.until("__kroko.stage.debug.surf", 6000);
  await page.ev("Object.assign(__kroko.stage.debug.surf.sim.state, { t: 33, safe: 60 })");
  await page.until(`${R}.state().riding === "course"`, 4000);
  await page.until(`document.querySelector(".rescue-bubble.on")`, 4000);
  await page.click("#pause");
  await page.sleep(200);
  const place = `document.querySelector(".rescue-bubble").style.transform`,
    before = await page.ev(place);
  await page.sleep(400);
  assert.equal(await page.ev(place), before, "the pause holds the boat too");
  await page.click("#stop");
  await page.until(`document.querySelector("#result")`, 6000);
  assert.deepEqual(await page.ev(`[${R}.state().riding, !!document.querySelector(".rescue-bubble")]`), ["", false]);
  await finish(page);
});

const COST = () => {
  const s = __kroko.stage,
    c = s.debug.core,
    m = c.scene.meshes.find((x) => x.name === "rescue"),
    out = {};
  c.setQuality(2);
  for (let i = 0; i < 4; i++) s.debug.step(0.02);
  s.rescue.soon();
  for (let i = 0; i < 160 && !s.rescue.state().talking; i++) s.debug.step(0.05);
  const wake = c.scene.meshes.find((x) => x.fx && x.position.x === m.position.x && x.position.z === m.position.z),
    n = () => {
      s.debug.step(0.001);
      return [c.drawCalls, s.stats().triangles];
    };
  const a = n(),
    aim = c.aim;
  c.aim = () => {
    m.isVisible = false;
    aim();
  };
  const b = n();
  c.aim = () => {
    m.isVisible = false;
    if (wake) wake.fx.a = 0;
    aim();
  };
  const d = n();
  c.aim = aim;
  return {
    boat: [a[0] - b[0], a[1] - b[1]],
    wake: [b[0] - d[0], b[1] - d[1]],
    all: a,
    model: s.rescue.state().triangles,
  };
};

await step("cost: one draw call for boat and lifeguard, one for the wake", async () => {
  const page = await open(390, 844);
  const o = await page.ev(`(${COST})()`);
  assert.equal(o.boat[0], 1, JSON.stringify(o));
  assert.equal(o.wake[0], 1, JSON.stringify(o));
  assert.ok(o.model <= 2500);
  await finish(page);
  return JSON.stringify(o);
});

await browser.close();
await server.close();
console.log(failed ? `${failed} step(s) failed` : "All steps passed");
process.exit(failed ? 1 : 0);
