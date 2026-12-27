// Packs 3d/models/*.glb for the web: public/models/<name>.json holds the file gzipped and as base64 text.
// Some hosts only deliver plain web types and answer 403 for .glb, so there is one form for every host.
// Usage: node 3d/pack_models.mjs   (after every model build; npm test notices an outdated pack)
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const from = new URL("./models/", import.meta.url),
  to = new URL("../public/models/", import.meta.url);
mkdirSync(to, { recursive: true });
let sum = 0;
for (const name of readdirSync(from).filter((f) => f.endsWith(".glb"))) {
  const glb = readFileSync(new URL(name, from));
  const text = JSON.stringify({ bytes: glb.length, gz: gzipSync(glb, { level: 9 }).toString("base64") });
  writeFileSync(new URL(name.replace(/\.glb$/, ".json"), to), text);
  sum += text.length;
  console.log(`${name}: ${(glb.length / 1000).toFixed(0)} kB -> ${(text.length / 1000).toFixed(0)} kB`);
}
console.log(`together ${(sum / 1e6).toFixed(2)} MB`);
