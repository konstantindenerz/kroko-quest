/** Which gesture Kroko shows, and when. Time is handed in, so hours pass in a moment. */
import test from "node:test";
import assert from "node:assert/strict";
import { createGestures, GESTURES, SETS, TIMES } from "../src/stage/gestures.js";

const seeded = (s) => () => {
  s = (s * 1664525 + 1013904223) >>> 0;
  return s / 2 ** 32;
};
/** Runs the clock and returns [time, name] of every gesture. fps may change without changing anything else. */
function player(options = {}) {
  const g = createGestures({ random: seeded(options.seed ?? 1), ...options });
  let t = 0;
  const shown = [];
  return {
    g,
    shown,
    get t() {
      return t;
    },
    run(seconds, { fps = 30, free = () => true, each } = {}) {
      const end = t + seconds;
      while (t < end - 1e-9) {
        t = Math.min(end, t + 1 / fps);
        each?.(t);
        const n = g.tick(t, free(t));
        if (n) {
          shown.push([t, n]);
          g.busy(2.5);
        }
      }
      return shown;
    },
  };
}

test("a round begins with a gesture, soon and only once", () => {
  const p = player();
  p.g.enter("play", { fresh: true });
  p.run(15);
  assert.equal(p.shown.length, 1);
  assert.ok(p.shown[0][0] < 1);
  assert.ok(SETS.start.includes(p.shown[0][1]));
});

test("right answers take turns between stunt and gesture", () => {
  const p = player(),
    stunts = [];
  p.g.enter("play");
  p.run(1);
  for (let i = 0; i < 8; i++) {
    stunts.push(p.g.right());
    p.run(12);
  }
  assert.deepEqual(stunts, [true, false, true, false, true, false, true, false]);
  assert.equal(p.shown.length, 4);
  assert.ok(p.shown.every(([, n]) => SETS.right.includes(n)));
});

test("quick answers get stunts, there is always a pause between two gestures", () => {
  for (let seed = 1; seed <= 40; seed++) {
    const p = player({ seed }),
      r = seeded(seed + 99);
    p.g.enter("play", { fresh: true });
    for (let i = 0; i < 60; i++) {
      p.run(1 + r() * 6);
      r() < 0.75 ? p.g.right({ raised: r() < 0.15 }) : p.g.wrong();
    }
    p.shown.forEach(([t], i) => {
      if (i) assert.ok(t - p.shown[i - 1][0] >= TIMES.gap, `${t - p.shown[i - 1][0]} s with seed ${seed}`);
    });
  }
});

test("a higher streak brings the stunt first and the gesture after the landing", () => {
  const p = player();
  p.g.enter("play");
  p.run(20 - 1);
  assert.equal(p.g.right({ raised: true }), true);
  const from = p.t;
  p.run(5, { free: (t) => t > from + 1.4 }); // the stunt keeps him busy
  assert.equal(p.shown.length, 1);
  assert.ok(p.shown[0][0] > from + 1.4 && p.shown[0][0] < from + 1.6);
  assert.ok(SETS.streak.includes(p.shown[0][1]));
});

test("after a mistake he cheers the player up, but not after every one", () => {
  const p = player();
  p.g.enter("play");
  p.run(5);
  p.g.wrong();
  p.run(5);
  p.g.wrong();
  p.run(5);
  p.g.wrong();
  p.run(5);
  assert.deepEqual(
    p.shown.map(([, n]) => n),
    ["cheerup"],
  );
  assert.ok(p.shown[0][0] >= 5 + TIMES.wrong - 0.05);
});

test("never the same one twice in a row, and every one has its turn", () => {
  const all = new Set();
  for (let seed = 1; seed <= 20; seed++) {
    const p = player({ seed });
    p.g.enter("play", { fresh: true });
    for (let i = 0; i < 50; i++) {
      p.run(11);
      i % 7 === 6 ? p.g.wrong() : p.g.right({ raised: i % 9 === 3 });
    }
    p.g.enter("map");
    p.run(200);
    p.g.enter("play");
    p.run(200);
    p.shown.forEach(([, n], i) => {
      all.add(n);
      if (i) assert.notEqual(n, p.shown[i - 1][1]);
    });
  }
  assert.deepEqual([...all].sort(), [...GESTURES].sort());
});

test("quiet time: the first gesture comes 20 to 30 s after the last touch", () => {
  for (let seed = 1; seed <= 30; seed++) {
    const p = player({ seed });
    p.g.enter("play");
    p.run(18);
    p.g.touch();
    const from = p.t;
    p.run(31);
    assert.ok(p.shown[0][0] - from >= 20 && p.shown[0][0] - from <= 30.1);
    assert.ok(SETS.quiet.includes(p.shown[0][1]));
  }
});

test("on the map he waits a moment and stays sparing", () => {
  const p = player();
  p.g.enter("map");
  p.run(120);
  assert.ok(p.shown[0][0] >= TIMES.map[0] && p.shown[0][0] <= TIMES.map[1] + 0.1);
  assert.ok(p.shown.length >= 5 && p.shown.length <= 8, String(p.shown.length));
});

test("never while the player types", () => {
  const p = player();
  p.g.enter("play", { fresh: true });
  p.g.input();
  p.g.tick(0, true);
  let next = 0;
  p.run(180, {
    each: (t) => {
      if (t > next) {
        p.g.input();
        next = t + 1.8;
      }
    },
  });
  assert.equal(p.shown.length, 0);
  p.g.wrong();
  p.run(1);
  p.g.input();
  p.run(10);
  assert.equal(p.shown.length, 0, "typing drops what was planned");
});

test("going on, leaving and being busy: nothing is caught up on later", () => {
  const p = player();
  p.g.enter("play");
  p.run(10);
  p.g.wrong();
  p.g.cancel();
  p.run(9);
  assert.equal(p.shown.length, 0);
  p.g.wrong();
  p.run(8, { free: () => false });
  p.run(1);
  assert.equal(p.shown.length, 0, "too late");
  p.g.enter("");
  p.run(300);
  assert.equal(p.shown.length, 0);
});

test("reduced motion: only the calm look, never instead of the usual answer", () => {
  const p = player({ calm: true });
  p.g.enter("play", { fresh: true });
  p.run(4);
  for (let i = 0; i < 4; i++) {
    assert.equal(p.g.right({ raised: i === 2 }), true);
    p.g.wrong();
    p.run(3);
  }
  p.run(120);
  assert.ok(p.shown.length > 2);
  assert.ok(p.shown.every(([, n]) => n === "look"));
});

test("seconds count, not frames", () => {
  const at = [5, 24, 60, 144].map((fps) => {
    const p = player({ seed: 3 });
    p.g.enter("map");
    p.run(60, { fps });
    return p.shown;
  });
  for (const s of at) {
    assert.deepEqual(
      s.map((x) => x[1]),
      at[2].map((x) => x[1]),
    );
    s.forEach(([t], i) => assert.ok(Math.abs(t - at[2][i][0]) < 0.9));
  }
});
