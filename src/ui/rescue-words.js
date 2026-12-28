import { T } from "./text.de.js";

let last = "";
/** Shuffled calls without the last one heard. */
export function calls(list = T.rescue, random = Math.random) {
  return list
    .filter((text) => text !== last)
    .map((text) => [random(), text])
    .sort((a, b) => a[0] - b[0])
    .map((x) => x[1]);
}
export const heard = (text) => {
  last = text;
};

/** Corner of a bubble of w x tall px and the offset of its tail along the edge. */
export function placeAt(side, at, w, tall, width, tail = Math.max(18, tall - 20)) {
  const reach = 0.42 * at.unit + 14;
  if (side === "top") {
    const x = Math.max(8, Math.min(width - 8 - w, at.top.x - w / 2));
    return { x, y: at.top.y - tall - 15, tail: Math.max(24, Math.min(w - 24, at.top.x - x)) };
  }
  return { x: side === "right" ? at.mouth.x + reach : at.mouth.x - reach - w, y: at.mouth.y - tail, tail };
}
