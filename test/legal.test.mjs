import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";

const root = new URL("../", import.meta.url);
const pages = ["public/impressum.html", "public/datenschutz.html"];
const read = (file, encoding = "utf8") => readFileSync(new URL(file, root), encoding);

test("legal pages load nothing from elsewhere and stay out of search engines", () => {
  for (const file of pages) {
    const html = read(file);
    assert.match(html, /<meta name="robots" content="noindex" \/>/, file);
    assert.doesNotMatch(html, /<script|<iframe|<img|\ssrc=|<link[^>]*href="(?:https?:|\/)/i, file);
    assert.match(html, /<a href="\.\/">/, `${file} links back to the game`);
  }
});

/* The words come from the imprint itself, so they are not repeated here. */
test("name and contact appear only on the legal pages", () => {
  const [, name, street, town] = read(pages[0]).match(/<address>\s*(.+?)<br \/>\s*(.+?)<br \/>\s*(.+?)<br \/>/);
  const [, mail] = read(pages[0]).match(/mailto:([^"]+)/);
  const words = [...name.split(" "), street, ...town.split(" "), mail].map((w) => w.toLowerCase());
  const files = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
    cwd: root,
    encoding: "utf8",
  }).split("\0");
  for (const file of files.filter(
    (f) => f && !pages.includes(f) && statSync(new URL(f, root), { throwIfNoEntry: false })?.isFile(),
  )) {
    if (/\.(png|webp|glb|woff2|jpg|gz|bin)$/.test(file)) continue;
    const text = read(file).toLowerCase();
    assert.ok(!words.some((w) => text.includes(w)), file);
  }
});
