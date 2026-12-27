// Surf simulation: pure logic without rendering, so it can be tested in Node.
// Fixed time step, seeded randomness. Units are metres and seconds; the ride moves towards growing s.
export const STEP = 1 / 120;
export const LANE = 2.3;                       // distance between lane centres
export const V0 = 13, V1 = 23;                 // speed at the start and at the end
const GRAV = 26, JUMP = 10.2, RAMP = 14.2;     // jump: about 0.78 s and 2.0 m high, ramp: 1.1 s and 3.9 m
const LANE_TIME = 0.17;                        // duration of a lane change
const STUN = 0.7, SAFE = 1.7;                  // dazed after a hit; SAFE is the total time without further hits
const BODY = 0.55;                             // half length of the board that counts for collisions
export const AHEAD = 95;                       // how far ahead the course is built

// len: length, h: height, w: half width (generous in favour of the player)
export const KINDS = {
  buoy: { len: 1.0, h: 1.35, w: 0.62 },
  crate: { len: 1.2, h: 0.95, w: 0.75 },
  float: { len: 1.6, h: 1.5, w: 0.8 },
  boat: { len: 5.6, h: 1.9, w: 0.85 },
  ramp: { len: 3.0, h: 0, w: 0.95 },
  coin: { len: 0, h: 0, w: 0.95 },
};

export function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clampLane = l => Math.max(-1, Math.min(1, l));

export function createSurf({ seed = 1, seconds = 60, lives = 3 } = {}) {
  const T = Math.max(5, Math.min(60, seconds));
  const rand = rng(seed);
  const S = {
    t: 0, T, s: 0, v: V0, lane: 0, x: 0, vx: 0, y: 0, vy: 0, air: false, big: false,
    lives, stun: 0, safe: 0, coins: 0, bonus: 0, score: 0, over: null,
    objs: [], events: [],
    rows: [],            // rows built so far with their free lane, for tests and the demo pilot
  };
  let id = 0, next = 34, free = 0, acc = 0, queued = 0, rowNo = 0;

  const speedAt = t => V0 + (V1 - V0) * Math.min(1, t / 60);
  const add = (kind, lane, s, y = 0) => { const o = { id: ++id, kind, lane, x: lane * LANE, s, y, hit: false, gone: false }; S.objs.push(o); return o; };

  // A row blocks at most two lanes. The free lane moves by at most one per row,
  // and the gap between two rows always leaves time to react and switch.
  function buildRow() {
    const tHere = S.t + (next - S.s) / Math.max(S.v, V0);
    const hard = Math.min(1, tHere / 55);
    const v = speedAt(tHere);
    const prev = free;
    if (rand() < 0.62) free = clampLane(free + (rand() < 0.5 ? -1 : 1));
    const blocked = [];
    let end = next;
    const others = [-1, 0, 1].filter(l => l !== free);
    const n = rowNo < 2 ? 1 : rand() < 0.35 + 0.45 * hard ? 2 : 1;
    if (n === 1) blocked.push(others[rand() < 0.5 ? 0 : 1]); else blocked.push(...others);
    // A ramp sits on the free lane: taking it launches the player over the row.
    const ramp = rowNo > 2 && rand() < 0.2;
    if (ramp) add("ramp", free, next);
    for (const l of blocked) {
      const r = rand();
      const kind = r < 0.34 ? "crate" : r < 0.6 ? "buoy" : r < 0.8 ? "float" : rowNo > 3 ? "boat" : "crate";
      const s = next + (ramp ? 5.5 : 0);
      add(kind, l, s + KINDS[kind].len / 2);
      end = Math.max(end, s + KINDS[kind].len);
    }
    S.rows.push({ s: next, end, free, prev, blocked, v });
    const row = S.rows[S.rows.length - 1];
    // Coins show the way: an arc above a ramp, otherwise a line in the free lane
    if (ramp) {
      const air = 2 * RAMP / GRAV, s0 = next + KINDS.ramp.len;
      for (let i = 1; i <= 6; i++) { const u = i / 7 * air; add("coin", free, s0 + v * u, RAMP * u - GRAV * u * u / 2 + 0.7); }
      end = Math.max(end, s0 + v * air);
    } else if (rand() < 0.75) {
      const c = 3 + Math.floor(rand() * 3);
      for (let i = 0; i < c; i++) add("coin", free, next + (i - (c - 1) / 2) * 1.9, 0.7);
      end = Math.max(end, next + (c - 1) * 0.95);
    } else if (rand() < 0.6) {
      // Dare: coins above a crate
      const low = S.objs.find(o => o.kind === "crate" && o.s > next - 1 && blocked.includes(o.lane));
      if (low) for (let i = -1; i <= 1; i++) add("coin", low.lane, low.s + i * 1.7, 2.3 - Math.abs(i) * 0.35);
    }
    row.end = end;
    rowNo++;
    next = end + v * (1.02 - 0.3 * hard) + rand() * 5;
  }

  function finish(reason) { if (!S.over) { S.over = reason; S.events.push({ type: "end", reason }); } }
  function hit(o) {
    o.hit = true; S.lives--; S.stun = STUN; S.safe = SAFE;
    S.events.push({ type: "hit", id: o.id, kind: o.kind, x: o.x, lives: S.lives });
    if (S.lives <= 0) finish("crash");
  }
  function takeOff(v, big) { S.vy = v; S.air = true; S.big = big; queued = 0; S.events.push({ type: big ? "ramp" : "jump" }); }

  function step() {
    const h = STEP;
    S.t += h;
    // Build the course; the water stays clear just before the end
    while (next < S.s + AHEAD && S.t + (next - S.s) / S.v < T - 1.2) buildRow();
    const want = speedAt(S.t) * (S.stun > 0 ? 0.5 : 1);
    S.v += (want - S.v) * Math.min(1, h * (S.stun > 0 ? 9 : 3));
    S.s += S.v * h;
    S.stun = Math.max(0, S.stun - h); S.safe = Math.max(0, S.safe - h);

    const tx = S.lane * LANE, k = LANE / LANE_TIME, dx = tx - S.x;
    const nx = Math.abs(dx) <= k * h ? tx : S.x + Math.sign(dx) * k * h;
    S.vx = (nx - S.x) / h; S.x = nx;

    if (S.air) {
      S.y += S.vy * h; S.vy -= GRAV * h;
      if (S.y <= 0) { S.y = 0; S.vy = 0; S.air = false; S.events.push({ type: "land", big: S.big }); S.big = false; }
    }
    if (queued > 0) { queued -= h; if (!S.air) takeOff(JUMP, false); }

    let onRamp = false;
    for (const o of S.objs) {
      if (o.gone || o.hit) continue;
      const K = KINDS[o.kind], d = o.s - S.s, ax = Math.abs(o.x - S.x);
      if (o.kind === "coin") {
        if (Math.abs(d) < 1 && ax < K.w && Math.abs(o.y - 0.7 - S.y) < 1.25) { o.gone = true; S.coins++; S.events.push({ type: "coin", x: o.x, y: o.y, n: S.coins }); }
      } else if (o.kind === "ramp") {
        // o.s is the start of the ramp
        if (d < 0 && d > -K.len && ax < K.w && !S.air) {
          onRamp = true; S.y = -d / K.len * 1.1;
          if (-d > K.len * 0.85) { o.hit = true; S.bonus += 15; takeOff(RAMP, true); }
        }
      } else if (Math.abs(d) < K.len / 2 + BODY && ax < K.w + 0.3 && S.y < K.h) {
        if (S.safe <= 0) hit(o);
      } else if (d < -(K.len / 2 + BODY) && !o.passed) {
        o.passed = true; if (ax < K.w + 0.3 && S.air) { S.bonus += 5; S.events.push({ type: "over", x: o.x }); }
      }
      if (S.over) break;
    }
    // Left the ramp sideways: drop back onto the water
    if (!S.air && !onRamp && S.y > 0) { S.air = true; S.vy = 0; }
    if (S.objs.length && S.objs.some(o => o.gone || o.s < S.s - 14)) S.objs = S.objs.filter(o => o.s >= S.s - 14 && !o.gone);
    while (S.rows.length && S.rows[0].end < S.s - 14) S.rows.shift();
    S.score = Math.floor(S.s / 4) + S.coins * 10 + S.bonus;
    if (!S.over && S.t >= T) finish("time");
  }

  return {
    state: S,
    move(d) { if (S.over) return; const l = clampLane(S.lane + Math.sign(d)); if (l !== S.lane) { S.lane = l; S.events.push({ type: "move", d: Math.sign(d) }); } },
    // A jump pressed just before landing is remembered and fires on touchdown.
    jump() { if (!S.over) queued = 0.16; },
    // Advances by dt seconds and returns the events since the last call.
    tick(dt) {
      acc += Math.min(dt, 0.1);
      while (acc >= STEP && !S.over) { acc -= STEP; step(); }
      const e = S.events; S.events = []; return e;
    },
    stop() { finish("stop"); },
  };
}
