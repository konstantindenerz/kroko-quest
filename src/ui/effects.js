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
    play(
      spark,
      [
        { transform: "translate(-50%,-50%) scale(1)", opacity: 1 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1)`, opacity: 1, offset: 0.6 },
        { transform: `translate(calc(-50% + ${dx * 1.15}px), calc(-50% + ${dy + 50}px)) scale(0.2)`, opacity: 0 },
      ],
      { duration: 550 + Math.random() * 350, easing: "cubic-bezier(.1,.7,.3,1)" },
    );
  }
}

/** Big italic letters jump up behind the upper edge of the board and fade in the sky. */
export function shout(board, text, color) {
  if (calm() || !board) return;
  // One frame later the board has the size it takes for the explanation.
  requestAnimationFrame(() => jump(board, text, color));
}

function jump(board, text, color) {
  const r = board.getBoundingClientRect();
  const wide = r.left > innerWidth * 0.2;
  const el = particle("shout", r.left + r.width * (wide ? 0.5 : 0.7), r.top - (wide ? 95 : 40), `--c:${color}`);
  el.textContent = text;
  const at = (y, s) => `translate(-50%, calc(-50% + ${y}px)) skewX(-6deg) scale(${s})`;
  play(
    el,
    [
      { transform: at(20, 0.3), opacity: 0 },
      { transform: at(-14, 1.18), opacity: 1, offset: 0.16 },
      { transform: at(-10, 1), opacity: 1, offset: 0.28 },
      { transform: at(-26, 1), opacity: 1, offset: 0.7 },
      { transform: at(-70, 0.9), opacity: 0 },
    ],
    { duration: 1250, easing: "ease-out" },
  );
}
