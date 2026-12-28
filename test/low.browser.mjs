/**
 * The low quality level, in the built app: the browser claims to run on the chip of a Raspberry Pi 4.
 * Usage: vite build && node test/low.browser.mjs [part of a step name]. Screenshots go to shots/low/.
 */
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { launch, serve } from "./app-cdp.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const shots = join(root, "shots/low");
mkdirSync(shots, { recursive: true });
const server = await serve(process.env.KROKO_DIST || join(root, "dist"), "/kroko-quest/");
const browser = await launch({
  webgl: process.env.KROKO_WEBGL || (process.platform === "darwin" ? "metal" : "swiftshader"),
});
const K = "window.__kroko";
const SIZES = [
  [1280, 720],
  [390, 844],
];

const V3D = `
  const real = WebGL2RenderingContext.prototype.getParameter;
  WebGL2RenderingContext.prototype.getParameter = function (name) {
    return name === 0x9246 || name === 0x1f01 ? "ANGLE (Broadcom, V3D 4.2.14.0, OpenGL ES 3.1)" : real.call(this, name);
  };
`;

/** Draws one frame and reads it in the same task: mean brightness and the share of clearly lit pixels. */
const PICTURE = `
  (() => {
    __kroko.stage.debug.step(0.001);
    const c = document.createElement("canvas");
    c.width = 160;
    c.height = 90;
    const pen = c.getContext("2d");
    pen.drawImage(document.querySelector("canvas.stage"), 0, 0, 160, 90);
    const d = pen.getImageData(0, 0, 160, 90).data;
    let sum = 0;
    const colours = new Set();
    for (let i = 0; i < d.length; i += 4) {
      sum += (d[i] + d[i + 1] + d[i + 2]) / 3;
      colours.add((d[i] >> 4) * 256 + (d[i + 1] >> 4) * 16 + (d[i + 2] >> 4));
    }
    return { mean: sum / (d.length / 4), colours: colours.size };
  })()
`;

let failed = 0;
async function step(name, fn) {
  if (process.argv[2] && !name.includes(process.argv[2])) return;
  const start = Date.now();
  try {
    await fn();
    console.log(`ok   ${name} (${((Date.now() - start) / 1000).toFixed(1)} s)`);
  } catch (err) {
    failed++;
    console.log(`FAIL ${name}\n     ${String(err.stack || err).slice(0, 1500)}`);
  }
}

async function open(size, { more = {}, reduced = false } = {}) {
  const page = await browser.page(...size, { reduced });
  await page.cmd("Page.addScriptToEvaluateOnNewDocument", { source: V3D });
  await page.goto(`${server.url}?test`);
  const state = {
    app: "kroko-quest",
    v: 1,
    ts: 1,
    cur: "a",
    profiles: { a: { name: "Robin", mute: true, st: { s1: { stars: 3 } }, rw: { games: 5, stage: 3 }, ...more } },
  };
  await page.ev(`localStorage.setItem("kroko-quest-v1", ${JSON.stringify(JSON.stringify(state))})`);
  await page.reload();
  await page.until(`document.body.dataset.stage === "ready"`, 60000);
  await page.until(`!${K}.stage.stats().moving`, 9000);
  await page.sleep(400);
  return page;
}

async function seen(page, name) {
  const { mean, colours } = await page.ev(PICTURE);
  await page.shot(join(shots, `${name}.png`));
  assert.ok(mean > 15 && mean < 200 && colours > 60, `${name} is a real picture: ${mean.toFixed(0)}, ${colours}`);
}

/** Meshes that still use a material of the higher levels although they are drawn. */
const EXPENSIVE = `
  ${K}.stage.debug.core.scene.meshes
    .filter((m) => m.isVisible && m.isEnabled() && (!m.hasThinInstances || m.thinInstanceCount) && m.material)
    .filter((m) => m.material.getClassName() === "StandardMaterial")
    .map((m) => m.name)
`;

async function finish(page) {
  assert.equal(await page.ev(`${K}.stage.stats().tier`), "low", "it stays on the low level");
  assert.deepEqual(await page.ev(EXPENSIVE), []);
  assert.deepEqual(page.errors, [], "no errors in the console");
  await page.close();
}

for (const size of SIZES)
  await step(`start, map, task and gear at ${size.join("x")}`, async () => {
    const page = await open(size, { more: { rw: { games: 5, chests: { "en-w1.1": 1 } } } });
    assert.equal(await page.ev("document.body.dataset.tier"), "low");
    assert.ok(page.requests.some((r) => r.includes("kroko-lite")) && !page.requests.some((r) => /kroko\.json/.test(r)));
    await seen(page, `map-${size[0]}`);
    await page.click('.island[data-id="s2"]');
    await page.until(`${K}.view === "play" && !${K}.stage.stats().moving`, 10000);
    await page.sleep(1500);
    await seen(page, `task-${size[0]}`);
    await page.ev(`${K}.stage.mood("correct", { streak: 5 })`);
    await page.sleep(700);
    await seen(page, `stunt-${size[0]}`);
    await page.click("#back");
    await page.until(`${K}.view === "map" && !${K}.stage.stats().moving`, 10000);
    await page.click("#surf");
    await page.click("#to-gear");
    await page.click('[data-gear="jacket2"]');
    await page.sleep(1200);
    await seen(page, `gear-${size[0]}`);
    await finish(page);
  });

for (const size of SIZES)
  await step(`sharks and rescue boat at ${size.join("x")}`, async () => {
    const page = await open(size);
    const { rescue, sharks } = { rescue: `${K}.stage.rescue`, sharks: `${K}.stage.debug.sharks` };
    await page.until(`!!${rescue}.state`, 9000);
    await page.ev(`${sharks}.leap()`);
    await page.sleep(900);
    assert.ok(await page.ev(`${sharks}.leaping`));
    await seen(page, `shark-${size[0]}`);
    await page.ev(`${rescue}.soon()`);
    await page.until(`${rescue}.state().talking`, 25000);
    await page.sleep(900);
    await seen(page, `boat-${size[0]}`);
    await finish(page);
  });

for (const size of SIZES)
  await step(`surf: ring of fire, lightning, boat and finish at ${size.join("x")}`, async () => {
    const page = await open(size);
    await page.click("#surf");
    await page.click("#start");
    await page.until(`${K}.stage.debug.surf`, 9000);
    const state = `${K}.stage.debug.surf.sim.state`;
    await page.ev(`void Object.assign(${state}, { safe: 99 })`);
    await page.until(`${state}.objs.some((o) => o.kind === "ring" && o.s - ${state}.s < 40)`, 20000);
    await seen(page, `ring-${size[0]}`);
    const mesh = (name) =>
      `${K}.stage.debug.core.scene.meshes.some((m) => m.name === "${name}" && m.thinInstanceCount)`;
    for (const name of ["x.shark", "x.fire", "ramp"]) assert.ok(await page.ev(mesh(name)), `${name} is drawn`);
    await page.until(mesh("x.bolt"), 12000);
    await page.ev(`void (${state}.t = 33)`);
    await page.until(`document.querySelector(".rescue-bubble.on")`, 6000);
    await seen(page, `surf-boat-${size[0]}`);
    await page.until(mesh("x.goal"), 9000);
    await page.until(`document.querySelector(".run-call.big")`, 12000);
    await seen(page, `goal-${size[0]}`);
    await page.until(`document.querySelector("#result")`, 12000);
    await finish(page);
  });

await step("reduced motion: starts and shows the boat at rest", async () => {
  const page = await open([1280, 720], { reduced: true });
  await page.until(`${K}.stage.rescue.state?.().visible`, 9000);
  await seen(page, "calm-1280");
  await finish(page);
});

await step("up and down: a change of the level redraws everything, also what came late", async () => {
  const page = await open([1280, 720]);
  await page.until(`!!${K}.stage.rescue.state`, 9000);
  await page.ev(`${K}.stage.loadSurf()`);
  for (const level of [0, 4, 2, 5]) {
    await page.ev(`${K}.stage.debug.core.setQuality(${level})`);
    await page.sleep(500);
    await seen(page, `level-${level}`);
  }
  await finish(page);
});

await browser.close();
await server.close();
console.log(failed ? `${failed} step(s) failed` : "All steps passed");
process.exit(failed ? 1 : 0);
