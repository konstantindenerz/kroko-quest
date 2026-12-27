/** The packed models for the web match their sources, and no host has to deliver a .glb. */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { unpackModel } from "../src/stage/unpack.js";

const source = new URL("../3d/models/", import.meta.url),
  packed = new URL("../public/models/", import.meta.url);

test("every model is packed and up to date", async () => {
  const names = readdirSync(source).filter((f) => f.endsWith(".glb"));
  assert.ok(names.length >= 4);
  assert.deepEqual(readdirSync(packed).sort(), names.map((f) => f.replace(".glb", ".json")).sort());
  for (const name of names) {
    const buf = await unpackModel(JSON.parse(readFileSync(new URL(name.replace(".glb", ".json"), packed), "utf8")));
    assert.ok(Buffer.from(buf).equals(readFileSync(new URL(name, source))), `${name}: run node 3d/pack_models.mjs`);
  }
});
