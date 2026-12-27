/**
 * Kroko-Surf without WebGL: draws the course of the shared simulation on a 2D canvas. Same controls object as
 * stage.surf().
 */
import { h } from "./dom.js";
import { createSurf, KINDS, LANE } from "../stage/surf-sim.js";
import { sound } from "./sound.js";

const COLORS = {
  buoy: "#ff8a3d",
  crate: "#b98a5a",
  float: "#ff4f9a",
  boat: "#38b6ff",
  ramp: "#19e3d6",
  coin: "#ffc83d",
};
const VIEW = 60;

export function flatSurf(slot, { seconds, onScore, onEnd }) {
  const canvas = h("canvas", { class: "surf-2d", "aria-hidden": "true" });
  slot.append(canvas);
  const pen = canvas.getContext("2d");
  const sim = createSurf({ seed: Date.now() % 1e9, seconds });
  const ride = sim.state;
  let last = performance.now();
  let frame = 0;
  let paused = false;
  let ended = false;
  let viewWidth = 0;
  let viewHeight = 0;

  const size = () => {
    const ratio = Math.min(2, devicePixelRatio || 1);
    viewWidth = slot.clientWidth;
    viewHeight = slot.clientHeight;
    canvas.width = viewWidth * ratio;
    canvas.height = viewHeight * ratio;
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
  };
  const watch = new ResizeObserver(size);
  watch.observe(slot);
  size();

  /** Position on screen for a point d metres ahead, x metres sideways and y metres up. */
  const project = (x, d, y = 0) => {
    const k = 9 / (9 + d);
    const horizon = viewHeight * 0.3;
    return {
      x: viewWidth / 2 + x * k * Math.min(viewWidth / 8.5, 95),
      y: horizon + (viewHeight * 0.8 - horizon) * k - y * k * 46,
      k,
    };
  };

  const box = (o) => {
    const K = KINDS[o.kind];
    const d = o.s - ride.s;
    const p = project(o.x, Math.max(-4, d), 0);
    const unit = Math.min(viewWidth / 8.5, 95) * p.k;
    const width = K.w * 2 * unit;
    const height = Math.max(0.5, K.h) * 46 * p.k;
    pen.globalAlpha = Math.min(1, (VIEW - d) / 12);
    pen.fillStyle = COLORS[o.kind];
    if (o.kind === "coin") {
      pen.beginPath();
      pen.arc(p.x, p.y - o.y * 46 * p.k, 13 * p.k + 2, 0, 7);
      pen.fill();
    } else if (o.kind === "ramp") {
      const far = project(o.x, Math.max(-3, d + K.len), 1.1);
      pen.beginPath();
      pen.moveTo(p.x - width / 2, p.y);
      pen.lineTo(p.x + width / 2, p.y);
      pen.lineTo(far.x + (width / 2) * (far.k / p.k), far.y);
      pen.lineTo(far.x - (width / 2) * (far.k / p.k), far.y);
      pen.fill();
    } else {
      pen.beginPath();
      pen.roundRect(p.x - width / 2, p.y - height, width, height, o.kind === "crate" ? 3 : height * 0.4);
      pen.fill();
    }
    pen.globalAlpha = 1;
  };

  const kroko = () => {
    const p = project(ride.x, 0, ride.y);
    const lean = Math.max(-0.35, Math.min(0.35, ride.vx * 0.03));
    pen.save();
    pen.translate(p.x, p.y);
    pen.rotate(lean);
    if (ride.safe > 0) pen.globalAlpha = 0.6;
    pen.fillStyle = "#ffc83d";
    pen.beginPath();
    pen.ellipse(0, 0, 34, 9, 0, 0, 7);
    pen.fill();
    pen.fillStyle = "#25a45c";
    pen.beginPath();
    pen.roundRect(-13, -56, 26, 50, 11);
    pen.fill();
    pen.beginPath();
    pen.roundRect(-15, -78, 30, 28, 10);
    pen.fill();
    pen.fillStyle = "#2b2f6b";
    pen.fillRect(-14, -44, 28, 26);
    pen.restore();
  };

  const draw = () => {
    const sky = pen.createLinearGradient(0, 0, 0, viewHeight);
    sky.addColorStop(0, "#0b1030");
    sky.addColorStop(0.3, "#4a2c7c");
    sky.addColorStop(0.301, "#0e3a5c");
    sky.addColorStop(1, "#0b1a3c");
    pen.fillStyle = sky;
    pen.fillRect(0, 0, viewWidth, viewHeight);
    pen.fillStyle = "#ff8a3d";
    pen.beginPath();
    pen.arc(viewWidth / 2, viewHeight * 0.3, Math.min(viewWidth, viewHeight) * 0.13, Math.PI, 0);
    pen.fill();
    pen.strokeStyle = "#19e3d6";
    for (let i = 0; i < 14; i++) {
      const d = i * 5 - (ride.s % 5);
      const a = project(-LANE * 1.6, d);
      const b = project(LANE * 1.6, d);
      pen.globalAlpha = 0.28 * a.k;
      pen.beginPath();
      pen.moveTo(a.x, a.y);
      pen.lineTo(b.x, b.y);
      pen.stroke();
    }
    pen.globalAlpha = 1;
    const ahead = ride.objs
      .filter((o) => !o.gone && o.s - ride.s < VIEW && o.s - ride.s > -3)
      .sort((a, b) => b.s - a.s);
    ahead.filter((o) => o.s >= ride.s).forEach(box);
    kroko();
    ahead.filter((o) => o.s < ride.s).forEach(box);
    // Lives and remaining time
    pen.fillStyle = "#19e3d6";
    pen.fillRect(16, 12, (viewWidth - 32) * Math.max(0, 1 - ride.t / ride.T), 4);
    for (let i = 0; i < 3; i++) {
      pen.globalAlpha = i < ride.lives ? 1 : 0.25;
      pen.beginPath();
      pen.arc(24 + i * 18, 32, 6, 0, 7);
      pen.fill();
    }
    pen.globalAlpha = 1;
  };

  const finish = () => {
    if (ended) return;
    ended = true;
    cancelAnimationFrame(frame);
    onEnd({ score: ride.score, coins: ride.coins, reason: ride.over || "stop" });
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
    onScore(ride.score);
    if (ride.over) return finish();
    frame = requestAnimationFrame(loop);
  };
  frame = requestAnimationFrame((now) => {
    last = now;
    loop(now);
  });

  return {
    move: (d) => sim.move(d),
    jump: () => sim.jump(),
    pause() {
      paused = true;
      cancelAnimationFrame(frame);
    },
    resume() {
      if (!paused || ended) return;
      paused = false;
      last = performance.now();
      frame = requestAnimationFrame(loop);
    },
    stop() {
      sim.stop();
      finish();
    },
    dispose() {
      ended = true;
      cancelAnimationFrame(frame);
      watch.disconnect();
      canvas.remove();
    },
  };
}
