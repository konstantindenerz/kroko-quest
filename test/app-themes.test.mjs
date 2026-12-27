import test from "node:test";
import assert from "node:assert/strict";
import { subjects } from "../src/content/index.js";
import { THEME, themeOf, themeProblems } from "../src/core/themes.js";
import { LOOKS, NEON } from "../src/stage/palette.js";

test("every world has a complete, valid theme, with or without its own entry", () => {
  for (const world of subjects.flatMap((s) => s.worlds)) assert.deepEqual(themeProblems(themeOf(world)), [], world.id);
  for (let no = 1; no < 8; no++) assert.deepEqual(Object.keys(themeOf({ no })).sort(), Object.keys(THEME).sort());
});

test("a theme changes only the fields it names", () => {
  const plain = themeOf({ no: 1 });
  assert.deepEqual(themeOf({ no: 1, theme: { landmark: "hotel" } }), { ...plain, landmark: "hotel" });
});

test("mistakes in a theme are explained", () => {
  assert.match(themeProblems({ mood: "noon" })[0], /mood/);
  assert.match(themeProblems({ neon: ["cyan"] })[0], /two/);
  assert.match(themeProblems({ colour: "red" })[0], /not known/);
  assert.deepEqual(themeProblems(undefined), []);
});

test("every name of a theme exists in the scene", () => {
  for (const mood of THEME.mood) assert.ok(LOOKS[mood], mood);
  for (const colour of THEME.neon) assert.ok(NEON[colour], colour);
});
