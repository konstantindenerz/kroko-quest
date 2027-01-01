/** The packed models for the web match their sources, and no host has to deliver a .glb. */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { gzipSync, constants } from "node:zlib";
import { gunzip } from "../src/stage/inflate.js";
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

test("browsers without DecompressionStream unpack the same bytes", () => {
  for (const name of readdirSync(packed)) {
    const { gz, bytes } = JSON.parse(readFileSync(new URL(name, packed), "utf8"));
    const glb = readFileSync(new URL(name.replace(".json", ".glb"), source));
    assert.ok(Buffer.from(gunzip(Buffer.from(gz, "base64"), bytes)).equals(glb), name);
  }
  // stored blocks, fixed codes and codes without matches do not occur in the models
  const text = Buffer.from("Kroko surft. ".repeat(400));
  for (const how of [{ level: 0 }, { strategy: constants.Z_FIXED }, { strategy: constants.Z_HUFFMAN_ONLY }])
    assert.ok(Buffer.from(gunzip(gzipSync(text, how), text.length)).equals(text), JSON.stringify(how));
  assert.throws(() => gunzip(gzipSync(text), text.length + 1), /incomplete/);
  assert.throws(() => gunzip(text, text.length), /damaged/);
});
