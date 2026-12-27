/** The map without 3D: places the still image and finds the islands in it. Also lays out the island labels. */

const BASE = import.meta.env.BASE_URL;
const RATIO = 1080 / 1600;
/** The islands and the gate lie below this share of the image height; the sky above may be cut off. */
const HORIZON = 0.3;
/** Foot of the neon gate, the way to the finale. */
const GATE = { x: 0.497, y: 0.39 };

const mapName = (level) => `map-${(level.index % 3) + 1}`;
export const stillOf = (level) => `${BASE}img/${mapName(level)}.webp`;

let file = null;
/** Island positions per image, front to back, as shares of width and height. */
const loadPlaces = () => (file ??= fetch(`${BASE}img/map-anchors.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null));

/** Fits the image to the scene and returns the island positions in pixels, or null without an image. */
export async function islandPlaces(scene, level, stations) {
  const img = scene.querySelector(".scene-still.sharp");
  const spots = (await loadPlaces())?.[mapName(level)];
  const w = scene.clientWidth;
  const h = scene.clientHeight;
  if (!img?.isConnected || !spots || !w || !h) return null;
  // As wide as the scene, but never so tall that an island would be cut off. The lower edge stays visible.
  const height = Math.min(Math.max(w / RATIO, h), h / (1 - HORIZON));
  const width = height * RATIO;
  const x0 = (w - width) / 2;
  const y0 = h - height;
  Object.assign(img.style, { width: `${width}px`, height: `${height}px`, left: `${x0}px`, top: `${y0}px` });
  img.classList.toggle("narrow", width < w - 1);
  return stations.map((st, i) => {
    const spot = st.finale ? GATE : spots[i % spots.length];
    return { id: st.id, x: x0 + spot.x * width, y: y0 + spot.y * height };
  });
}

const GAP = 6;

/**
 * Puts each label in front of its island. Labels stay inside the scene, left and right islands keep to their half,
 * and a label that would cover another one moves up.
 */
export function placeLabels(scene, labels, anchors) {
  scene.classList.add("anchored");
  const w = scene.clientWidth;
  const h = scene.clientHeight;
  const placed = [];
  const items = anchors
    .map((a) => ({ a, el: labels.find((b) => b.dataset.id === a.id) }))
    .filter((x) => x.el)
    .sort((p, q) => q.a.y - p.a.y);
  for (const { a, el } of items) {
    const half = el.offsetWidth / 2;
    const tall = el.offsetHeight;
    let { x } = a;
    if (!el.classList.contains("finale")) x = x < w / 2 ? Math.min(x, w / 2 - half - GAP / 2) : Math.max(x, w / 2 + half + GAP / 2);
    x = Math.max(half + 4, Math.min(w - half - 4, x));
    let y = Math.min(h - tall - 4, a.y);
    for (const box of placed) {
      const beside = Math.abs(box.x - x) >= box.half + half;
      if (!beside && y + tall + GAP > box.y && y < box.y + box.tall + GAP) y = box.y - tall - GAP;
    }
    y = Math.max(4, y);
    placed.push({ x, y, half, tall });
    el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translateX(-50%)`;
  }
}
