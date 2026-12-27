// Drives a headless Chromium over the DevTools protocol. No dependencies.
import { spawn } from "node:child_process";
import { endWith } from "./end-with.mjs";
import { readdirSync, existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

function findChrome() {
  if (process.env.CHROME_BIN) return process.env.CHROME_BIN;
  for (const base of [join(homedir(), "Library/Caches/ms-playwright"), join(homedir(), ".cache/ms-playwright")]) {
    for (const d of existsSync(base)
      ? readdirSync(base)
          .filter((d) => d.startsWith("chromium_headless_shell-"))
          .sort()
          .reverse()
      : [])
      for (const sub of readdirSync(join(base, d))) {
        const bin = join(base, d, sub, "chrome-headless-shell");
        if (existsSync(bin)) return bin;
      }
  }
  throw new Error("No headless Chromium found. Set CHROME_BIN.");
}

// gpu: "metal" renders on the graphics card, "swiftshader" in software (slow, but available everywhere)
export async function launch({ gpu = "swiftshader" } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "stage-chrome-"));
  const proc = spawn(
    findChrome(),
    [
      "--remote-debugging-port=0",
      "--user-data-dir=" + dir,
      "--hide-scrollbars",
      "--mute-audio",
      "--use-angle=" + gpu,
      ...(gpu === "swiftshader" ? ["--enable-unsafe-swiftshader"] : ["--enable-gpu", "--ignore-gpu-blocklist"]),
      "about:blank",
    ],
    { stdio: ["ignore", "ignore", "pipe"] },
  );
  endWith(proc, dir);
  const wsUrl = await new Promise((res, rej) => {
    let buf = "";
    proc.stderr.on("data", (d) => {
      buf += d;
      const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) res(m[1]);
    });
    proc.on("exit", (c) => rej(new Error("Chromium exited: " + c + "\n" + buf)));
    setTimeout(() => rej(new Error("Chromium does not start\n" + buf)), 60000).unref();
  });
  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => {
    ws.onopen = res;
    ws.onerror = rej;
  });
  let seq = 0;
  const waiting = new Map(),
    listeners = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && waiting.has(m.id)) {
      const w = waiting.get(m.id);
      waiting.delete(m.id);
      m.error ? w.rej(new Error(m.error.message)) : w.res(m.result);
    } else if (m.method) listeners.forEach((l) => l(m));
  };
  const send = (method, params = {}, sessionId) =>
    new Promise((res, rej) => {
      const id = ++seq;
      waiting.set(id, { res, rej });
      ws.send(JSON.stringify({ id, method, params, sessionId }));
    });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function page(width, height, dpr = 2) {
    const { targetId } = await send("Target.createTarget", { url: "about:blank" }),
      { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
    const cmd = (m, p) => send(m, p, sessionId),
      errors = [],
      requests = [];
    listeners.push((m) => {
      if (m.sessionId !== sessionId) return;
      const p = m.params;
      if (m.method === "Runtime.exceptionThrown")
        errors.push("exception: " + (p.exceptionDetails.exception?.description || p.exceptionDetails.text));
      if (m.method === "Runtime.consoleAPICalled" && (p.type === "error" || p.type === "warning"))
        errors.push("console." + p.type + ": " + p.args.map((a) => a.value || a.description).join(" "));
      if (m.method === "Network.requestWillBeSent") requests.push(p.request.url);
    });
    await cmd("Page.enable");
    await cmd("Runtime.enable");
    await cmd("Network.enable");
    const size = (w, h) =>
      cmd("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: dpr, mobile: true });
    await size(width, height);
    const ev = async (expression) => {
      const r = await cmd("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails)
        throw new Error(
          "In the browser: " +
            (r.exceptionDetails.exception?.description || r.exceptionDetails.text) +
            "\n  at: " +
            expression.slice(0, 200),
        );
      return r.result.value;
    };
    return {
      errors,
      requests,
      ev,
      sleep,
      cmd,
      size,
      async goto(url) {
        const loaded = new Promise((res) => {
          const l = (m) => {
            if (m.sessionId === sessionId && m.method === "Page.loadEventFired") {
              listeners.splice(listeners.indexOf(l), 1);
              res();
            }
          };
          listeners.push(l);
        });
        await cmd("Page.navigate", { url });
        await loaded;
      },
      async until(expr, ms = 30000) {
        const t = Date.now();
        while (Date.now() - t < ms) {
          if (await ev("!!(" + expr + ")")) return true;
          await sleep(60);
        }
        throw new Error("timed out waiting for " + expr);
      },
      async shot(file) {
        const r = await cmd("Page.captureScreenshot", { format: "png" });
        writeFileSync(file, Buffer.from(r.data, "base64"));
      },
      close: () => send("Target.closeTarget", { targetId }),
    };
  }
  return {
    page,
    async close() {
      try {
        ws.close();
      } catch {
        /* already closed */
      }
      proc.kill();
      await sleep(200);
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
