/** The app has to start in Safari 15 (iOS 15, the last system of an iPhone 7). See docs/adr/0023. */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

const root = new URL("../", import.meta.url);
const files = (dir, ending) =>
  readdirSync(new URL(dir, root), { recursive: true })
    .filter((f) => f.endsWith(ending))
    .map((f) => [dir + f, readFileSync(new URL(dir + f, root), "utf8")]);

test("no pattern looks behind: Safari before 16.4 would not load the script at all", () => {
  for (const [name, text] of files("src/", ".js")) assert.doesNotMatch(text, /\(\?<[=!]/, name);
});

test("the build is made for Safari 15", async () => {
  const { default: config } = await import("../vite.config.js");
  assert.equal(config.build.target, "safari15");
});

test("styles that mix colours or ask for the width of the card have a second form", () => {
  for (const [name, text] of files("src/ui/", ".css")) {
    const count = (re) => (text.match(re) || []).length;
    const mixed = count(/^(?!@supports).*color-mix\(/gm);
    if (mixed) assert.ok(count(/^\s*@supports not \(color: color-mix\(/gm) > 0, `${name}: colours`);
    assert.equal(
      count(/^\s*@supports not \(container-type: inline-size\)/gm),
      count(/^\s*@container /gm),
      `${name}: widths`,
    );
  }
});
