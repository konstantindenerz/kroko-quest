// Plays every stage mode in a headless Chromium and writes screenshots to shots/stage/.
// Usage: node test/stage.browser.mjs            (graphics card on macOS, software rendering elsewhere)
//        STAGE_GPU=swiftshader node test/stage.browser.mjs
import { mkdirSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { build, createServer } from "vite";
import { launch } from "./stage-cdp.mjs";

const root = fileURLToPath(new URL("..", import.meta.url)),
  out = root + "shots/stage/";
mkdirSync(out, { recursive: true });
const gpu = process.env.STAGE_GPU || (process.platform === "darwin" ? "metal" : "swiftshader");
let failed = 0;
const ok = (c, msg) => {
  if (!c) failed++;
  console.log((c ? "  ok    " : "  FAIL  ") + msg);
};

console.log("Bundle");
const chunks = []
  .concat(
    await build({
      root,
      configFile: false,
      logLevel: "error",
      publicDir: false,
      build: { write: false, rollupOptions: { input: root + "src/stage/index.js", preserveEntrySignatures: "strict" } },
    }),
  )[0]
  .output.filter((c) => c.type === "chunk");
const need = new Set(),
  walk = (c) => {
    if (c && !need.has(c)) {
      need.add(c);
      c.imports.forEach((f) => walk(chunks.find((x) => x.fileName === f)));
    }
  };
walk(chunks.find((c) => c.isEntry));
const raw = [...need].reduce((a, c) => a + c.code.length, 0),
  gz = [...need].reduce((a, c) => a + gzipSync(c.code).length, 0);
// Board, celebrations and worlds came on top of the first budget of 345 kB; the bloom pipeline is a chunk of its own
console.log(`        stage with engine: ${Math.round(raw / 1024)} kB, ${Math.round(gz / 1024)} kB gzip`);
ok(gz < 400 * 1024, "bundle stays below 400 kB gzip");

const srv = await createServer({
  root,
  configFile: false,
  logLevel: "error",
  server: { port: 0, host: "127.0.0.1", hmr: false },
  optimizeDeps: { noDiscovery: true, include: [] },
});
await srv.listen();
const url = srv.resolvedUrls.local[0];
const b = await launch({ gpu }),
  foreign = [];
const open = async (w, h, query = "", dpr = 2) => {
  const p = await b.page(w, h, dpr);
  await p.goto(url + "stage-demo.html?bare&seed=4&" + query);
  await p.until("window.ready", 60000);
  return p;
};
const leave = async (p, name) => {
  ok(
    !p.errors.length,
    name + ": no errors or warnings" + (p.errors.length ? "\n" + p.errors.slice(0, 4).join("\n") : ""),
  );
  foreign.push(...p.requests.filter((r) => !r.startsWith(url) && !/^(data|blob):/.test(r)));
  await p.close();
};
const fps = [];

for (const [w, h] of [
  [390, 844],
  [1180, 820],
]) {
  const tag = w + "x" + h,
    p = await open(w, h, "bay=2", w > 800 ? 1.5 : 2),
    { ev, sleep } = p,
    shot = (n) => p.shot(`${out}${n}-${tag}.png`),
    mode = () => ev("stage.stats().mode");
  const speed = async (n) =>
    fps.push(
      `${n} ${tag}: ${await ev("stage.stats().fps")} fps, quality ${await ev("stage.stats().quality")}, ${await ev("stage.stats().drawCalls")} draw calls, ${await ev("stage.stats().triangles")} triangles`,
    );
  const timed = async (code) => ev(`(async()=>{const t=performance.now();await ${code};return performance.now()-t})()`);
  console.log("Modes at " + tag);
  await ev("stage.debug.core.setQuality(1)");
  await sleep(3200);
  await shot("02-map");
  await speed("map");
  const a = await ev("anchors");
  ok(
    a.length === 5 && a.every((k) => k.visible && k.x > 20 && k.x < w - 20 && k.y > 60 && k.y < h - 20),
    "five anchors inside the picture",
  );
  // Signs are 125 x 64 px and are only moved sideways to stay inside
  const box = a.map((k) => ({ x: Math.max(66, Math.min(w - 66, k.x)), y: k.y }));
  ok(
    box.every((k, i) => box.every((o, j) => i === j || Math.abs(k.x - o.x) >= 122 || Math.abs(k.y - o.y) >= 58)),
    "a sign fits below every island",
  );
  const canvas = await ev(
    "(()=>{const r=document.getElementById('c').getBoundingClientRect();return [r.x,r.y,r.width,r.height]})()",
  );
  ok(canvas.join() === [0, 0, w, h].join(), "the canvas fills the window");
  await ev("void show.play('m4')");
  await sleep(550);
  ok((await ev("stage.stats().clip")) === "surf", "Kroko surfs to another island");
  await shot("03-flight");
  await sleep(1300);
  ok((await mode()) === "play" && !(await ev("stage.stats().moving")), "the flight ends within 1.9 s");
  await shot("04-play");
  const r = await ev(
    `
      (() => {
        const K = stage.debug.kroko,
          c = stage.debug.core,
          s = figure(),
          f = c.project(K.x, K.y, K.z),
          t = c.project(K.x, K.y + 2 * K.s, K.z);
        return {
          in: f.x > s.x && f.x < s.x + s.width && f.y <= s.y + s.height + 4 && t.y >= s.y - 4,
          share: (f.y - t.y) / s.height,
        };
      })()
    `,
  );
  ok(r.in && r.share > 0.42, "Kroko fits his place (" + Math.round(r.share * 100) + " % of its height)");
  ok(
    await ev(
      `
        stage.debug.kroko.parts?.shades?.isVisible ??
          stage.debug.core.scene.meshes.some((m) => /shades/.test(m.name) && m.isVisible)
      `,
    ),
    "the shades are on",
  );
  await ev("show.correct()");
  await sleep(120);
  ok(
    (await ev("stage.debug.core.ripples.filter(r=>r.p>0).length")) >= 2,
    "a right answer sends several rings over the water",
  );
  await sleep(400);
  await shot("05-correct");
  await ev("stage.mood('correct',{streak:5})");
  await sleep(700);
  await shot("06-streak");
  await ev("show.wrong()");
  await sleep(600);
  await shot("07-wrong");
  await ev("show.think()");
  await sleep(900);
  await speed("play");
  // Stunts
  const R = "stage.debug.rider",
    names = [],
    times = [];
  for (let i = 0; i < 6; i++) {
    const t = await ev(`
        (async () => {
          stage.mood("correct", { streak: 1 });
          const n = ${R}.name,
            t = performance.now(),
            c = stage.debug.core,
            K = stage.debug.kroko;
          let gone = 0,
            low = 0;
          while (${R}.act) {
            await new Promise(requestAnimationFrame);
            for (const p of [K.at(0, 0.95, 0), K.at(0.7, 0, 0), K.at(-0.7, 0, 0)]) {
              const q = c.project(p.x, p.y, p.z);
              if (q.y < -6 || q.x < -6 || q.x > c.W + 6) gone++;
            }
            const b = K.joint("board"),
              f = K.joint("foot.L");
            low = Math.max(low, Math.hypot(b.x - f.x, b.y - f.y, b.z - f.z) / K.s);
          }
          return { n, ms: performance.now() - t, gone, low };
        })()
      `);
    names.push(t.n);
    times.push(t.ms);
    ok(
      t.gone === 0 && t.low < 0.45,
      `${t.n}: stays in the picture, feet on the board (${Math.round(t.ms)} ms, ${t.low.toFixed(2)})`,
    );
  }
  ok(
    names.every((n, i) => n !== names[i - 1]),
    "never the same stunt twice in a row",
  );
  ok(Math.max(...times) < 1450, "a stunt takes less than 1.45 s");
  ok(
    await ev(
      `
        (async () => {
          stage.mood("correct", { streak: 8 });
          const t = performance.now(),
            n = ${R}.name;
          while (${R}.act) await new Promise(requestAnimationFrame);
          return n === "big" && performance.now() - t < 1600;
        })()
      `,
    ),
    "eight in a row bring the big one",
  );
  ok(
    await ev(
      `
        (async () => {
          stage.mood("correct", { streak: 5 });
          await new Promise((r) => setTimeout(r, 600));
          stage.mood("idle");
          const a = ${R}.act;
          await new Promise((r) => setTimeout(r, 900));
          const K = stage.debug.kroko;
          return !a && Math.abs(K.flip.x) + Math.abs(K.flip.y) + Math.abs(K.flip.z) < 0.05 && K.y < 0.3 * K.s;
        })()
      `,
    ),
    "going on ends a stunt cleanly",
  );
  ok(await ev(`stage.mood('correct',{streak:0,first:false}),${R}.name==='hop'`), "a second try brings the small hop");
  ok(await ev("stage.mood('wrong'),stage.stats().surfing"), "a mistake makes him wobble on the board");
  await sleep(600);
  for (const g of ["headphones", "cap", "chain", "crown", "jacket2", "mirror"]) {
    await ev(`stage.setGear('${g}')`);
    await sleep(120);
    await shot("09-gear-" + g);
  }
  await ev("stage.setGear(null)");
  const back = await timed("show.map()");
  ok(back < 1700, `the way back takes ${Math.round(back)} ms`);
  ok(await ev("anchors.every(a=>a.visible)"), "the signs return with the map");
  ok(
    await ev(
      `
        (async () => {
          const q = show.play("m1");
          await new Promise((r) => setTimeout(r, 200));
          const t = performance.now();
          stage.skip();
          await q;
          return performance.now() - t < 200 && !stage.stats().moving;
        })()
      `,
    ),
    "a flight can be skipped",
  );
  await show("map");
  // A round that goes on in another bay: its islands replace the ones on the map
  await ev(
    `
      void stage.showPlay({
        island: "x2",
        figure,
        map: {
          subject: "other",
          bay: 1,
          current: "x2",
          finale: null,
          islands: ["x1", "x2", "x3", "x4"].map((id) => ({ id, stars: 0, gold: false })),
        },
      })
    `,
  );
  await sleep(300);
  ok(
    (await ev("stage.debug.S.isles.map(i=>i.id).filter(id=>id!=='finale').join()+' '+stage.debug.S.here.id")) ===
      "x1,x2,x3,x4 x2",
    "a round in another bay brings its own islands",
  );
  await ev("void stage.skip()");
  await show("map");
  async function show(name) {
    await ev(`window.show.${name}()`);
  }
  const pan = await timed("show.next()");
  ok(pan < 1800, `the next bay is reached in ${Math.round(pan)} ms`);
  ok((await ev("anchors")).length === 4, "a bay without a finale has four signs");
  await ev("show.next()");
  await ev("void show.subject()");
  await sleep(1700);
  await shot("08-other-subject");
  await ev("show.worlds()");
  await sleep(1800);
  await shot("10-worlds");
  const m = await ev("marks");
  ok(m.length === 4 && m.filter((k) => k.chosen).length === 1, "one of the worlds is in front");
  await ev("show.turn();show.turn()");
  await sleep(1200);
  await show("map");
  await sleep(300);
  for (const [kind, max] of [
    ["level", 9],
    ["world", 14],
  ]) {
    await ev(`window.fin=0;window.t0=performance.now();void show.${kind}().then(()=>fin=performance.now()-t0)`);
    await sleep(max * 600);
    await shot(`11-${kind}`);
    await p.until("fin", 20000);
    const d = await ev("fin");
    ok(d < max * 1000, `celebrate ${kind}: ${(d / 1000).toFixed(1)} s`);
    await speed(kind);
  }
  await ev("show.surf();show.pilot()");
  await sleep(8000);
  await shot("13-surf");
  await speed("surf");
  ok(await ev("score>0"), "score is reported");
  await ev("ride.pause()");
  const s0 = await ev("stage.debug.surf.sim.state.t");
  await sleep(300);
  ok((await ev("stage.debug.surf.sim.state.t")) === s0, "pause holds the ride");
  await ev("ride.resume()");
  await sleep(200);
  ok((await ev("stage.debug.surf.sim.state.t")) > s0, "resume continues");
  await ev("ride.stop()");
  ok(await ev("result&&result.reason==='stop'&&result.score>0"), "stop reports the result");
  await ev("stage.hide()");
  ok((await mode()) === "hidden", "hide");
  await leave(p, tag);
}

console.log("Special cases");
{
  const p = await open(390, 844, "calm");
  await p.sleep(500);
  await p.shot(out + "20-reduced-map.png");
  const cam = "JSON.stringify(stage.debug.core.rig.eye.asArray())",
    c = await p.ev(cam);
  await p.sleep(300);
  ok((await p.ev(cam)) === c, "reduced motion: camera stays");
  ok(
    await p.ev("(async()=>{const t=performance.now();await show.play('m4');return performance.now()-t<200})()"),
    "reduced motion: no flight",
  );
  ok(
    await p.ev("stage.mood('correct',{streak:5}),!stage.debug.rider.act&&stage.stats().surfing"),
    "reduced motion: no stunt",
  );
  ok(
    await p.ev("(async()=>{const t=performance.now();await show.level();return performance.now()-t<3500})()"),
    "reduced motion: short celebration",
  );
  await p.shot(out + "21-reduced-level.png");
  await leave(p, "reduced motion");
}
{
  const p = await open(390, 844);
  await p.sleep(800);
  p.errors.length = 0;
  await p.ev(
    `
      window.lose = document.getElementById("c").getContext("webgl2").getExtension("WEBGL_lose_context");
      lose.loseContext()
    `,
  );
  await p.sleep(500);
  await p.ev("lose.restoreContext()");
  await p.sleep(2500);
  await p.shot(out + "22-context-restored.png");
  ok(
    await p.ev("stage.stats().drawCalls>20&&!document.getElementById('c').getContext('webgl2').isContextLost()"),
    "draws again after a lost context",
  );
  p.errors = [];
  p.errors.length = 0;
  await p.close();
}
for (const look of ["night", "mix"]) {
  const p = await open(390, 844, "look=" + look);
  await p.sleep(3000);
  await p.shot(out + "23-look-" + look + ".png");
  await leave(p, "look " + look);
}
{
  const p = await open(390, 844, "wait");
  const left = await p.ev(
    `
      (async () => {
        const { createStage } = await import("./src/stage/index.js");
        const { EngineStore } = await import(
          "@babylonjs/core/Engines/engineStore.js".replace("@babylonjs", "/node_modules/@babylonjs")
        );
        stage.dispose();
        stage.dispose();
        for (let i = 0; i < 4; i++) {
          const c = document.createElement("canvas");
          c.style.cssText = "position:fixed;inset:0;width:100%;height:100%";
          document.body.append(c);
          const s = await createStage(c, { baseUrl: "./" });
          s.showMap({
            islands: [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }],
            current: "a",
            finale: { id: "f" },
          });
          await new Promise((r) => setTimeout(r, 300));
          s.dispose();
          c.remove();
        }
        return EngineStore.Instances.length;
      })()
    `,
  );
  ok(left === 0, "dispose leaves no engine behind");
  await leave(p, "dispose");
}
{
  const p = await open(390, 844, "wait&base=./nowhere/");
  ok(await p.ev("stage===null"), "missing models: createStage returns null");
  await p.close();
}
{
  const p = await b.page(390, 844);
  await p.cmd("Page.addScriptToEvaluateOnNewDocument", {
    source:
      "const g=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,...a){return /webgl/.test(t)?null:g.call(this,t,...a)}",
  });
  await p.goto(url + "stage-demo.html?wait");
  await p.until("window.ready");
  ok(await p.ev("stage===null"), "no WebGL 2: createStage returns null");
  await p.close();
}
ok(!foreign.length, "no request to another server" + (foreign.length ? ": " + foreign[0] : ""));
console.log("Frame rate (" + gpu + ")");
for (const f of fps) console.log("        " + f);
await b.close();
await srv.close();
console.log(failed ? failed + " failed" : "all passed");
process.exit(failed ? 1 : 0);
