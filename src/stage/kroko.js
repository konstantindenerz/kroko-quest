// The character: skinning, cross-faded clips and gear. Clips are sampled here instead of using the engine's
// animation groups; that gives exact control over blending and costs far less code in the bundle.
import { Skeleton } from "@babylonjs/core/Bones/skeleton.js";
import { Bone } from "@babylonjs/core/Bones/bone.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import { Matrix, Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector.js";

const LOOPS = new Set(["idle", "run", "surf", "think", "dance"]);
// Used when a clip is missing from the file
const ELSE = { correct: "cheer1", cheer1: "cheer", cheer2: "cheer1", cheer3: "cheer1", open: "cheer1", wrong: "idle", think: "idle", run: "surf", surf: "idle", dance: "cheer1", wave: "idle", cheer: "idle" };
const GEAR = ["shades", "headphones", "cap", "chain", "crown", "jacket2"];

export function createKroko(core, glb) {
  const { scene } = core, { json, nodes, read } = glb;
  const root = new TransformNode("kroko.root", scene); root.rotationQuaternion = new Quaternion();
  const skin = json.skins[0], joints = skin.joints, ibm = read(skin.inverseBindMatrices);
  const skeleton = new Skeleton("kroko", "kroko", scene);
  // Bones are kept flat: each one simply receives the global matrix of its joint
  const bones = joints.map((j, i) => new Bone(nodes[j].name, skeleton, null, Matrix.Invert(Matrix.FromArray(ibm, i * 16)), null, null, i));

  const meshes = {};
  nodes.forEach(nd => {
    if (nd.mesh == null) return;
    meshes[nd.name] = json.meshes[nd.mesh].primitives.map(raw => {
      const p = glb.primitive(raw), m = core.mesh(nd.name, p, root); m.skeleton = p.joints ? skeleton : null; m.numBoneInfluencers = 4;
      if (!p.joints) nd.local.decompose(m.scaling, m.rotationQuaternion = new Quaternion(), m.position);
      if (p.mat === "neon") core.neonMaterial(m, p.color).delay = 0; else m.material = core.material(p.m.name === "skin" ? "skin" : p.mat, { double: p.double, rim: core.P.hue.cyan });
      return m;
    });
  });
  const show = (name, on) => { for (const m of meshes["gear." + name] || []) m.setEnabled(on); };

  // Clips: per node and path one sampler
  const clips = {};
  for (const a of json.animations || []) {
    const tracks = []; let end = 0;
    for (const c of a.channels) {
      const s = a.samplers[c.sampler], t = read(s.input), v = read(s.output), k = c.target.path === "rotation" ? 4 : 3; if (c.target.path === "weights") continue;
      const cubic = s.interpolation === "CUBICSPLINE"; end = Math.max(end, t[t.length - 1]);
      tracks.push({ node: c.target.node, path: c.target.path[0], k, t, v, step: s.interpolation === "STEP", stride: cubic ? k * 3 : k, off: cubic ? k : 0, at: 0 });
    }
    clips[a.name] = { name: a.name, tracks, end };
  }
  const find = n => { for (let i = 0; i < 6 && n; i++) { if (clips[n]) return n; n = ELSE[n]; } return clips.idle ? "idle" : Object.keys(clips)[0]; };

  const pose = nodes.map(n => ({ t: new Float32Array(3), r: new Float32Array(4), s: new Float32Array(3), rest: n, g: new Matrix(), wt: 0, wr: 0, ws: 0 }));
  const order = []; const visit = i => { order.push(i); nodes[i].kids.forEach(visit); }; nodes.forEach((n, i) => n.parent < 0 && visit(i));
  let layers = [];

  function sample(layer, w) {
    for (const c of layer.clip.tracks) {
      const n = c.t.length; let i = c.at; if (i >= n - 1 || c.t[i] > layer.t) i = 0; while (i < n - 2 && c.t[i + 1] <= layer.t) i++; c.at = i;
      const j = Math.min(n - 1, i + 1), d = c.t[j] - c.t[i], u = c.step || d <= 0 ? 0 : Math.max(0, Math.min(1, (layer.t - c.t[i]) / d)), A = i * c.stride + c.off, B = j * c.stride + c.off, o = pose[c.node];
      if (c.path === "r") {
        const v = c.v, s1 = v[A] * v[B] + v[A + 1] * v[B + 1] + v[A + 2] * v[B + 2] + v[A + 3] * v[B + 3] < 0 ? -1 : 1, q = [0, 0, 0, 0];
        for (let k = 0; k < 4; k++) q[k] = v[A + k] * (1 - u) + v[B + k] * u * s1;
        const s2 = o.r[0] * q[0] + o.r[1] * q[1] + o.r[2] * q[2] + o.r[3] * q[3] < 0 ? -1 : 1; for (let k = 0; k < 4; k++) o.r[k] += q[k] * w * s2; o.wr += w;
      } else { const dst = c.path === "t" ? o.t : o.s; for (let k = 0; k < 3; k++) dst[k] += (c.v[A + k] * (1 - u) + c.v[B + k] * u) * w; if (c.path === "t") o.wt += w; else o.ws += w; }
    }
  }
  const S = new Vector3(), Q = new Quaternion(), T = new Vector3(), L = new Matrix();
  function applyPose() {
    for (const o of pose) { o.t.fill(0); o.r.fill(0); o.s.fill(0); o.wt = o.wr = o.ws = 0; }
    const sum = layers.reduce((a, l) => a + l.w, 0) || 1; for (const l of layers) sample(l, l.w / sum);
    for (const i of order) {
      const o = pose[i], n = o.rest, rt = 1 - o.wt, rr = 1 - o.wr, rs = 1 - o.ws;
      S.set(o.s[0] + n.s[0] * rs, o.s[1] + n.s[1] * rs, o.s[2] + n.s[2] * rs); T.set(o.t[0] + n.t[0] * rt, o.t[1] + n.t[1] * rt, o.t[2] + n.t[2] * rt);
      Q.set(o.r[0] + n.r[0] * rr, o.r[1] + n.r[1] * rr, o.r[2] + n.r[2] * rr, o.r[3] + n.r[3] * rr); Q.normalize();
      Matrix.ComposeToRef(S, Q, T, L); if (n.parent < 0) o.g.copyFrom(L); else L.multiplyToRef(pose[n.parent].g, o.g);
    }
    joints.forEach((j, i) => { bones[i].getLocalMatrix().copyFrom(pose[j].g); bones[i].markAsDirty(); });
  }

  const K = {
    root, clip: "idle", x: 0, y: 0, z: 0, s: 1, yaw: 0, pitch: 0, roll: 0, speed: 1, clips: Object.keys(clips),
    // Starts a clip with a soft cross-fade. One-shots return to `then` (default idle) by themselves.
    play(name, { fade = 0.28, then = "idle", loop, speed = 1, from = 0 } = {}) {
      const n = find(name), looping = loop ?? LOOPS.has(n), top = layers[layers.length - 1];
      K.clip = n; if (top && top.clip.name === n && looping && top.loop) { top.speed = speed; return 0; }
      for (const l of layers) l.out = fade;
      layers.push({ clip: clips[n], t: from, w: layers.length ? 0 : 1, in: fade, loop: looping, speed, then }); return clips[n].end;
    },
    setGear(name) { for (const g of GEAR) show(g, g === name); },
    board(on) { show("board", on); },
    visible(on) { root.setEnabled(on); },
    // World position of a joint, for effects that start at the body
    joint(name) { const i = nodes.findIndex(n => n.name === name); const v = i < 0 ? new Vector3(0, 1.2, 0) : pose[i].g.getTranslation(); return Vector3.TransformCoordinates(v, root.getWorldMatrix()); },
    update(dt) {
      const top = layers[layers.length - 1];
      for (const l of layers) {
        l.t += dt * l.speed * K.speed; if (l.loop) l.t %= l.clip.end || 1;
        l.w = l === top ? Math.min(1, l.w + dt / Math.max(0.001, l.in)) : l.w - dt / Math.max(0.001, l.out);
      }
      layers = layers.filter(l => l === top || l.w > 0.001);
      if (top && !top.loop && top.t >= top.clip.end - 0.24 && top.then) K.play(top.then, { fade: 0.24 });
      applyPose();
      root.position.set(K.x, K.y, K.z); root.scaling.setAll(K.s); Quaternion.RotationYawPitchRollToRef(K.yaw, K.pitch, K.roll, root.rotationQuaternion);
    },
  };
  K.setGear(null); K.board(false); K.play("idle"); K.update(0);
  return K;
}
