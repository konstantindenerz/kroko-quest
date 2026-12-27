/** Short light effects. They only move and fade, never cover the task and are skipped for reduced motion. */
import { calm, h } from "./dom.js";

const NEON = ["var(--act)", "var(--info)", "var(--gold)", "var(--heat)"];
const centre = (el) => {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};

function particle(cls, x, y, style = "") {
  const el = h("i", { class: `fx ${cls}`, style: `left:${x}px;top:${y}px;${style}`, "aria-hidden": "true" });
  document.body.append(el);
  return el;
}

const play = (el, frames, options) => {
  const done = el.animate(frames, { fill: "both", ...options });
  done.onfinish = () => el.remove();
  done.oncancel = () => el.remove();
};

/** Sparks from the middle of an element. */
export function sparks(el, count = 14, colors = NEON) {
  if (calm() || !el) return;
  const { x, y } = centre(el);
  for (let i = 0; i < Math.min(count, 60); i++) {
    const angle = Math.random() * Math.PI * 2;
    const reach = 60 + Math.random() * 150;
    const dx = Math.cos(angle) * reach;
    const dy = Math.sin(angle) * reach * 0.8;
    const spark = particle("spark", x, y, `--c:${colors[i % colors.length]}`);
    play(spark, [
      { transform: "translate(-50%,-50%) scale(1)", opacity: 1 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1)`, opacity: 1, offset: 0.6 },
      { transform: `translate(calc(-50% + ${dx * 1.15}px), calc(-50% + ${dy + 50}px)) scale(0.2)`, opacity: 0 },
    ], { duration: 550 + Math.random() * 350, easing: "cubic-bezier(.1,.7,.3,1)" });
  }
}

/** A star or a label such as "+1" flies from one element to another. */
export function fly(from, to, content = "★", { delay = 0, onland } = {}) {
  if (calm() || !from || !to) return void onland?.();
  const a = centre(from);
  const b = centre(to);
  const el = particle("flyer", a.x, a.y);
  el.textContent = content;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  play(el, [
    { transform: "translate(-50%,-50%) scale(.4)", opacity: 0 },
    { transform: `translate(calc(-50% + ${dx * 0.15}px), calc(-50% + ${dy * 0.15 - 46}px)) scale(1.5)`, opacity: 1, offset: 0.35 },
    { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.7)`, opacity: 0.9 },
  ], { duration: 480, delay, easing: "ease-in-out" });
  if (onland) setTimeout(onland, delay + 460);
}
