import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { calls, heard, placeAt } from "../src/ui/rescue-words.js";
import { T } from "../src/ui/text.de.js";

test("calls: all of them come, never the same one twice in a row", () => {
  const seen = new Set();
  let before = "";
  for (let i = 0; i < 2000; i++) {
    const [call] = calls();
    assert.ok(T.rescue.includes(call));
    heard(call);
    assert.notEqual(call, before);
    seen.add((before = call));
  }
  assert.equal(seen.size, T.rescue.length);
  assert.equal(new Set(T.rescue).size, 6);
});

test("the tail points at the lifeguard, also at the edge of the window", () => {
  for (const x of [40, 200, 350]) {
    const at = { mouth: { x: x + 8, y: 200 }, top: { x, y: 180 }, unit: 45 };
    const top = placeAt("top", at, 260, 40, 390);
    assert.ok(top.x >= 8 && top.x + 260 <= 382);
    assert.ok(top.y + 40 < at.top.y, "above his hair");
    assert.ok(Math.abs(top.x + top.tail - x) < 1, "the tail stands above him");
    const right = placeAt("right", at, 120, 40, 390),
      left = placeAt("left", at, 120, 40, 390);
    assert.ok(right.x > at.mouth.x && left.x + 120 < at.mouth.x, "beside his face");
    for (const p of [right, left])
      assert.ok(Math.abs(p.y + p.tail - at.mouth.y) < 1, "the tail is level with his mouth");
  }
});

test("boat with lifeguard: at most 2500 triangles, no textures, no lettering of the exporter", () => {
  const glb = readFileSync(new URL("../3d/models/rescue.glb", import.meta.url));
  const g = JSON.parse(glb.toString("utf8", 20, 20 + glb.readUInt32LE(12)));
  const count = (name) =>
    g.meshes[g.nodes.find((n) => n.name === name).mesh].primitives.reduce(
      (n, p) => n + g.accessors[p.indices].count / 3,
      0,
    );
  for (const figure of ["pelican", "sealion"]) {
    const all = ["boat", figure, `${figure}.hair`].reduce((n, part) => n + count(`rescue.${part}`), 0);
    assert.ok(all <= 2500, `${figure}: ${all}`);
  }
  assert.ok(!g.images && !g.textures && !g.asset.generator);
});
