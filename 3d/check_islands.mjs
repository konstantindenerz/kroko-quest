// Checks the files 3d/models/islands-<world>.glb against the contract.
// Usage: node 3d/check_islands.mjs [--partial]   (exit code 1 on any problem; --partial accepts islands that are not
// built yet)
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const partial = process.argv.includes("--partial");
const root = new URL("../", import.meta.url);
const problems = [];
const expect = (ok, text) => {
  if (!ok) problems.push(text);
};
const range = (prefix) => Array.from({ length: 12 }, (_, i) => `isle.${prefix}${i + 1}`);
const WORLDS = {
  "islands-en-w1.glb": [...range("s"), "isle.en-finale"],
  "islands-ma-w1.glb": [...range("m"), "isle.ma-finale"],
  "islands-en-w2.glb": [...range("en2s"), "isle.en-finale"],
};
const MAX_BYTES = 1.5e6;
const ALLOWED_EXTENSIONS = new Set(["KHR_mesh_quantization"]);
const PRIVATE = /\/Users\/|\/home\/|\/private\/|[A-Z]:\\Users|[\w.+-]+@[\w-]+\.\w{2,}/;

for (const [name, expected] of Object.entries(WORLDS)) {
  const glb = readFileSync(fileURLToPath(new URL(`3d/models/${name}`, root)));
  expect(glb.toString("latin1", 0, 4) === "glTF" && glb.readUInt32LE(8) === glb.length, `${name}: damaged header`);
  expect(glb.length <= MAX_BYTES, `${name}: ${(glb.length / 1e6).toFixed(2)} MB, limit 1.5 MB`);
  const jsonLength = glb.readUInt32LE(12),
    json = glb.toString("utf8", 20, 20 + jsonLength),
    bin = 28 + jsonLength;
  const {
    asset,
    scenes,
    scene,
    nodes,
    meshes,
    materials,
    accessors,
    bufferViews,
    extensionsUsed = [],
    images,
    textures,
  } = JSON.parse(json);
  expect(!PRIVATE.test(json), `${name}: contains a path or an address`);
  expect(!asset.copyright && !asset.generator, `${name}: asset note present`);
  expect(!images?.length && !textures?.length, `${name}: contains textures`);
  for (const e of extensionsUsed) expect(ALLOWED_EXTENSIONS.has(e), `${name}: extension ${e} is not allowed`);
  for (const m of materials)
    expect(
      (m.emissiveFactor ?? []).some((v) => v > 0) === m.name.startsWith("neon."),
      `${name}: material ${m.name}: emission and name do not match`,
    );

  const start = (a) => bin + (bufferViews[a.bufferView].byteOffset ?? 0) + (a.byteOffset ?? 0);
  const top = scenes[scene ?? 0].nodes.map((i) => nodes[i]);
  const rows = [],
    shapes = new Map();
  for (const n of top) expect(expected.includes(n.name), `${name}: unknown top-level node ${n.name}`);
  expect(new Set(top.map((n) => n.name)).size === top.length, `${name}: duplicate top-level nodes`);

  for (const id of expected) {
    const n = top.find((t) => t.name === id);
    if (!n) {
      if (!partial) problems.push(`${id}: missing`);
      continue;
    }
    expect(!n.translation && !n.rotation && !n.scale && !n.matrix, `${id}: top-level node has a transform`);
    const parts = (n.children ?? []).map((i) => nodes[i]);
    for (const c of parts) {
      expect(/^(spin|swing|bob)\.[a-z0-9-]+$/.test(c.name), `${id}: unexpected child ${c.name}`);
      expect(
        c.mesh !== undefined && !c.children && !c.scale,
        `${id}: ${c.name} needs its own mesh, no children and no scale`,
      );
    }
    expect(new Set(parts.map((c) => c.name)).size === parts.length, `${id}: duplicate moving parts`);
    let triangles = 0;
    for (const p of [n, ...parts].flatMap((c) => meshes[c.mesh].primitives)) {
      const pos = accessors[p.attributes.POSITION],
        index = accessors[p.indices],
        read = index.componentType === 5125 ? "readUInt32LE" : "readUInt16LE",
        size = index.componentType === 5125 ? 4 : 2;
      triangles += index.count / 3;
      for (let i = 0; i < index.count; i++)
        if (glb[read](start(index) + i * size) >= pos.count) {
          problems.push(`${id}: index out of range`);
          break;
        }
      for (let i = 0; i < pos.count * 3; i++)
        if (!Number.isFinite(glb.readFloatLE(start(pos) + i * 4))) {
          problems.push(`${id}: invalid position`);
          break;
        }
      for (const a of Object.values(p.attributes))
        expect(
          start(accessors[a]) % 4 === 0 && accessors[a].count === pos.count,
          `${id}: attribute misaligned or of another length`,
        );
    }
    const own = meshes[n.mesh].primitives.map((p) => accessors[p.attributes.POSITION]);
    const lo = [0, 1, 2].map((k) => Math.min(...own.map((a) => a.min[k]))),
      hi = [0, 1, 2].map((k) => Math.max(...own.map((a) => a.max[k])));
    const limit = 2700; // built for about 2500 so that a Raspberry Pi 4 keeps up (ADR 21)
    expect(triangles <= limit, `${id}: ${triangles} triangles, limit ${limit}`);
    expect(lo[1] <= 0.05 && lo[1] >= -0.7, `${id}: bottom at y = ${lo[1].toFixed(2)}`);
    expect(
      hi[0] - lo[0] < 7.6 && hi[2] - lo[2] < 7.6 && hi[0] - lo[0] > 4.5,
      `${id}: footprint ${(hi[0] - lo[0]).toFixed(2)} x ${(hi[2] - lo[2]).toFixed(2)}`,
    );
    expect(hi[2] < 3.7, `${id}: reaches into the water in front (z = ${hi[2].toFixed(2)})`);
    const shape = [...hi, ...lo].map((v) => v.toFixed(1)).join();
    expect(!shapes.has(shape), `${id}: same outer size as ${shapes.get(shape)}`);
    shapes.set(shape, id);
    rows.push({
      island: id,
      triangles,
      size: hi.map((v, k) => (v - lo[k]).toFixed(1)).join(" x "),
      top: +hi[1].toFixed(2),
      moving: parts.map((c) => c.name).join(" "),
    });
  }
  console.table(rows);
  console.log(
    `${name}: ${(glb.length / 1e6).toFixed(2)} MB, ${rows.length} of ${expected.length} islands, ${rows.reduce((s, r) => s + r.triangles, 0)} triangles`,
  );
}
if (problems.length) {
  console.error("Problems:\n- " + problems.join("\n- "));
  process.exit(1);
}
console.log("Island check passed.");
