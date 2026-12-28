import test from "node:test";
import assert from "node:assert/strict";
import { bufferSize, createGovernor, firstLevel, isSmallChip, LAST, LEVELS, LOW } from "../src/stage/quality.js";

const PI = "ANGLE (Broadcom, V3D 4.2.14.0, OpenGL ES 3.1 Mesa 25.0.7)";
const run = (governor, fps, seconds) => {
  const seen = [];
  for (let i = 0; i < seconds; i++) seen.push(governor.sample(fps));
  return seen;
};

test("first level: V3D starts low, everything else by cores and pointer", () => {
  assert.ok(isSmallChip(PI));
  assert.ok(!isSmallChip("ANGLE (Apple, Apple M2)"));
  assert.equal(firstLevel({ chip: PI, cores: 4 }), LOW);
  assert.equal(firstLevel({ chip: "Apple M2", cores: 8 }), 0);
  assert.equal(firstLevel({ cores: 8, coarse: true }), 1);
  assert.equal(firstLevel({ cores: 4 }), 2);
});

test("the low level costs the same number of pixels on every screen", () => {
  for (const [w, h, ratio] of [
    [1024, 576, 1.25],
    [1920, 1080, 1],
    [1280, 720, 3],
  ]) {
    const { scale, ride, fly } = bufferSize(LOW, w, h, ratio);
    const pixels = (share) => w * h * (scale * share) ** 2;
    assert.ok(Math.abs(pixels(1) - LEVELS[LOW].rest) < 2);
    assert.ok(Math.abs(pixels(ride) - LEVELS[LOW].ride) < 2);
    assert.ok(Math.abs(pixels(fly) - LEVELS[LOW].fly) < 2);
  }
  assert.deepEqual(bufferSize(LOW, 400, 300, 1), { scale: 1, ride: 1, fly: 1 });
  assert.deepEqual(bufferSize(0, 1000, 800, 3), { scale: 2, ride: 1, fly: 1 });
});

test("a steady 30 fps keeps the low level", () => {
  assert.equal(run(createGovernor(LOW), 29.6, 60).at(-1), LOW);
});

test("a slow device falls step by step and never rises", () => {
  const levels = run(createGovernor(0), 20, 40);
  assert.equal(levels.at(-1), LAST);
  assert.ok(levels.every((l, i) => !i || l >= levels[i - 1]));
});

test("a single slow second changes nothing", () => {
  const governor = createGovernor(0);
  run(governor, 60, 5);
  governor.sample(12);
  assert.equal(run(governor, 60, 5).at(-1), 0);
});

test("a browser capped at 30 fps stays above the low level", () => {
  assert.ok(run(createGovernor(0), 30, 60).at(-1) < LOW);
});
