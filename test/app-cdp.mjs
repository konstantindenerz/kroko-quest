/** Drives a headless Chromium over the DevTools protocol and serves the build under a sub path. No dependencies. */
import { spawn } from "node:child_process";
import { createReadStream, existsSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { homedir, tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { endWith } from "./end-with.mjs";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".woff2": "font/woff2",
  ".webp": "image/webp",
  ".glb": "model/gltf-binary",
  ".wasm": "application/wasm",
};

/** Static server for the build, mounted under base like on GitHub Pages. */
export async function serve(root, base) {
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
    const file = path.startsWith(base) ? join(root, normalize(path.slice(base.length)) || "index.html") : "";
    const target = file && existsSync(file) && statSync(file).isDirectory() ? join(file, "index.html") : file;
    if (!target || !target.startsWith(root) || !existsSync(target)) return res.writeHead(404).end();
    res.writeHead(200, { "content-type": TYPES[extname(target)] || "application/octet-stream" });
    createReadStream(target).pipe(res);
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return {
    url: `http://127.0.0.1:${server.address().port}${base}`,
    close: () =>
      new Promise((r) => {
        server.closeAllConnections();
        server.close(r);
      }),
  };
}

function findChrome() {
  if (process.env.CHROME_BIN) return process.env.CHROME_BIN;
  for (const base of [join(homedir(), "Library/Caches/ms-playwright"), join(homedir(), ".cache/ms-playwright")]) {
    const dirs = existsSync(base)
      ? readdirSync(base)
          .filter((d) => d.startsWith("chromium_headless_shell-"))
          .sort()
          .reverse()
      : [];
    for (const dir of dirs) {
      for (const sub of readdirSync(join(base, dir))) {
        const bin = join(base, dir, sub, "chrome-headless-shell");
        if (existsSync(bin)) return bin;
      }
    }
  }
  throw new Error("No headless Chromium found. Set CHROME_BIN.");
}

/** webgl: "off", "swiftshader" (software) or "metal" (graphics card on a Mac). */
export async function launch({ webgl = "off" } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "kroko-chrome-"));
  const gl = {
    off: ["--disable-gpu", "--disable-3d-apis"],
    swiftshader: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
    metal: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"],
  }[webgl];
  const proc = spawn(
    findChrome(),
    ["--remote-debugging-port=0", `--user-data-dir=${dir}`, "--hide-scrollbars", "--mute-audio", ...gl, "about:blank"],
    { stdio: ["ignore", "ignore", "pipe"] },
  );
  endWith(proc, dir);
  const wsUrl = await new Promise((resolve, reject) => {
    let log = "";
    proc.stderr.on("data", (d) => {
      log += d;
      const m = log.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) resolve(m[1]);
    });
    proc.on("exit", (code) => reject(new Error(`Chromium exited: ${code}\n${log}`)));
    setTimeout(() => reject(new Error(`Chromium does not start\n${log}`)), 15000).unref();
  });
  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
  let seq = 0;
  const waiting = new Map();
  const listeners = new Set();
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (!m.id) return listeners.forEach((fn) => fn(m));
    const w = waiting.get(m.id);
    waiting.delete(m.id);
    if (m.error) w?.reject(new Error(m.error.message));
    else w?.resolve(m.result);
  };
  const send = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      const id = ++seq;
      waiting.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params, sessionId }));
    });

  async function page(width, height, { reduced = false } = {}) {
    const { browserContextId } = await send("Target.createBrowserContext");
    const { targetId } = await send("Target.createTarget", { url: "about:blank", browserContextId });
    const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
    const cmd = (method, params) => send(method, params, sessionId);
    const errors = [];
    const requests = [];
    listeners.add(({ sessionId: from, method, params: p }) => {
      if (from !== sessionId) return;
      if (method === "Runtime.exceptionThrown")
        errors.push(`exception: ${p.exceptionDetails.exception?.description || p.exceptionDetails.text}`);
      if (method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(p.type))
        errors.push(`console.${p.type}: ${p.args.map((a) => a.value || a.description).join(" ")}`);
      if (method === "Log.entryAdded" && p.entry.level === "error")
        errors.push(`log: ${p.entry.text} ${p.entry.url || ""}`);
      if (method === "Network.requestWillBeSent") requests.push(p.request.url);
    });
    for (const domain of ["Page", "Runtime", "Network", "Log"]) await cmd(`${domain}.enable`);
    const size = (w, h) =>
      cmd("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 2, mobile: true });
    await size(width, height);
    await cmd("Emulation.setTouchEmulationEnabled", { enabled: true });
    if (reduced)
      await cmd("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });

    const ev = async (expression) => {
      const r = await cmd("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails)
        throw new Error(
          `In the page: ${r.exceptionDetails.exception?.description || r.exceptionDetails.text}\n  at: ${expression.slice(0, 200)}`,
        );
      return r.result.value;
    };
    const until = async (expr, ms = 8000) => {
      const start = Date.now();
      while (Date.now() - start < ms) {
        if (await ev(`!!(${expr})`)) return;
        await sleep(40);
      }
      throw new Error(`Timed out waiting for: ${expr}`);
    };
    const load = async (action) => {
      const loaded = new Promise((resolve) => {
        const fn = (m) => {
          if (m.sessionId !== sessionId || m.method !== "Page.loadEventFired") return;
          listeners.delete(fn);
          resolve();
        };
        listeners.add(fn);
      });
      await action();
      await loaded;
      await sleep(120);
    };
    const codes = { Enter: 13, Backspace: 8, Tab: 9, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 };
    const key = async (name) => {
      const text = name === "Enter" ? "\r" : name.length === 1 ? name : undefined;
      const windowsVirtualKeyCode = codes[name] ?? 0;
      await cmd("Input.dispatchKeyEvent", { key: name, text, windowsVirtualKeyCode, type: "keyDown" });
      await cmd("Input.dispatchKeyEvent", { key: name, windowsVirtualKeyCode, type: "keyUp" });
    };
    return {
      errors,
      requests,
      cmd,
      size,
      ev,
      until,
      sleep,
      key,
      goto: (url) => load(() => cmd("Page.navigate", { url })),
      reload: () => load(() => cmd("Page.reload")),
      /** A real click in the middle of the element as soon as it stands still; fails when something covers it. */
      async click(selector) {
        let r = null,
          last = null;
        for (let i = 0; i < 15; i++) {
          last = r;
          r = await ev(`(()=>{const e=document.querySelector(${JSON.stringify(selector)}); if(!e)return null;
            const v=e.getBoundingClientRect(); if(v.top<0||v.bottom>innerHeight) e.scrollIntoView({block:"center"});
            const b=e.getBoundingClientRect(),x=b.left+b.width/2,y=b.top+b.height/2,t=document.elementFromPoint(x,y);
            return {x,y,hit:!!t&&(t===e||e.contains(t)),over:t&&t.outerHTML.slice(0,90)}})()`);
          // A board that is still rising would be somewhere else by the time of the click
          if (r?.hit && last && Math.hypot(r.x - last.x, r.y - last.y) < 1) break;
          await sleep(last ? 80 : 30);
        }
        if (!r) throw new Error(`Missing: ${selector}`);
        if (!r.hit) throw new Error(`Covered: ${selector} by ${r.over}`);
        const mouse = { x: r.x, y: r.y, button: "left", clickCount: 1 };
        await cmd("Input.dispatchMouseEvent", { ...mouse, type: "mousePressed" });
        await cmd("Input.dispatchMouseEvent", { ...mouse, type: "mouseReleased" });
        await sleep(30);
      },
      async type(text) {
        for (const ch of text) await key(ch);
      },
      async shot(file) {
        const { data } = await cmd("Page.captureScreenshot", { format: "png" });
        writeFileSync(file, Buffer.from(data, "base64"));
      },
      close: () => send("Target.disposeBrowserContext", { browserContextId }),
    };
  }

  return {
    page,
    async close() {
      ws.close();
      proc.kill();
      await sleep(250);
      rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
    },
  };
}
