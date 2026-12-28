import { h } from "./dom.js";
import { app } from "./app.js";
import { world } from "./world.js";
import { calls, heard, placeAt } from "./rescue-words.js";

// Must stay uncovered
const TAKEN = [
  ".island.lit",
  ".hud > :first-child",
  ".hud-items",
  ".bay > *",
  ".switch",
  ".world-pick",
  ".deck-row > *",
  ".notice",
  ".bubble.on:not(.faded, .nowhere)",
  ".run-score",
  ".control",
  ".pause-card",
  ".board:not(.away)",
].join();
// Room for the sway of the camera during a call
const AIR = 10;

const hits = (a, b) =>
  a.x < b.right + AIR && a.x + a.w > b.left - AIR && a.y < b.bottom + AIR && a.y + a.tall > b.top - AIR;

let cleared = { p: null, n: 0 };
function newlyMastered() {
  const n = Object.values(app.p?.st || {}).filter((r) => r?.stars).length;
  const more = cleared.p === app.p?.name && n > cleared.n;
  cleared = { p: app.p?.name, n };
  return more;
}

/** Call stop() in the clean-up of the screen. */
export function rescueBubble(root) {
  const el = h("p", { class: "rescue-bubble", "aria-hidden": "true" });
  let spot = null,
    tail = null;
  let order = calls(),
    taken = null,
    seen = 0;
  const sizes = new Map();
  root.append(el);

  // Balanced text leaves a gap at the side, so the width is taken from the longest line
  const sizeOf = (text, max) => {
    const key = `${max} ${text}`;
    if (sizes.has(key)) return sizes.get(key);
    el.textContent = text;
    Object.assign(el.style, { width: "", maxWidth: `${max}px` });
    const range = document.createRange(),
      s = getComputedStyle(el);
    range.selectNodeContents(el);
    const edges = ["paddingLeft", "paddingRight", "borderLeftWidth", "borderRightWidth"].reduce(
      (sum, k) => sum + parseFloat(s[k]),
      0,
    );
    el.style.width = `${Math.ceil(range.getBoundingClientRect().width + edges) + 1}px`;
    const size = { w: el.offsetWidth, tall: el.offsetHeight };
    sizes.set(key, size);
    return size;
  };
  const speaker = {
    mastered: newlyMastered(),
    look() {
      if (seen !== innerWidth * 1e5 + innerHeight) sizes.clear();
      seen = innerWidth * 1e5 + innerHeight;
      taken = [...document.querySelectorAll(TAKEN)].map((x) => x.getBoundingClientRect()).filter((r) => r.width);
      if (!el.isConnected || document.querySelector("dialog[open]")) taken = null;
    },
    /** Picks a call and a side that stay free all the way, or null. */
    fits({ from, to, dir, kroko, aside }) {
      if (!taken) return null;
      const all = [...taken, kroko];
      const [ahead, behind] = dir > 0 ? ["right", "left"] : ["left", "right"];
      const beside = [
        [ahead, 1],
        [ahead, 0],
      ];
      const spots = [...(aside ? beside : []), ["top"], ...(aside ? [] : beside), [behind, 1], [behind, 0]];
      const face = (at) => ({ x: at.top.x - at.unit * 0.5, w: at.unit, y: at.top.y, tall: at.unit * 1.2 });
      if ([from, to].some((at) => all.some((r) => hits(face(at), r)))) return null;
      const way = [from, { mouth: mid(from.mouth, to.mouth), top: mid(from.top, to.top), unit: from.unit }, to];
      for (const text of order)
        for (const max of [320, 230, 170, 140]) {
          const { w, tall } = sizeOf(text, Math.min(max, innerWidth - 16));
          for (const [side, low] of spots) {
            const foot = low === 0 ? tall / 2 : undefined;
            const free = way.every((at) => {
              const p = placeAt(side, at, w, tall, innerWidth, foot);
              return p.x >= 6 && p.x + w <= innerWidth - 6 && p.y >= 6 && !all.some((r) => hits({ ...p, w, tall }, r));
            });
            if (free) return { text, side, w, tall, tail: foot };
          }
        }
      return null;
    },
    start(found) {
      spot = found;
      tail = null;
      heard(spot.text);
      order = calls();
      el.textContent = spot.text;
      el.dataset.side = spot.side;
      Object.assign(el.style, { maxWidth: "", width: `${spot.w}px` });
      el.classList.add("on");
    },
    move(at) {
      const p = placeAt(spot.side, at, spot.w, spot.tall, innerWidth, spot.tail);
      el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
      const t = Math.round(p.tail);
      if (t !== tail) el.style.setProperty("--tail", `${(tail = t)}px`);
    },
    end() {
      el.classList.remove("on");
    },
  };
  world.rescue(speaker);
  return {
    /** Surf course only: { side: 1 | -1 }. */
    pass: (options) => world.rescuePass(options),
    stop() {
      world.rescue(null);
      el.remove();
    },
  };
}

const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
