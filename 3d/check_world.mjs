// Checks 3d/models/world.glb and the stills in public/img/ against the contract.
// Usage: node 3d/check_world.mjs   (exit code 1 on any problem)
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);
const file = (p) => fileURLToPath(new URL(p, root));
const problems = [];
const expect = (ok, text) => {
  if (!ok) problems.push(text);
};

// Triangle limits per template (children included)
const LIMITS = {
  "island.a": 6000,
  "island.b": 6000,
  "island.c": 6000,
  "island.d": 6000,
  "island.finale": 6000,
  "palm.a": 800,
  "palm.b": 1200,
  "flamingo.a": 1500,
  "flamingo.b": 1500,
  "flamingo.float": 1800,
  "flamingo.neon": 1300,
  car: 3500,
  lamp: 800,
  skyline: 4000,
  sun: 300,
  "neon.arch": 2000,
  "neon.palm": 1500,
  "neon.wave": 1500,
  chest: 1200,
  trophy: 1500,
  boat: 1000,
  buoy: 1000,
  crate: 600,
  coin: 600,
  ramp: 500,
};
const ALLOWED_EXTENSIONS = new Set([
  "KHR_mesh_quantization",
  "KHR_materials_emissive_strength",
  "KHR_materials_specular",
  "KHR_materials_ior",
]);
const PRIVATE = /\/Users\/|\/home\/|\/private\/|[A-Z]:\\Users|[\w.+-]+@[\w-]+\.\w{2,}/;

// world.glb
const path = file("3d/models/world.glb");
const glb = readFileSync(path);
expect(glb.toString("latin1", 0, 4) === "glTF" && glb.readUInt32LE(8) === glb.length, "world.glb: damaged header");
expect(glb.length <= 2.8e6, `world.glb: ${(glb.length / 1e6).toFixed(2)} MB, limit 2.8 MB`);
const gltf = JSON.parse(glb.toString("utf8", 20, 20 + glb.readUInt32LE(12)));
expect(!PRIVATE.test(glb.toString("latin1")), "world.glb: contains a path or an address");
for (const e of gltf.extensionsUsed ?? [])
  expect(ALLOWED_EXTENSIONS.has(e), `world.glb: extension ${e} is not allowed`);
expect(!gltf.images?.length && !gltf.textures?.length, "world.glb: contains textures");
expect(!gltf.asset.copyright && !gltf.asset.generator, "world.glb: asset note present");

const { nodes, meshes, materials, accessors } = gltf;
const top = gltf.scenes[gltf.scene ?? 0].nodes.map((i) => nodes[i]);
const walk = (n) => [n, ...(n.children ?? []).flatMap((i) => walk(nodes[i]))];
const near = (a, b, eps) => Math.abs(a - b) <= eps;
const rows = [];

for (const n of top) if (!(n.name in LIMITS)) problems.push(`unknown top-level node ${n.name}`);
for (const [name, limit] of Object.entries(LIMITS)) {
  const n = top.find((t) => t.name === name);
  if (!n) {
    problems.push(`${name}: missing`);
    continue;
  }
  expect(!n.translation && !n.rotation && !n.scale && !n.matrix, `${name}: top-level node has a transform`);
  const prims = walk(n)
    .filter((c) => c.mesh !== undefined)
    .flatMap((c) => meshes[c.mesh].primitives);
  const tris = prims.reduce((s, p) => s + accessors[p.indices ?? p.attributes.POSITION].count / 3, 0);
  const own = meshes[n.mesh].primitives.map((p) => accessors[p.attributes.POSITION]);
  const lo = [0, 1, 2].map((k) => Math.min(...own.map((a) => a.min[k])));
  const hi = [0, 1, 2].map((k) => Math.max(...own.map((a) => a.max[k])));
  rows.push({
    template: name,
    triangles: tris,
    primitives: prims.length,
    size: hi.map((v, k) => (v - lo[k]).toFixed(2)).join(" x "),
    bottom: +lo[1].toFixed(2),
  });
  expect(tris <= limit, `${name}: ${tris} triangles, limit ${limit}`);
  expect(lo[1] <= (name === "car" ? 0.2 : 0.05) && lo[1] >= -0.4, `${name}: bottom at y = ${lo[1].toFixed(2)}`);
  for (const p of prims)
    for (const a of Object.values(p.attributes))
      expect(accessors[a].max?.every(Number.isFinite) ?? true, `${name}: invalid numbers`);
  if (name.startsWith("island.")) {
    expect(hi[0] - lo[0] < 7.6 && hi[2] - lo[2] < 7.6, `${name}: wider than expected`);
    expect(clearArea(meshes[n.mesh].primitives), `${name}: standing area at (0, 0.5, 1.6) is blocked`);
  }
}

// Nothing may rise above the floor within 0.6 of the standing point at the front.
function clearArea(primitives) {
  const binStart = 20 + glb.readUInt32LE(12) + 8;
  for (const p of primitives) {
    const a = accessors[p.attributes.POSITION],
      v = gltf.bufferViews[a.bufferView];
    const start = binStart + (v.byteOffset ?? 0) + (a.byteOffset ?? 0),
      step = v.byteStride ?? 12;
    for (let i = 0; i < a.count; i++) {
      const [x, y, z] = [0, 4, 8].map((o) => glb.readFloatLE(start + i * step + o));
      if (y > 0.62 && y < 2.6 && Math.hypot(x, z - 1.6) < 0.6) return false;
    }
  }
  return true;
}

const chest = top.find((n) => n.name === "chest");
const lid = chest?.children?.map((i) => nodes[i]).find((n) => n.name === "chest.lid");
expect(lid, "chest.lid: missing as child of chest");
expect(
  lid?.translation && near(lid.translation[0], 0, 1e-3) && lid.translation[2] < -0.3,
  "chest.lid: hinge is not at the back edge",
);
const car = top.find((n) => n.name === "car");
const wheels = (car?.children ?? []).map((i) => nodes[i]);
for (const [id, side, front] of [
  ["fl", 1, 1],
  ["fr", -1, 1],
  ["bl", 1, -1],
  ["br", -1, -1],
]) {
  const w = wheels.find((n) => n.name === `car.wheel.${id}`);
  if (!w) {
    problems.push(`car.wheel.${id}: missing as child of car`);
    continue;
  }
  const [x, y, z] = w.translation ?? [0, 0, 0];
  expect(x * side > 0.5 && z * front > 0.5, `car.wheel.${id}: wrong corner`);
  const pos = meshes[w.mesh].primitives.map((p) => accessors[p.attributes.POSITION]);
  const radius = Math.max(...pos.map((a) => a.max[1]));
  expect(near(y, radius, 0.02), `car.wheel.${id}: does not touch the ground or is not centred on its axle`);
}
for (const m of materials) {
  const glows = (m.emissiveFactor ?? []).some((v) => v > 0);
  expect(glows === m.name.startsWith("neon."), `material ${m.name}: emission and name do not match`);
}

// stills
const imgDir = file("public/img/");
for (const n of ["map-1", "map-2", "map-3", "reward", "kroko"])
  expect(existsSync(imgDir + n + ".webp"), `${n}.webp: missing`);
for (const n of existsSync(imgDir) ? readdirSync(imgDir).filter((f) => f.endsWith(".webp")) : []) {
  const b = readFileSync(imgDir + n);
  expect(b.length <= 250e3, `${n}: ${Math.round(b.length / 1000)} kB, limit 250 kB`);
  if (b.toString("latin1", 0, 4) !== "RIFF" || b.toString("latin1", 8, 12) !== "WEBP") {
    problems.push(`${n}: not a WebP file`);
    continue;
  }
  const chunks = [];
  for (let o = 12; o + 8 <= b.length;) {
    const len = b.readUInt32LE(o + 4);
    chunks.push(b.toString("latin1", o, o + 4));
    o += 8 + len + (len & 1);
  }
  for (const c of chunks) expect(["VP8 ", "VP8L", "VP8X", "ALPH"].includes(c), `${n}: metadata chunk ${c.trim()}`);
  if (n === "kroko.webp") expect(chunks.includes("ALPH") || chunks.includes("VP8L"), `${n}: no transparency`);
}

console.table(rows);
console.log(
  `world.glb ${(glb.length / 1e6).toFixed(2)} MB, ${materials.length} materials, ${rows.reduce((s, r) => s + r.triangles, 0)} triangles in total`,
);
if (problems.length) {
  console.error("Problems:\n- " + problems.join("\n- "));
  process.exit(1);
}
console.log("World check passed.");
