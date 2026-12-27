import test from "node:test";
import assert from "node:assert/strict";
import { createSurf, KINDS, LANE, START_SPEED, END_SPEED } from "../src/stage/surf-sim.js";

const DT = 1 / 60;
// Plays one ride; pilot(sim) may steer every frame. Returns all events and rows.
function ride(seed, pilot, opts = {}) {
  const sim = createSurf({ seed, ...opts }),
    events = [],
    rows = new Map();
  for (let i = 0; i < 60 * 70 && !sim.state.over; i++) {
    pilot && pilot(sim, i);
    events.push(...sim.tick(DT));
    for (const r of sim.state.rows) rows.set(r.s, r);
  }
  return { sim, S: sim.state, events, rows: [...rows.values()] };
}
// stays on the free lane, reacts only `react` seconds before a row, never jumps
const careful = (react) => (sim) => {
  const S = sim.state,
    r = S.rows.find((r) => r.end + 0.6 > S.s);
  if (r && r.s - S.s < S.v * react && r.free !== S.lane) sim.move(r.free - S.lane);
};

test("same seed gives the same ride, another seed a different one", () => {
  const a = ride(7, careful(0.6)),
    b = ride(7, careful(0.6)),
    c = ride(8, careful(0.6));
  assert.deepEqual(a.rows, b.rows);
  assert.equal(a.S.score, b.S.score);
  assert.notDeepEqual(a.rows, c.rows);
});

test("there is always a free path, even without jumping (400 courses)", () => {
  for (let seed = 1; seed <= 400; seed++) {
    const { S, events } = ride(seed, careful(0.6));
    assert.equal(events.filter((e) => e.type === "hit").length, 0, "hit with seed " + seed);
    assert.equal(S.over, "time");
    assert.equal(S.lives, 3);
  }
});

test("the free lane moves by at most one, is never blocked, and leaves time to react", () => {
  for (let seed = 1; seed <= 60; seed++) {
    const { rows } = ride(seed, careful(0.6));
    assert.ok(rows.length > 25, "enough rows: " + rows.length);
    rows.forEach((r, i) => {
      assert.ok(!r.blocked.includes(r.free));
      assert.ok(r.blocked.length >= 1 && r.blocked.length <= 2);
      assert.ok(Math.abs(r.free - r.prev) <= 1);
      if (i) assert.ok((r.s - rows[i - 1].end) / r.v > 0.68, "gap too short: " + (r.s - rows[i - 1].end) / r.v);
    });
  }
});

test("lasts at most 60 s, speed rises slowly", () => {
  const { S } = ride(3, careful(0.6), { seconds: 500 });
  assert.ok(Math.abs(S.t - 60) < 0.05);
  assert.ok(S.v > END_SPEED - 1 && S.v <= END_SPEED);
  const early = createSurf({ seed: 3 });
  early.tick(DT);
  assert.ok(early.state.v < START_SPEED + 0.1);
});

test("three lives: only the third hit ends the ride", () => {
  let crashed = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const { S, events } = ride(seed); // never steers
    const hits = events.filter((e) => e.type === "hit");
    assert.ok(hits.length <= 3);
    if (S.over === "crash") {
      crashed++;
      assert.equal(hits.length, 3);
      assert.equal(S.lives, 0);
      assert.ok(S.t > 6, "not over at once");
    }
  }
  assert.ok(crashed > 20, crashed + " of 30");
});

test("after a hit the player is briefly invulnerable and slower", () => {
  const sim = createSurf({ seed: 5 });
  let v = 0,
    at = 0,
    second = 0;
  for (let i = 0; i < 3600 && !sim.state.over; i++) {
    const before = sim.state.v;
    for (const e of sim.tick(DT))
      if (e.type === "hit") {
        if (!at) {
          at = sim.state.t;
          v = before;
        } else if (!second) second = sim.state.t;
      }
    if (at && !second && sim.state.t > at + 0.4 && sim.state.t < at + 0.45) assert.ok(sim.state.v < v * 0.75);
  }
  assert.ok(at > 0 && second - at > 1.6);
});

test("jumping: clears crates, no double jump, early press is buffered", () => {
  const sim = createSurf({ seed: 2 });
  sim.jump();
  let top = 0,
    ev = [];
  for (let i = 0; i < 30; i++) {
    ev.push(...sim.tick(DT));
    if (i === 10) sim.jump();
    top = Math.max(top, sim.state.y);
  }
  assert.ok(top > KINDS.crate.h + 0.6);
  assert.equal(ev.filter((e) => e.type === "jump").length, 1);
  while (sim.state.vy > -8.2) sim.tick(DT);
  sim.jump();
  ev = [];
  for (let i = 0; i < 12; i++) ev.push(...sim.tick(DT));
  assert.deepEqual(
    ev.map((e) => e.type).filter((t) => t !== "coin"),
    ["land", "jump"],
  );
});

test("ramps, coins and points; the edge of the course holds", () => {
  let ramps = 0,
    coins = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const { events, S } = ride(seed, careful(0.6));
    ramps += events.filter((e) => e.type === "ramp").length;
    coins += S.coins;
    assert.ok(S.score >= S.coins * 10);
  }
  assert.ok(ramps > 20 && coins > 20 * 40, ramps + " ramps, " + coins + " coins");
  const s = createSurf({ seed: 1 });
  for (let i = 0; i < 5; i++) s.move(1);
  for (let i = 0; i < 30; i++) s.tick(DT);
  assert.equal(s.state.lane, 1);
  assert.ok(Math.abs(s.state.x - LANE) < 1e-9);
});

test("stop ends the ride and nothing changes afterwards", () => {
  const s = createSurf({ seed: 1 });
  s.tick(DT);
  s.stop();
  const t = s.state.t;
  assert.equal(s.tick(DT).at(-1).reason, "stop");
  s.tick(1);
  assert.equal(s.state.t, t);
});
