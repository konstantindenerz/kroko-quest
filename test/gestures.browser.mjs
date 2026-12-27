// Plays every gesture on the stage, measures it and writes an overview to shots/gestures/.
// Usage: node test/gestures.browser.mjs [phone|desktop|rules|lite]     (without a word: all parts, one after the other)
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { launch } from "./stage-cdp.mjs";

const root = fileURLToPath(new URL("..", import.meta.url)),
  out = root + "shots/gestures/";
mkdirSync(out, { recursive: true });
const PARTS = ["phone", "desktop", "rules", "lite"],
  parts = process.argv[2] ? [process.argv[2]] : PARTS;
const PEAK = {
  shaka: 1.1,
  pistols: 1.0,
  thumbsup: 1.2,
  wink: 1.55,
  salute: 0.8,
  point: 1.4,
  nod: 1.0,
  cheerup: 1.95,
  look: 1.5,
};
let failed = 0;
const ok = (c, msg) => {
  if (!c) failed++;
  console.log((c ? "  ok    " : "  FAIL  ") + msg);
};
const srv = await createServer({
  root,
  configFile: false,
  logLevel: "error",
  server: { port: 0, host: "127.0.0.1", hmr: false },
  optimizeDeps: { noDiscovery: true, include: [] },
});
await srv.listen();
const url = srv.resolvedUrls.local[0];
const b = await launch({ gpu: process.env.STAGE_GPU || (process.platform === "darwin" ? "metal" : "swiftshader") });
const open = async (w, h, query = "", dpr = 2) => {
  const p = await b.page(w, h, dpr);
  await p.goto(url + "stage-demo.html?bare&seed=4&q=1&" + query);
  await p.until("window.ready", 60000);
  return p;
};
const leave = async (p, name) => {
  ok(
    !p.errors.length,
    name + ": no errors or warnings" + (p.errors.length ? "\n" + p.errors.slice(0, 4).join("\n") : ""),
  );
  await p.close();
};
// From here on time only passes in adv(), so a slow machine measures the same
const FREEZE = `
    window.requestAnimationFrame = () => 0;
    window.K = stage.debug.kroko;
    window.C = stage.debug.core;
    window.adv = (s) => {
      for (let i = 0; i < Math.round(s * 60); i++) stage.debug.step(1 / 60);
    };
    0
  `;
const HEAD =
  "(()=>{const e=C.rig.eye.subtract(K.joint('head')).normalize(),f=K.facing();return f.x*e.x+f.y*e.y+f.z*e.z})()";

for (const part of parts.filter((p) => p === "phone" || p === "desktop")) {
  const [w, h] = part === "phone" ? [390, 844] : [1280, 800],
    p = await open(w, h);
  console.log(`Gestures at ${w} x ${h}`);
  await p.sleep(800);
  await p.ev("void show.play('m2')");
  await p.sleep(2600);
  await p.ev(FREEZE);
  await p.ev("stage.debug.gestures.enter('');K.over(null);adv(1)");
  const away = await p.ev(HEAD);
  ok(away < 0.8, `while surfing he looks along the board (${away.toFixed(2)})`);
  for (const [name, at] of Object.entries(PEAK)) {
    await p.ev(
      `
        stage.debug.gesture("${name}");
        window.gap = 0;
        for (let i = 0; i < ${Math.round(at * 60)}; i++) {
          stage.debug.step(1 / 60);
          const b = K.joint("board"),
            f = K.joint("foot.L");
          gap = Math.max(gap, Math.hypot(b.x - f.x, b.y - f.y, b.z - f.z) / K.s);
        }
      `,
    );
    const r = await p.ev(
      `
        ({
          look: ${HEAD},
          gap,
          name: stage.stats().gesture,
          surf: stage.stats().surfing,
          out: K.outline(5).filter((q) => {
            const c = C.project(q.x, q.y, q.z);
            return c.x < 0 || c.y < 0 || c.x > C.W || c.y > C.H;
          }).length,
        })
      `,
    );
    ok(
      r.name === name && r.surf && r.look > 0.85 && r.gap < 0.45 && !r.out,
      `${name}: eyes on the player (${r.look.toFixed(2)}), feet on the board (${r.gap.toFixed(2)}), whole figure in the picture`,
    );
    await p.shot(`${out}${part}-${name}.png`);
    // Soft from start to end: no joint jumps between two frames
    const jump = await p.ev(
      `
        (() => {
          K.over(null);
          adv(1);
          stage.debug.gesture("${name}");
          let last = null,
            max = 0;
          for (let i = 0; i < ${Math.round(60 * 3.8)}; i++) {
            stage.debug.step(1 / 60);
            const n = ["head", "hand.L", "hand.R", "shades"].map((j) => K.joint(j));
            if (last)
              n.forEach(
                (v, k) => (max = Math.max(max, Math.hypot(v.x - last[k].x, v.y - last[k].y, v.z - last[k].z) / K.s)),
              );
            last = n;
          }
          return max;
        })()
      `,
    );
    ok(jump < 0.09, `${name}: soft, at most ${(jump * 60).toFixed(1)} body units per second`);
    ok(await p.ev("!K.busy"), `${name}: ends by itself`);
  }
  await leave(p, part);
}

if (parts.includes("rules")) {
  console.log("When he shows them");
  const p = await open(390, 844),
    { ev } = p,
    name = "stage.stats().gesture";
  await p.sleep(800);
  await ev("window.seen=[];void show.map()");
  await p.sleep(1500);
  await ev(FREEZE);
  const watch = `
      window.look = (s) => {
        const out = [];
        let was = stage.stats().gesture;
        for (let i = 0; i < s * 30; i++) {
          stage.debug.step(1 / 30);
          const n = stage.stats().gesture;
          if (n && n !== was) out.push(n);
          was = n;
        }
        return out;
      };
      0
    `;
  await ev(watch);
  const m = await ev("look(40)");
  ok(m.length >= 2 && m.length <= 4 && m.every((n, i) => n !== m[i - 1]), "waiting on the map: " + m.join(", "));
  await ev("stage.debug.gesture('wink');adv(1.5)");
  await p.shot(out + "map.png");
  await ev("stage.debug.gestures.enter('');adv(12);void show.play('m1')");
  const s = await ev("look(4)");
  ok(s.length === 1, "a round begins with " + s);
  await ev("look(10)");
  await ev("stage.mood('correct',{streak:1})");
  await ev("adv(.4)");
  const a = await ev("[stage.debug.rider.name,stage.stats().gesture]");
  ok(!a[0] !== !a[1], "a right answer brings a stunt or a gesture: " + a.join(""));
  await ev("look(10)");
  await ev("stage.debug.gesture('shaka');adv(1);dispatchEvent(new KeyboardEvent('keydown',{key:'a'}));adv(.4)");
  ok(await ev(`!${name}`), "typing ends a gesture at once");
  ok(
    (await ev(
      `
        (() => {
          let n = 0;
          for (let i = 0; i < 40; i++) {
            dispatchEvent(new KeyboardEvent("keydown", { key: "a" }));
            n += look(1.5).length;
          }
          return n;
        })()
      `,
    )) === 0,
    "none within a minute of typing",
  );
  const q = await ev("look(31)");
  ok(q.length === 1, "after a quiet time: " + q);
  await ev("look(9)");
  await ev("stage.mood('wrong')");
  const x = await ev("look(4)");
  ok(x.join() === "cheerup", "after a mistake: " + x);
  await ev("look(9);stage.debug.gesture('shaka');adv(.8);stage.mood('correct',{streak:3})");
  ok(await ev("!!stage.debug.rider.act"), "a stunt takes over from a gesture");
  await ev("adv(4)");
  ok(await ev("stage.stats().surfing"), "and he goes on surfing");
  await leave(p, "rules");
  const c = await open(390, 844, "calm");
  await c.ev("void show.play('m1')");
  await c.sleep(300);
  await c.ev(FREEZE);
  await c.ev(watch);
  const l = await c.ev("look(120)");
  ok(l.length > 0 && l.every((n) => n === "look"), `reduced motion: only the calm look (${l.length} in two minutes)`);
  await leave(c, "reduced motion");
}

if (parts.includes("lite")) {
  console.log("Full and light model");
  const cost = {};
  for (const model of ["kroko", "kroko-lite"]) {
    const p = await open(390, 844, "model=" + model);
    await p.sleep(800);
    await p.ev("void show.play('m2')");
    await p.sleep(2600);
    await p.ev(FREEZE);
    await p.ev("stage.debug.gestures.enter('');K.over(null);adv(1)");
    const own = async () =>
      p.ev(
        `
          (() => {
            const m = C.scene.meshes.filter((m) => m.isEnabled() && m.parent === K.root);
            return { calls: m.length, triangles: m.reduce((s, x) => s + x.getTotalIndices() / 3, 0) };
          })()
        `,
      );
    cost[model] = await own();
    await p.shot(`${out}${model}-surf.png`);
    for (const gear of ["headphones", "cap", "chain", "crown", "jacket2", "mirror"]) {
      await p.ev(`stage.setGear('${gear}');adv(.2)`);
      await p.shot(`${out}${model}-${gear}.png`);
      if (gear === "jacket2") cost[model].jacket = await own();
    }
    await p.ev("stage.setGear(null);void show.map()");
    await p.ev("adv(3)");
    await p.shot(`${out}${model}-map.png`);
    await leave(p, model);
  }
  for (const [m, c] of Object.entries(cost))
    console.log(
      `        ${m}: ${c.calls} draw calls, ${c.triangles} triangles; with blazer ${c.jacket.calls} and ${c.jacket.triangles}`,
    );
  ok(
    cost["kroko-lite"].triangles <= 12600 && cost["kroko-lite"].calls <= 5,
    "the light figure with board stays below 12,600 triangles and 5 draw calls",
  );
}
await b.close();
await srv.close();
console.log(failed ? failed + " failed" : "all passed");
process.exit(failed ? 1 : 0);
