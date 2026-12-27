// Where the islands of a bay appear on screen. Everything is measured in CSS pixels, so a name sign fits below each
// island.

export const SIGN = 64; // height kept free below every island for its sign
export const MODEL = { bar: "island.a", hotel: "island.b", pool: "island.c", lighthouse: "island.d" };

/**
 * Models of a bay from the first island to the fourth. The landmark of the world takes a prominent place, the others
 * change from bay to bay.
 */
export function islandOrder(bay, landmark = "lighthouse") {
  const main = MODEL[landmark],
    rest = Object.values(MODEL).filter((n) => n !== main),
    k = bay % 3,
    order = [0, 1, 2].map((i) => rest[(i + k) % 3]);
  order.splice([1, 2, 1][k], 0, main);
  return order;
}

/**
 * inset: space taken by the head-up display at the top and bottom.
 * spots: [centre x, front edge y, width], four islands plus the finale. Wide screens get one staggered row, tall ones
 * two columns.
 */
export function mapLayout(W, H, { top = 0, bottom = 0 } = {}, finale = false, arc = false) {
  const n = finale ? 5 : 4,
    row = W / H > 1.02 && W / n > 125,
    spots = [],
    low = H - bottom - SIGN;
  let sky;
  if (row) {
    sky = Math.max(0.27 * H, top + 0.05 * H);
    const step = Math.min(0.2 * H, 210);
    for (let i = 0; i < n; i++) {
      const up = arc ? 1 - Math.abs((i / (n - 1)) * 2 - 1) ** 2 : i % 2,
        y = low - up * step * (arc ? 1.1 : 1);
      spots.push([
        ((i + 0.5 + (up > 0.5 ? 0 : (i - (n - 1) / 2) * -0.05)) * W) / n,
        y,
        Math.min((1.02 * W) / n, (y - top) / 0.95),
      ]);
    }
    if (!finale) spots.push([W * 0.5, sky + 0.045 * H, 0.1 * W]);
  } else {
    const step = 0.055 * H,
      first = top + (finale ? (H < 640 ? 0.07 : 0.12) * H + SIGN * 0.55 : 0.012 * H),
      pitch = (low - step + SIGN - first) / 2,
      size = Math.min(0.46 * W, Math.max(0.25 * W, (pitch - SIGN) / 0.86)),
      side = finale ? 0.23 : 0.25;
    sky = top + 0.055 * H;
    for (const [x, up] of arc
      ? [
          [1 - side, 0],
          [side, step],
          [1 - side, pitch],
          [side, pitch + step],
        ]
      : [
          [side, 0],
          [1 - side, step],
          [side, pitch],
          [1 - side, pitch + step],
        ])
      spots.push([x * W, low - up, size]);
    spots.push([W * 0.5, sky + 0.045 * H, (finale ? 0.27 : 0.2) * W]);
  }
  return {
    row,
    spots,
    horizon: 1 - (2 * sky) / H,
    fov: row ? 0.68 : 0.95,
    height: row ? 10 : 11,
    sun: row ? 0.092 : 0.1,
    sunX: row ? 0.2 : 0.17,
  };
}
