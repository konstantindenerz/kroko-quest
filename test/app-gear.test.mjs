import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { gearProgress } from "../src/core/gear.js";
import { GEAR, freshRewards, unlockedGear } from "../src/core/rewards.js";
import { T } from "../src/ui/text.de.js";
import { catalog } from "./app-fixture.mjs";

const player = () => ({ st: {}, it: {}, rw: freshRewards() });
const pass = (p, st, perfect = false) => {
  p.st[st.id] = { stars: perfect ? 3 : 1, perfect };
};

test("every part has a name and a picture", () => {
  for (const { id } of GEAR) {
    assert.ok(T.gear[id].name);
    assert.ok(existsSync(new URL(`../public/img/gear-${id}.webp`, import.meta.url)), id);
  }
});

test("the progress is full exactly when the part is unlocked", () => {
  const cat = catalog(),
    p = player(),
    world = cat.worlds.e1,
    islands = world.levels.flatMap((l) => l.islands);
  const agree = () => {
    for (const { id } of GEAR) {
      const { have, of } = gearProgress(cat, p, id);
      assert.ok(have >= 0 && have <= of && of > 0);
      assert.equal(have === of, unlockedGear(cat, p).includes(id), id);
    }
  };
  agree();
  assert.deepEqual(gearProgress(cat, p, "cap"), { unit: "chests", have: 0, of: 2 });
  islands.forEach((st, i) => {
    pass(p, st);
    agree();
    assert.equal(gearProgress(cat, p, "jacket2").have, i + 1);
  });
  pass(p, world.finale);
  agree();
  assert.equal(gearProgress(cat, p, "crown").have, 0, "passed is not gold");
  islands.forEach((st) => {
    pass(p, st, true);
    agree();
  });
  for (let i = 1; i <= 5; i++) {
    p.rw.chests[`c${i}`] = 1;
    agree();
  }
});
