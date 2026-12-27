/** The map without 3D: places the still image and finds the islands in it. Also lays out the island signs. */

const BASE = import.meta.env.BASE_URL;
const RATIO = 1080 / 1600;
/** The islands and the gate lie below this share of the image height; the sky above may be cut off. */
const HORIZON = 0.3;
/** Foot of the neon gate, the way to the finale. */
const GATE = { x: 0.497, y: 0.39 };

const mapName = (bay) => `map-${(bay % 3) + 1}`;
export const stillOf = (bay) => `${BASE}img/${mapName(bay)}.webp`;

let file = null;
/** Island positions per image, front to back, as shares of width and height. */
const loadPlaces = () =>
  (file ??= fetch(`${BASE}img/map-anchors.json`)
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null));

/** Fits the image to the window and returns the island positions in pixels, or null without an image. */
export async function islandPlaces(box, { bay = 0, islands, finale, inset = {} }) {
  const img = box.querySelector(".still.sharp");
  const spots = (await loadPlaces())?.[mapName(bay)];
  const w = box.clientWidth;
  const h = box.clientHeight;
  if (!img?.isConnected || !spots || !w || !h) return null;
  // As wide as the window, but never so tall that an island would hide behind the controls.
  const free = h - (inset.top || 0) * 0.5;
  const height = Math.min(Math.max(w / RATIO, h), free / (1 - HORIZON));
  const width = height * RATIO;
  const x0 = (w - width) / 2;
  const y0 = h - height - (inset.bottom || 0) * 0.45;
  Object.assign(img.style, { width: `${width}px`, height: `${height}px`, left: `${x0}px`, top: `${y0}px` });
  img.classList.toggle("narrow", width < w - 1);
  return [...islands, ...(finale ? [finale] : [])].map((st, i) => {
    const spot = st === finale ? GATE : spots[i % spots.length];
    return { id: st.id, x: x0 + spot.x * width, y: y0 + spot.y * height, width: width * 0.4, visible: true };
  });
}

const GAP = 6;

/**
 * Puts each sign in the water in front of its island. Signs stay between the head-up display and the controls,
 * and a sign that would cover another one moves out of its way.
 */
export function placeLabels(labels, anchors, { top = 0, bottom = 0 } = {}) {
  const w = innerWidth;
  const h = innerHeight;
  const placed = [];
  const items = anchors
    .map((a) => ({ a, el: labels.find((b) => b.dataset.id === a.id) }))
    .filter((x) => x.el)
    .sort((p, q) => q.a.y - p.a.y);
  for (const { a, el } of items) {
    el.classList.toggle("lit", a.visible !== false);
    el.style.maxWidth = `${Math.round(Math.max(112, Math.min(230, a.width || 160)))}px`;
    const half = el.offsetWidth / 2;
    const tall = el.offsetHeight;
    const x = Math.max(half + 4, Math.min(w - half - 4, a.x));
    let y = Math.min(h - bottom - tall - 4, a.y);
    for (const box of placed) {
      const beside = Math.abs(box.x - x) >= box.half + half;
      if (!beside && y + tall + GAP > box.y && y < box.y + box.tall + GAP) y = box.y - tall - GAP;
    }
    placed.push({ el, x, y, half, tall });
  }
  // On small screens the pile may reach the head-up display: push it down again, from top to bottom.
  placed
    .sort((p, q) => p.y - q.y)
    .forEach((p, i) => {
      p.y = Math.max(top, p.y);
      for (const box of placed.slice(0, i))
        if (Math.abs(box.x - p.x) < box.half + p.half && p.y < box.y + box.tall) p.y = box.y + box.tall;
      p.el.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px) translateX(-50%)`;
    });
}
