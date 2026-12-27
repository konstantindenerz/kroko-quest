// Plays every stage mode in a headless Chromium and writes screenshots to shots/stage/.
// Usage: node test/stage.browser.mjs            (graphics card on macOS, software rendering elsewhere)
//        STAGE_GPU=swiftshader node test/stage.browser.mjs
import { mkdirSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { build, createServer } from "vite";
import { launch } from "./stage-cdp.mjs";

const root = fileURLToPath(new URL("..", import.meta.url)), out = root + "shots/stage/"; mkdirSync(out, { recursive: true });
const gpu = process.env.STAGE_GPU || (process.platform === "darwin" ? "metal" : "swiftshader");
let failed = 0; const ok = (c, msg) => { if (!c) failed++; console.log((c ? "  ok    " : "  FAIL  ") + msg); };

console.log("Bundle");
const chunks = [].concat(await build({ root, configFile: false, logLevel: "error", publicDir: false, build: { write: false, rollupOptions: { input: root + "src/stage/index.js", preserveEntrySignatures: "strict" } } }))[0].output.filter(c => c.type === "chunk");
const need = new Set(), walk = c => { if (c && !need.has(c)) { need.add(c); c.imports.forEach(f => walk(chunks.find(x => x.fileName === f))); } }; walk(chunks.find(c => c.isEntry));
const raw = [...need].reduce((a, c) => a + c.code.length, 0), gz = [...need].reduce((a, c) => a + gzipSync(c.code).length, 0);
console.log(`        stage with engine: ${Math.round(raw / 1024)} kB, ${Math.round(gz / 1024)} kB gzip`); ok(gz < 345 * 1024, "bundle stays below 345 kB gzip");

const srv = await createServer({ root, configFile: false, logLevel: "error", server: { port: 0, host: "127.0.0.1", hmr: false }, optimizeDeps: { noDiscovery: true, include: [] } }); await srv.listen(); const url = srv.resolvedUrls.local[0];
const b = await launch({ gpu }), foreign = [];
const open = async (w, h, query = "", dpr = 2) => { const p = await b.page(w, h, dpr); await p.goto(url + "stage-demo.html?bare&seed=4&" + query); await p.until("window.ready", 60000); return p; };
const leave = async (p, name) => { ok(!p.errors.length, name + ": no errors or warnings" + (p.errors.length ? "\n" + p.errors.slice(0, 4).join("\n") : "")); foreign.push(...p.requests.filter(r => !r.startsWith(url) && !/^(data|blob):/.test(r))); await p.close(); };
const fps = [];

for (const [w, h] of [[390, 844], [1180, 820]]) {
  const tag = w + "x" + h, p = await open(w, h, "", w > 800 ? 1.5 : 2), { ev, sleep } = p, shot = n => p.shot(`${out}${n}-${tag}.png`), mode = () => ev("stage.stats().mode");
  const speed = async n => fps.push(`${n} ${tag}: ${await ev("stage.stats().fps")} fps, quality ${await ev("stage.stats().quality")}, ${await ev("stage.stats().drawCalls")} draw calls, ${await ev("stage.stats().triangles")} triangles`);
  console.log("Modes at " + tag);
  await ev("stage.debug.core.setQuality(0)"); await sleep(400); await shot("01-map-power-on"); await sleep(3200); await shot("02-map"); await speed("map");
  const a = await ev("anchors");
  ok(a.length === 5 && a.every(k => k.visible && k.x > 20 && k.x < w - 20 && k.y > 60 && k.y < h - 20), "five anchors inside the picture");
  ok(a.every((k, i) => a.every((o, j) => i === j || Math.hypot(k.x - o.x, k.y - o.y) > 60)), "anchors are at least 60 px apart");
  const t = await ev("(async()=>{const t=performance.now();const q=stage.travel('m4');await new Promise(r=>setTimeout(r,550));window.mid=stage.stats().clip;await q;return performance.now()-t})()");
  ok(t <= 1700, "travel takes " + Math.round(t) + " ms"); ok(await ev("mid") === "surf", "surf clip while travelling");
  await ev("void stage.travel('m1')"); await sleep(600); await shot("03-travel");
  ok(await ev("(async()=>{let one=0;const x=stage.travel('m3').then(()=>one=1);const y=stage.travel('m2');await x;const early=one;await y;return early===1})()"), "a new travel call cancels the running one");
  await ev("show.play()"); await sleep(900); await shot("04-play"); ok(await mode() === "play", "task view");
  const r = await ev("(()=>{const K=stage.debug.kroko,c=stage.debug.core,s=document.getElementById('slot').getBoundingClientRect(),f=c.project(0,K.y,K.z),t=c.project(0,K.y+2,K.z);return {in:f.x>s.left&&f.x<s.right&&f.y<=s.bottom+2&&t.y>=s.top-2,share:(f.y-t.y)/s.height}})()");
  ok(r.in && r.share > 0.5, "Kroko fits the slot (" + Math.round(r.share * 100) + " % of its height)");
  await ev("show.correct()"); await sleep(500); await shot("05-correct"); await ev("stage.mood('correct',{streak:4})"); await sleep(700); await shot("06-streak"); await ev("show.wrong()"); await sleep(600); await shot("07-wrong"); await ev("show.think()"); await sleep(900); await shot("08-think"); await speed("play");
  for (const g of ["shades", "headphones", "cap", "chain", "crown", "jacket2"]) { await ev(`stage.setGear('${g}')`); await sleep(120); await shot("09-gear-" + g); } await ev("stage.setGear(null)");
  for (const [kind, max, at] of [["level", 6, [1.5, 1.6, 1.3]], ["world", 9, [2.4, 2.2, 2.4]]]) {
    await ev(`window.fin=0;window.t0=performance.now();void show.${kind}().then(()=>fin=performance.now()-t0)`); let i = 0; for (const s of at) { await sleep(s * 1000); await shot(`${kind === "level" ? 10 : 11}-${kind}-${++i}`); }
    await p.until("fin", 20000); const d = await ev("fin"); ok(d < max * 1000 + 800, `celebrate ${kind}: ${(d / 1000).toFixed(1)} s`); await speed(kind);
  }
  ok(await ev("(async()=>{const q=stage.celebrate('level');await new Promise(r=>setTimeout(r,300));const t=performance.now();show.map();await q;return performance.now()-t<100})()"), "showMap skips a celebration");
  await ev("show.surf();show.pilot()"); await sleep(2500); await shot("12-surf-start"); await sleep(5500); await shot("13-surf"); await sleep(9000); await shot("14-surf"); await speed("surf");
  ok(await ev("score>0"), "score is reported"); await ev("ride.pause()"); const s0 = await ev("stage.debug.surf.sim.state.t"); await sleep(300); ok(await ev("stage.debug.surf.sim.state.t") === s0, "pause holds the ride"); await ev("ride.resume()"); await sleep(200); ok(await ev("stage.debug.surf.sim.state.t") > s0, "resume continues");
  await ev("show.pilot()"); await p.until("stage.debug.surf.sim.state.lives<3", 30000); await sleep(150); await shot("15-surf-hit"); await ev("ride.stop()"); ok(await ev("result&&result.reason==='stop'&&result.score>0"), "stop reports the result");
  await ev("stage.hide()"); ok(await mode() === "hidden", "hide");
  await leave(p, tag);
}

console.log("Map window inside the page: a label of 125 x 58 px fits below every island");
for (const [w, h, more] of [[358, 385, "&nofinale"], [358, 385, ""], [328, 350, "&nofinale"], [788, 350, ""], [788, 740, ""]]) {
  const p = await open(w + 32, h + 45, `h=${h}${more}`); await p.sleep(2600); const a = await p.ev("anchors"), name = `${w}x${h}${more ? "" : " with finale"}`;
  // Side limits and stacking are up to the app; here labels are only moved sideways to stay inside
  const box = a.map(k => ({ x: Math.max(66, Math.min(w - 66, k.x)), y: k.y }));
  ok(a.length === (more ? 4 : 5) && a.every(k => k.y > 0 && k.y + 58 <= h && k.x > 0 && k.x < w) && box.every((k, i) => box.every((o, j) => i === j || Math.abs(k.x - o.x) >= 122 || Math.abs(k.y - o.y) >= 58)), name);
  await p.shot(`${out}30-window-${w}x${h}${more ? "" : "-finale"}.png`); await leave(p, name);
}

console.log("Special cases");
{ const p = await open(390, 844, "calm"); await p.sleep(500); await p.shot(out + "20-reduced-map.png"); const cam = "JSON.stringify(stage.debug.core.rig.eye.asArray())", c = await p.ev(cam); await p.ev("stage.travel('m4')"); ok(await p.ev(cam) === c, "reduced motion: camera stays"); ok(await p.ev("(async()=>{const t=performance.now();await show.level();return performance.now()-t<3500})()"), "reduced motion: short celebration"); await p.shot(out + "21-reduced-level.png"); await leave(p, "reduced motion"); }
{ const p = await open(390, 844); await p.sleep(800); p.errors.length = 0; await p.ev("window.lose=document.getElementById('c').getContext('webgl2').getExtension('WEBGL_lose_context');lose.loseContext()"); await p.sleep(500); await p.ev("lose.restoreContext()"); await p.sleep(2500); await p.shot(out + "22-context-restored.png"); ok(await p.ev("stage.stats().drawCalls>20&&!document.getElementById('c').getContext('webgl2').isContextLost()"), "draws again after a lost context"); p.errors = []; p.errors.length = 0; await p.close(); }
for (const look of ["night", "mix"]) { const p = await open(390, 844, "look=" + look); await p.sleep(3000); await p.shot(out + "23-look-" + look + ".png"); await leave(p, "look " + look); }
{ const p = await open(390, 844, "wait"); const left = await p.ev(`(async()=>{const {createStage}=await import("./src/stage/index.js");const {EngineStore}=await import("@babylonjs/core/Engines/engineStore.js".replace("@babylonjs","/node_modules/@babylonjs"));stage.dispose();stage.dispose();for(let i=0;i<4;i++){const c=document.createElement("canvas");c.style.cssText="position:fixed;inset:0;width:100%;height:100%";document.body.append(c);const s=await createStage(c,{baseUrl:"./"});s.showMap({islands:[{id:"a"},{id:"b"}],current:"a",finale:{id:"f"}});await new Promise(r=>setTimeout(r,300));s.dispose();c.remove()}return EngineStore.Instances.length})()`); ok(left === 0, "dispose leaves no engine behind"); await leave(p, "dispose"); }
{ const p = await open(390, 844, "wait&base=./nowhere/"); ok(await p.ev("stage===null"), "missing models: createStage returns null"); await p.close(); }
{ const p = await b.page(390, 844); await p.cmd("Page.addScriptToEvaluateOnNewDocument", { source: "const g=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,...a){return /webgl/.test(t)?null:g.call(this,t,...a)}" }); await p.goto(url + "stage-demo.html?wait"); await p.until("window.ready"); ok(await p.ev("stage===null"), "no WebGL 2: createStage returns null"); await p.close(); }
ok(!foreign.length, "no request to another server" + (foreign.length ? ": " + foreign[0] : ""));
console.log("Frame rate (" + gpu + ")"); for (const f of fps) console.log("        " + f);
await b.close(); await srv.close(); console.log(failed ? failed + " failed" : "all passed"); process.exit(failed ? 1 : 0);
