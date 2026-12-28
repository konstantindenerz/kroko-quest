import test from "node:test";
import assert from "node:assert/strict";
import { ACTS, createSurf, KINDS, LANE, SECONDS, STAGES } from "../src/stage/surf-sim.js";

const DT = 1 / 60,
  LEVELS = STAGES.map((_, i) => i + 1);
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

for (const stage of LEVELS)
  test(`stage ${stage}: there is always a free path, even without jumping (500 courses)`, () => {
    for (let seed = 1; seed <= 500; seed++) {
      const { S, events } = ride(seed, careful(0.6), { stage });
      assert.equal(events.filter((e) => e.type === "hit").length, 0, "hit with seed " + seed);
      assert.equal(S.over, "goal");
      assert.equal(S.lives, 3);
    }
  });

test("the free lane moves by at most one, is never blocked, and leaves time to react", () => {
  for (const stage of LEVELS)
    for (let seed = 1; seed <= 60; seed++) {
      const { rows } = ride(seed, careful(0.6), { stage });
      assert.ok(rows.length > 14, "enough rows: " + rows.length);
      rows.forEach((r, i) => {
        assert.ok(!r.blocked.includes(r.free));
        assert.ok(r.blocked.length >= 1 && r.blocked.length <= 2);
        assert.ok(Math.abs(r.free - r.prev) <= 1);
        if (i)
          assert.ok(
            (r.s - rows[i - 1].end) / r.v > STAGES[stage - 1].gap[1] - 0.05,
            "gap too short: " + (r.s - rows[i - 1].end) / r.v,
          );
      });
    }
});

test("lasts at most 40 s and ends at a finish line, speed rises slowly", () => {
  for (const stage of LEVELS)
    for (let seed = 1; seed <= 100; seed++) {
      const { S, rows } = ride(seed, careful(0.6), { seconds: 500, stage }),
        V1 = STAGES[stage - 1].v[1];
      assert.ok(S.t <= SECONDS + 0.01 && S.t > SECONDS - 1.5, "length " + S.t);
      assert.equal(SECONDS, 40);
      assert.ok(S.goal > rows.at(-1).end, "nothing stands behind the finish line");
      assert.ok(S.s >= S.goal, "he crosses it");
      assert.ok(S.v > V1 - 1 && S.v <= V1);
    }
  const early = createSurf({ seed: 3 });
  early.tick(DT);
  assert.ok(early.state.v < STAGES[0].v[0] + 0.1);
});

test("the pace does not depend on the frame rate", () => {
  const run = (fps) => {
    const sim = createSurf({ seed: 9 });
    sim.move(1);
    let time = 0;
    for (; time < 12 - 1e-9; time += 1 / fps) sim.tick(1 / fps);
    return sim.state;
  };
  const a = run(60);
  for (const fps of [5, 12, 30, 144]) {
    const b = run(fps);
    assert.ok(
      Math.abs(a.t - b.t) < 0.02 && Math.abs(a.s - b.s) < 0.5 && a.lives === b.lives,
      fps + " fps: " + b.s + " instead of " + a.s,
    );
  }
});

test("sharks are the main obstacle and use all their tricks", () => {
  const count = {};
  for (let seed = 1; seed <= 60; seed++) {
    const sim = createSurf({ seed }),
      seen = new Set();
    while (!sim.state.over) {
      careful(0.6)(sim);
      sim.tick(DT);
      for (const o of sim.state.objs)
        if (!seen.has(o.id)) {
          seen.add(o.id);
          count[o.act || o.kind] = (count[o.act || o.kind] || 0) + 1;
        }
    }
  }
  const sharks = Object.keys(ACTS).reduce((n, k) => n + count[k], 0);
  for (const k in ACTS) assert.ok(count[k] > 60, k + ": " + count[k]);
  assert.ok(sharks > 4 * (count.crate + count.buoy), JSON.stringify(count));
});

test("a shark is in its lane at least 0.7 s before it can be met and never enters the free lane", () => {
  for (const stage of LEVELS)
    for (let seed = 1; seed <= 150; seed++) {
      const sim = createSurf({ seed, stage }),
        S = sim.state;
      while (!S.over) {
        careful(0.6)(sim);
        sim.tick(DT);
        for (const o of S.objs) {
          if (!o.act || o.at - S.s > o.v * 0.7 || o.s < S.s - 4) continue;
          const row = S.rows.find((r) => r.s <= o.at && r.end >= o.at - 0.1);
          if (!row) continue;
          assert.ok(
            row.blocked.some((l) => Math.abs(o.x - l * LANE) < 0.2) ||
              (o.act === "sweep" && Math.abs(o.x - ((o.from + o.lane) / 2) * LANE) <= LANE / 2 + 1e-6),
            `${o.act} off its lane, seed ${seed}`,
          );
          assert.ok(Math.abs(o.x - row.free * LANE) > LANE - 0.2, `${o.act} in the free lane, seed ${seed}`);
        }
      }
    }
});

test("a jump clears sharks that swim, not those that leap", () => {
  const over = {},
    hits = {};
  for (let seed = 1; seed <= 200; seed++) {
    const sim = createSurf({ seed }),
      S = sim.state;
    let jumped = 0;
    while (!S.over) {
      // Goes for the lane of a shark and jumps over it
      const o = S.objs
        .filter((o) => o.act && !o.hit && o.s > S.s && o.at - S.s < S.v * 0.7)
        .sort((a, b) => a.s - b.s)[0];
      if (o) {
        const l = o.lane;
        if (l !== S.lane) sim.move(l - S.lane);
        if (o.id !== jumped && (o.s - S.s) / (S.v * (o.act === "along" ? 0.65 : 1)) < 0.36) {
          sim.jump();
          jumped = o.id;
        }
      }
      for (const e of sim.tick(DT)) {
        if (e.type === "hit") {
          const act = S.objs.find((o) => o.id === e.id)?.act;
          hits[act] = (hits[act] || 0) + 1;
        }
        if (e.type === "over" && e.kind === "shark") over.n = (over.n || 0) + 1;
      }
    }
  }
  assert.ok(over.n > 300, "sharks jumped: " + over.n);
  assert.ok(hits.leap > 40, JSON.stringify(hits));
  assert.ok((hits.cross || 0) + (hits.along || 0) + (hits.sweep || 0) < over.n * 0.1, JSON.stringify([hits, over]));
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
  assert.ok(ramps > 15 && coins > 20 * 30, ramps + " ramps, " + coins + " coins");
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

// Takes every ramp of a dare and flies straight on
const daring = (sim) => {
  const S = sim.state,
    r = S.rows.find((r) => r.end > S.s);
  if (!r) return;
  const lane = r.dare ? r.blocked[0] : r.free;
  if (!S.air && r.s - S.s < S.v * 0.7 && r.s > S.s - 1 && lane !== S.lane) sim.move(lane - S.lane);
};

for (const stage of LEVELS)
  test(`stage ${stage}: a ramp carries him through the ring and over two sharks`, () => {
    const count = { rides: 100, rings: 0, passed: 0, tandem: 0, leapt: 0, hits: 0 };
    for (let seed = 1; seed <= count.rides; seed++) {
      const { S, events, rows } = ride(seed, daring, { stage }),
        done = rows.filter((r) => r.end < S.s);
      count.rings += done.reduce((n, r) => n + ({ ring: 1, over: 1, rings: 2 }[r.dare] || 0), 0);
      count.passed += S.rings;
      count.tandem += done.filter((r) => r.dare === "tandem").length;
      count.leapt += events.filter((e) => e.type === "over" && e.n === 2).length;
      count.hits += events.filter((e) => e.type === "hit").length;
    }
    assert.ok(count.rings >= count.rides, "every ride has a ring: " + JSON.stringify(count));
    assert.equal(count.passed, count.rings);
    assert.equal(count.hits, 0, JSON.stringify(count));
    assert.ok(count.tandem > 30 && count.leapt >= count.tandem, JSON.stringify(count));
  });

test("a ring costs nothing: missed, passed below or touched", () => {
  let rims = 0;
  for (let seed = 1; seed <= 60; seed++) {
    let left = 0;
    const { events } = ride(
      seed,
      (sim) => {
        daring(sim);
        const S = sim.state,
          o = S.objs.find((o) => o.kind === "ring" && !o.passed && o.s > S.s);
        if (o && S.air && S.big && o.id !== left && o.s - S.s < S.v * 0.12) {
          left = o.id;
          sim.move(S.lane ? -S.lane : 1);
        }
      },
      { stage: 2 },
    );
    rims += events.filter((e) => e.type === "rim").length;
  }
  assert.ok(rims > 30, rims + " touched");
  const { S, events } = ride(4, careful(0.6), { stage: 3 });
  assert.equal(S.lives, 3);
  assert.equal(events.filter((e) => e.type === "ring" || e.type === "rim").length, 0);
});

test("higher stages are faster, have more sharks and bring more points", () => {
  const mean = LEVELS.map((stage) => {
    let sharks = 0,
      score = 0,
      way = 0,
      rings = 0;
    for (let seed = 1; seed <= 80; seed++) {
      const { S, rows } = ride(seed, careful(0.6), { stage });
      score += S.score;
      way += S.s;
      sharks += rows.reduce((n, r) => n + r.blocked.length, 0);
      rings += rows.filter((r) => /ring|over/.test(r.dare)).length;
    }
    return { sharks, score, way, rings };
  });
  for (const k of ["sharks", "score", "way", "rings"])
    assert.ok(mean[0][k] < mean[1][k] && mean[1][k] < mean[2][k], k + ": " + mean.map((m) => m[k]));
});
