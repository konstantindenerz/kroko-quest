/** Kroko-Surf without WebGL: draws the course of the shared simulation on a 2D canvas. Same controls object as stage.surf(). */
import { h } from "./dom.js";
import { createSurf, KINDS, LANE } from "../stage/surf-sim.js";
import { sound } from "./sound.js";

const COLORS = { buoy: "#ff8a3d", crate: "#b98a5a", float: "#ff4f9a", boat: "#38b6ff", ramp: "#19e3d6", coin: "#ffc83d" };
const VIEW = 60;

export function flatSurf(slot, { seconds, onScore, onEnd }) {
  const canvas = h("canvas", { class: "surf-2d", "aria-hidden": "true" });
  slot.append(canvas);
  const g = canvas.getContext("2d");
  const sim = createSurf({ seed: Date.now() % 1e9, seconds });
  const S = sim.state;
  let last = performance.now();
  let frame = 0;
  let paused = false;
  let ended = false;
  let w = 0;
  let hh = 0;

  const size = () => {
    const ratio = Math.min(2, devicePixelRatio || 1);
    w = slot.clientWidth;
    hh = slot.clientHeight;
    canvas.width = w * ratio;
    canvas.height = hh * ratio;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
  };
  const watch = new ResizeObserver(size);
  watch.observe(slot);
  size();

  /** Position on screen for a point d metres ahead, x metres sideways and y metres up. */
  const project = (x, d, y = 0) => {
    const k = 9 / (9 + d);
    const horizon = hh * 0.3;
    return { x: w / 2 + x * k * Math.min(w / 8.5, 95), y: horizon + (hh * 0.8 - horizon) * k - y * k * 46, k };
  };

  const box = (o) => {
    const K = KINDS[o.kind];
    const d = o.s - S.s;
    const p = project(o.x, Math.max(-4, d), 0);
    const unit = Math.min(w / 8.5, 95) * p.k;
    const width = K.w * 2 * unit;
    const height = Math.max(0.5, K.h) * 46 * p.k;
    g.globalAlpha = Math.min(1, (VIEW - d) / 12);
    g.fillStyle = COLORS[o.kind];
    if (o.kind === "coin") {
      g.beginPath();
      g.arc(p.x, p.y - o.y * 46 * p.k, 13 * p.k + 2, 0, 7);
      g.fill();
    } else if (o.kind === "ramp") {
      const far = project(o.x, Math.max(-3, d + K.len), 1.1);
      g.beginPath();
      g.moveTo(p.x - width / 2, p.y);
      g.lineTo(p.x + width / 2, p.y);
      g.lineTo(far.x + (width / 2) * (far.k / p.k), far.y);
      g.lineTo(far.x - (width / 2) * (far.k / p.k), far.y);
      g.fill();
    } else {
      g.beginPath();
      g.roundRect(p.x - width / 2, p.y - height, width, height, o.kind === "crate" ? 3 : height * 0.4);
      g.fill();
    }
    g.globalAlpha = 1;
  };

  const kroko = () => {
    const p = project(S.x, 0, S.y);
    const lean = Math.max(-0.35, Math.min(0.35, S.vx * 0.03));
    g.save();
    g.translate(p.x, p.y);
    g.rotate(lean);
    if (S.safe > 0) g.globalAlpha = 0.6;
    g.fillStyle = "#ffc83d";
    g.beginPath();
    g.ellipse(0, 0, 34, 9, 0, 0, 7);
    g.fill();
    g.fillStyle = "#25a45c";
    g.beginPath();
    g.roundRect(-13, -56, 26, 50, 11);
    g.fill();
    g.beginPath();
    g.roundRect(-15, -78, 30, 28, 10);
    g.fill();
    g.fillStyle = "#2b2f6b";
    g.fillRect(-14, -44, 28, 26);
    g.restore();
  };

  const draw = () => {
    const sky = g.createLinearGradient(0, 0, 0, hh);
    sky.addColorStop(0, "#0b1030");
    sky.addColorStop(0.3, "#4a2c7c");
    sky.addColorStop(0.301, "#0e3a5c");
    sky.addColorStop(1, "#0b1a3c");
    g.fillStyle = sky;
    g.fillRect(0, 0, w, hh);
    g.fillStyle = "#ff8a3d";
    g.beginPath();
    g.arc(w / 2, hh * 0.3, Math.min(w, hh) * 0.13, Math.PI, 0);
    g.fill();
    g.strokeStyle = "#19e3d6";
    for (let i = 0; i < 14; i++) {
      const d = i * 5 - (S.s % 5);
      const a = project(-LANE * 1.6, d);
      const b = project(LANE * 1.6, d);
      g.globalAlpha = 0.28 * a.k;
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.stroke();
    }
    g.globalAlpha = 1;
    const ahead = S.objs.filter((o) => !o.gone && o.s - S.s < VIEW && o.s - S.s > -3).sort((a, b) => b.s - a.s);
    ahead.filter((o) => o.s >= S.s).forEach(box);
    kroko();
    ahead.filter((o) => o.s < S.s).forEach(box);
    // Lives and remaining time
    g.fillStyle = "#19e3d6";
    g.fillRect(16, 12, (w - 32) * Math.max(0, 1 - S.t / S.T), 4);
    for (let i = 0; i < 3; i++) {
      g.globalAlpha = i < S.lives ? 1 : 0.25;
      g.beginPath();
      g.arc(24 + i * 18, 32, 6, 0, 7);
      g.fill();
    }
    g.globalAlpha = 1;
  };

  const finish = () => {
    if (ended) return;
    ended = true;
    cancelAnimationFrame(frame);
    onEnd({ score: S.score, coins: S.coins, reason: S.over || "stop" });
  };

  const loop = (now) => {
    if (paused || ended) return;
    for (const e of sim.tick((now - last) / 1000)) {
      if (e.type === "coin") sound.coin();
      else if (e.type === "hit") sound.bad();
      else if (e.type === "jump" || e.type === "ramp") sound.tap();
    }
    last = now;
    draw();
    onScore(S.score);
    if (S.over) return finish();
    frame = requestAnimationFrame(loop);
  };
  frame = requestAnimationFrame((now) => { last = now; loop(now); });

  return {
    move: (d) => sim.move(d),
    jump: () => sim.jump(),
    pause() { paused = true; cancelAnimationFrame(frame); },
    resume() { if (!paused || ended) return; paused = false; last = performance.now(); frame = requestAnimationFrame(loop); },
    stop() { sim.stop(); finish(); },
    dispose() { ended = true; cancelAnimationFrame(frame); watch.disconnect(); canvas.remove(); },
  };
}
