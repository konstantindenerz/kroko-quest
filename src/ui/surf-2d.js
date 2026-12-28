/**
 * Kroko-Surf without WebGL: draws the course of the shared simulation on a 2D canvas. Same controls object as
 * stage.surf().
 */
import { h } from "./dom.js";
import { createSurf, KINDS, LANE } from "../stage/surf-sim.js";

const COLORS = { buoy: "#ff8a3d", crate: "#b98a5a", ramp: "#19e3d6", coin: "#ffc83d" };
/** Sky from top to horizon, water from horizon to front, sun: one mood per stage. */
const MOODS = [
  ["#0b1030", "#4a2c7c", "#0e3a5c", "#0b1a3c", "#ff8a3d"],
  ["#0a1233", "#9a5a72", "#12606c", "#06183a", "#ffc447"],
  ["#040616", "#2a357f", "#123f78", "#040a24", "#a9b4ff"],
];
const VIEW = 60;
/** Seconds of confetti behind the finish line, and how early a ring announces a shark. */
const PARTY = 1.8;
const SOON = 2.7;

export function flatSurf(slot, { seconds, stage = 1, onScore, onEnd, onEvent, onTime }) {
  const canvas = h("canvas", { class: "surf-2d", "aria-hidden": "true" });
  slot.append(canvas);
  const pen = canvas.getContext("2d");
  const sim = createSurf({ seed: Date.now() % 1e9, seconds, stage });
  const ride = sim.state;
  let last = performance.now();
  let frame = 0;
  let paused = false;
  let ended = false;
  let party = 0;
  let rim = 0;
  const mood = MOODS[stage - 1] || MOODS[0];
  let left = -1;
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

  const ring = (o) => {
    const p = project(o.x, Math.max(-4, o.s - ride.s), o.y + 1);
    const r = 2 * Math.min(viewWidth / 8.5, 95) * p.k;
    pen.save();
    pen.translate(p.x, p.y);
    pen.rotate(ride.t * 1.7);
    pen.fillStyle = "#ff8a3d";
    for (let i = 0; i < 18; i++) {
      pen.rotate(Math.PI / 9);
      pen.beginPath();
      pen.moveTo(-r * 0.17, -r);
      pen.lineTo(r * 0.17, -r);
      pen.lineTo(r * 0.3, -r * (i % 2 ? 1.4 : 1.25));
      pen.fill();
    }
    pen.strokeStyle = "#ffc83d";
    pen.lineWidth = 2 + 5 * p.k;
    pen.beginPath();
    pen.arc(0, 0, r, 0, 7);
    pen.stroke();
    pen.restore();
  };

  const box = (o) => {
    if (o.act) return shark(o);
    if (o.kind === "ring") return ring(o);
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

  /** Ring on the water in the lane of a shark: turquoise with an arrow can be jumped, orange cannot. */
  const mark = (o) => {
    const d = o.at - ride.s;
    if (!o.act || o.hit || d > Math.min(VIEW, o.v * SOON) || d < -1) return;
    const unit = Math.min(viewWidth / 8.5, 95);
    pen.strokeStyle = o.hop ? "#19e3d6" : "#ff8a3d";
    for (const lane of o.act === "sweep" ? [o.from, o.lane] : [o.lane]) {
      const p = project(lane * LANE, d);
      pen.lineWidth = 1 + 3 * p.k;
      pen.beginPath();
      pen.ellipse(p.x, p.y, unit * p.k, unit * p.k * 0.42, 0, 0, 7);
      if (o.hop) {
        pen.moveTo(p.x - unit * p.k * 0.4, p.y + unit * p.k * 0.14);
        pen.lineTo(p.x, p.y - unit * p.k * 0.14);
        pen.lineTo(p.x + unit * p.k * 0.4, p.y + unit * p.k * 0.14);
      }
      pen.stroke();
    }
    pen.lineWidth = 1;
  };

  /** Only the fin shows until the shark is in its lane; then it looks out, with shades and a grin. */
  const shark = (o) => {
    const d = o.s - ride.s;
    const p = project(o.x, Math.max(-4, d), Math.max(0, o.y));
    const u = Math.min(viewWidth / 8.5, 95) * p.k;
    const seen = o.hit
      ? 0
      : o.act === "along"
        ? 0.15
        : Math.max(0, Math.min(1, 1 - (o.at - ride.s - o.v * 0.5) / (o.v * 0.4)));
    const up = o.air ? 1 : seen * 0.85;
    pen.save();
    pen.globalAlpha = Math.min(1, (VIEW - d) / 12);
    pen.translate(p.x, p.y);
    if (o.air && o.u < 1) pen.rotate(Math.sign(o.lane - o.from) * -(o.rise || 0) * 0.5);
    // Whatever is under water is cut off
    pen.beginPath();
    pen.rect(-u * 2, -u * 3, u * 4, u * (o.air ? 5 : 3.05));
    pen.clip();
    pen.translate(0, u * 0.75 * (1 - up));
    pen.fillStyle = "#4656c8";
    pen.strokeStyle = "#ff4f9a";
    pen.lineWidth = 1 + 3 * p.k;
    pen.beginPath();
    pen.moveTo(-u * 0.34, -u * 0.95);
    pen.quadraticCurveTo(-u * 0.05, -u * 1.3, u * 0.2, -u * 1.85);
    pen.quadraticCurveTo(u * 0.16, -u * 1.3, u * 0.32, -u * 0.95);
    pen.fill();
    pen.beginPath();
    pen.moveTo(-u * 0.34, -u * 0.95);
    pen.quadraticCurveTo(-u * 0.05, -u * 1.3, u * 0.2, -u * 1.85);
    pen.stroke();
    if (up > 0.2) {
      pen.fillStyle = "#5a6be0";
      pen.beginPath();
      pen.ellipse(0, -u * 0.5, u * 0.62, u * 0.56, 0, 0, 7);
      pen.fill();
      pen.fillStyle = "#efe9ff";
      pen.beginPath();
      pen.ellipse(0, -u * 0.3, u * 0.46, u * 0.33, 0, 0, 7);
      pen.fill();
      pen.fillStyle = "#140c33";
      pen.beginPath();
      pen.roundRect(-u * 0.52, -u * 0.82, u * 1.04, u * 0.27, u * 0.1);
      pen.fill();
      pen.stroke();
      pen.strokeStyle = "#2a1f5c";
      pen.beginPath();
      pen.arc(u * 0.03, -u * 0.42, u * 0.27, 0.35, 2.7);
      pen.stroke();
    }
    pen.restore();
    pen.lineWidth = 1;
  };

  const goal = () => {
    if (!ride.goal || ride.goal - ride.s > VIEW || ride.goal - ride.s < -6) return;
    const a = project(-LANE * 1.9, ride.goal - ride.s),
      b = project(LANE * 1.9, ride.goal - ride.s),
      high = 250 * a.k,
      cell = (b.x - a.x) / 12;
    pen.strokeStyle = "#ffc83d";
    pen.lineWidth = 2 + 6 * a.k;
    pen.strokeRect(a.x, a.y - high, b.x - a.x, high);
    for (let i = 0; i < 12; i++)
      for (let j = 0; j < 2; j++) {
        pen.fillStyle = (i + j) % 2 ? "#f6f1ff" : "#1b1446";
        pen.fillRect(a.x + i * cell, a.y - high + j * cell, cell + 0.5, cell + 0.5);
      }
    pen.lineWidth = 1;
  };

  const confetti = () => {
    const colors = ["#ffc83d", "#ff4f9a", "#19e3d6", "#ff8a3d"];
    for (let i = 0; i < 70; i++) {
      const side = i % 2 ? 1 : -1,
        r = (i * 0.618) % 1,
        t = party - (i % 7) * 0.12;
      if (t < 0) continue;
      pen.fillStyle = colors[i % 4];
      pen.fillRect(
        viewWidth / 2 + side * viewWidth * (0.42 - t * 0.3 * r),
        viewHeight * (0.8 - t * (0.7 + r * 0.6) + t * t * 0.42),
        7,
        10 * Math.abs(Math.cos(t * 6 + i)) + 2,
      );
    }
  };

  const kroko = () => {
    const p = project(ride.x, 0, ride.y);
    const lean =
      Math.max(-0.35, Math.min(0.35, ride.vx * 0.03)) +
      (ride.stun > 0 ? Math.sin(ride.stun * 24) * 0.4 * ride.stun : 0) +
      Math.sin(rim * 20) * 0.4 * rim;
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
    sky.addColorStop(0, mood[0]);
    sky.addColorStop(0.3, mood[1]);
    sky.addColorStop(0.301, mood[2]);
    sky.addColorStop(1, mood[3]);
    pen.fillStyle = sky;
    pen.fillRect(0, 0, viewWidth, viewHeight);
    pen.fillStyle = mood[4];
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
    ride.objs.forEach(mark);
    ahead.filter((o) => o.s >= ride.s).forEach(box);
    goal();
    kroko();
    ahead.filter((o) => o.s < ride.s && o.kind !== "ring").forEach(box);
    if (party) confetti();
  };

  const finish = () => {
    if (ended) return;
    ended = true;
    cancelAnimationFrame(frame);
    onEnd({ score: ride.score, coins: ride.coins, reason: ride.over || "stop" });
  };

  const loop = (now) => {
    if (paused || ended) return;
    const dt = (now - last) / 1000;
    rim = Math.max(0, rim - dt);
    if (!ride.over)
      for (const e of sim.tick(dt)) {
        if (e.type === "rim") rim = 0.7;
        onEvent?.({ ...e, lives: ride.lives, score: ride.score });
      }
    last = now;
    // Behind the finish line he glides on for a moment
    if (ride.over) {
      party += Math.min(dt, 0.1);
      ride.s += ride.v * Math.min(dt, 0.1) * Math.max(0.2, 1 - party * 0.6);
      ride.stun = Math.max(0, ride.stun - dt);
    }
    draw();
    onScore(ride.score);
    const seconds = Math.max(0, Math.ceil(ride.T - ride.t));
    if (seconds !== left) onTime?.((left = seconds));
    if (ride.over && party > (ride.over === "goal" ? PARTY : 0.9)) return finish();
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
