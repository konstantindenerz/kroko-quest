// Checks 3d/models/kroko.glb and its light version against CONTRACT.md. Usage: node 3d/check_kroko.mjs [file.glb]
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const model = (name) => fileURLToPath(new URL(`./models/${name}.glb`, import.meta.url));
if (!process.argv[2]) {
  // without a file: both versions
  const failed = ["kroko", "kroko-lite"].filter(
    (n) => spawnSync(process.execPath, [fileURLToPath(import.meta.url), model(n)], { stdio: "inherit" }).status,
  );
  process.exit(failed.length ? 1 : 0);
}
const file = process.argv[2],
  lite = file.endsWith("-lite.glb"),
  title = lite ? "kroko-lite.glb" : "kroko.glb";
const MAX_BYTES = lite ? 1_000_000 : 1_700_000,
  MAX_TRIANGLES = lite ? 18_500 : 45_000,
  MAX_DRESSED = 12_500; // dressed: body, clothes and shades
const MESHES = [
  "kroko",
  "kroko.sleeves",
  "gear.shades",
  "gear.headphones",
  "gear.cap",
  "gear.chain",
  "gear.crown",
  "gear.jacket2",
  "gear.board",
];
const LOOPS = ["idle", "run", "surf", "think", "dance"];
const ONCE = ["wave", "correct", "wrong", "cheer1", "cheer2", "cheer3", "open"];
// Gestures play over "surf": they drive only the upper body and start and end in the first pose of "surf"
const GESTURES = ["shaka", "pistols", "thumbsup", "wink", "salute", "point", "nod", "cheerup", "look"],
  UPPER = /^(spine|chest|neck|head|jaw|shades|(eye|lid|brow|clav|arm|fore|hand|(idx|mid|pin|thb)[12])\.[LR])$/;
const ALLOWED_EXTENSIONS = ["KHR_mesh_quantization"];

const glb = readFileSync(file);
const problems = [];
const expect = (ok, text) => {
  if (!ok) problems.push(text);
};

if (glb.toString("latin1", 0, 4) !== "glTF" || glb.readUInt32LE(4) !== 2) {
  console.error("not a glTF 2 binary");
  process.exit(1);
}
const jsonLength = glb.readUInt32LE(12);
const gltf = JSON.parse(glb.toString("utf8", 20, 20 + jsonLength));
const bin = glb.subarray(28 + jsonLength);

expect(glb.readUInt32LE(8) === glb.length, "length in the header does not match the file");
expect(glb.length <= MAX_BYTES, `file is ${glb.length} bytes, limit ${MAX_BYTES}`);

// names
const nodes = gltf.nodes.map((n) => n.name);
for (const name of [...MESHES, "kroko_rig"])
  expect(nodes.filter((n) => n === name).length === 1, `node "${name}" must exist exactly once`);
for (const n of gltf.nodes)
  if (n.mesh !== undefined) {
    expect(MESHES.includes(n.name), `unexpected mesh node "${n.name}"`);
    expect(n.skin === 0, `mesh "${n.name}" is not bound to the rig`);
  }
expect(gltf.skins?.length === 1, "exactly one skin expected");

// triangles
const triangles = gltf.meshes
  .flatMap((m) => m.primitives)
  .reduce((sum, p) => sum + gltf.accessors[p.indices].count / 3, 0);
expect(triangles <= MAX_TRIANGLES, `${triangles} triangles, limit ${MAX_TRIANGLES}`);

if (lite) {
  const of = (name) => gltf.meshes[gltf.nodes.find((n) => n.name === name).mesh].primitives,
    sum = (names) => names.flatMap(of).reduce((s, p) => s + gltf.accessors[p.indices].count / 3, 0);
  expect(
    sum(["kroko", "kroko.sleeves", "gear.shades"]) <= MAX_DRESSED,
    `dressed figure has ${sum(["kroko", "kroko.sleeves", "gear.shades"])} triangles, limit ${MAX_DRESSED}`,
  );
  for (const name of MESHES)
    expect(of(name).length <= (name === "gear.shades" ? 2 : 1), `mesh "${name}" needs ${of(name).length} draw calls`);
  const full = readFileSync(model("kroko")),
    other = JSON.parse(full.toString("utf8", 20, 20 + full.readUInt32LE(12))),
    names = (g) => JSON.stringify([g.skins[0].joints.map((j) => g.nodes[j].name), g.animations.map((a) => a.name)]);
  expect(names(gltf) === names(other), "bones or clips differ from the full version");
}

// extensions, external data, textures
for (const e of new Set([...(gltf.extensionsUsed ?? []), ...(gltf.extensionsRequired ?? [])]))
  expect(ALLOWED_EXTENSIONS.includes(e), `extension ${e} is not allowed`);
expect(!gltf.images && !gltf.textures, "textures are not allowed");
expect(gltf.buffers.length === 1 && !gltf.buffers[0].uri, "external buffers are not allowed");

// size of the figure: about 2 units tall, on the ground
const body = gltf.meshes[gltf.nodes.find((n) => n.name === "kroko").mesh].primitives.map(
  (p) => gltf.accessors[p.attributes.POSITION],
);
const bottom = Math.min(...body.map((a) => a.min[1])),
  top = Math.max(...body.map((a) => a.max[1]));
expect(Math.abs(bottom) < 0.02, `figure stands at y = ${bottom}`);
expect(top > 1.8 && top < 2.2, `figure is ${top} tall`);

// clips
const floats = (i) => {
  const a = gltf.accessors[i],
    v = gltf.bufferViews[a.bufferView],
    width = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type];
  return Array.from({ length: a.count }, (_, k) =>
    Array.from({ length: width }, (_, c) => {
      const at = v.byteOffset + (a.byteOffset ?? 0),
        n = k * width + c;
      return a.componentType === 5122 ? bin.readInt16LE(at + n * 2) / 32767 : bin.readFloatLE(at + n * 4);
    }),
  );
};
const clips = Object.fromEntries((gltf.animations ?? []).map((a) => [a.name, a]));
for (const name of [...LOOPS, ...ONCE, ...GESTURES]) expect(clips[name], `clip "${name}" is missing`);
for (const name of Object.keys(clips))
  expect([...LOOPS, ...ONCE, ...GESTURES].includes(name), `unexpected clip "${name}"`);
const distance = (kind, a, b) =>
  kind === "rotation" ? 1 - Math.abs(a.reduce((s, x, i) => s + x * b[i], 0)) : Math.hypot(...a.map((x, i) => x - b[i]));
const ends = (clip) =>
  new Map(
    clip.channels.map((c) => {
      const k = floats(clip.samplers[c.sampler].output);
      return [`${gltf.nodes[c.target.node].name}/${c.target.path}`, [k[0], k.at(-1)]];
    }),
  );
if (clips.idle) {
  const start = ends(clips.idle),
    ride = ends(clips.surf ?? clips.idle);
  for (const [name, clip] of Object.entries(clips)) {
    const own = ends(clip);
    if (GESTURES.includes(name)) {
      for (const [channel, poses] of own) {
        const [bone, kind] = channel.split("/");
        expect(UPPER.test(bone), `gesture "${name}" moves ${bone}`);
        for (const pose of poses)
          expect(
            distance(kind, pose, ride.get(channel)[0]) < 1e-3,
            `gesture "${name}" does not start and end in the surf pose at ${channel}`,
          );
      }
      continue;
    }
    expect(own.size === start.size, `clip "${name}" does not drive the same channels as idle`);
    for (const [channel, [first, last]] of own) {
      const kind = channel.split("/")[1];
      if (LOOPS.includes(name)) expect(distance(kind, first, last) < 1e-3, `loop "${name}" jumps at ${channel}`);
      else
        for (const pose of [first, last])
          expect(
            distance(kind, pose, start.get(channel)[0]) < 1e-3,
            `clip "${name}" does not start and end in the idle pose at ${channel}`,
          );
    }
  }
}

// nothing private or tool related may leak into the file
const text = glb.toString("latin1");
for (const s of ["/Users/", "/home/", "C:\\", ".blend", "@"]) {
  const where = s === "@" ? glb.toString("utf8", 20, 20 + jsonLength) : text;
  expect(!where.includes(s), `file contains the string "${s}"`);
}
expect(!gltf.asset.generator && !gltf.asset.copyright, "asset must not name a generator or author");

if (problems.length) {
  console.error(`${title}: ${problems.length} problem(s)\n- ${problems.slice(0, 20).join("\n- ")}`);
  process.exit(1);
}
console.log(
  `${title} ok: ${glb.length} bytes, ${triangles} triangles, ${Object.keys(clips).length} clips, ${gltf.skins[0].joints.length} bones`,
);
