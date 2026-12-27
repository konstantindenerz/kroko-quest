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
      const p = glb.primitive(raw); if (nd.name === "gear.board" && p.colors) p.colors = p.colors.map((v, i) => i % 4 === 3 ? v : Math.min(v, 0.6)); /* its white underside would glare in the light of a stunt */ const m = core.mesh(nd.name, p, root); m.skeleton = p.joints ? skeleton : null; m.numBoneInfluencers = 4; m.src = p;
      if (!p.joints) nd.local.decompose(m.scaling, m.rotationQuaternion = new Quaternion(), m.position);
      if (p.mat === "neon") core.neonMaterial(m, p.color).delay = 0; else m.material = core.material(p.m.name === "skin" ? "skin" : p.mat, { double: p.double, rim: core.P.hue.cyan }); if (p.m.name === "lens") m.lens = m.material;
      return m;
    });
  });
  const mirror = core.material("mirror");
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
  let layers = [], over = null;
  // Everything above the hips; a gesture can play here while the legs keep standing on the board
  const at = n => nodes.findIndex(x => x.name === n), below = i => { const out = []; const go = j => { out.push(j); nodes[j].kids.forEach(go); }; if (i >= 0) go(i); return out; };
  const maskOf = i => { const m = new Uint8Array(nodes.length); for (const j of below(i)) m[j] = 1; return m; }, masks = { body: maskOf(at("spine")), face: maskOf(at("head")) };
  const J = Object.fromEntries(["hips", "leg.L", "shin.L", "foot.L", "leg.R", "shin.R", "foot.R", "arm.R", "fore.R", "hand.R"].map(n => [n, at(n)])), kin = Object.fromEntries(Object.entries(J).map(([n, i]) => [n, below(i)]));

  function sample(layer, full, mask, inside, outside) {
    for (const c of layer.clip.tracks) {
      const w = full * (mask ? (mask[c.node] ? inside : outside) : 1); if (w <= 0) continue;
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
    const sum = layers.reduce((a, l) => a + l.w, 0) || 1; for (const l of layers) sample(l, l.w / sum, over?.mask, 1 - (over?.w || 0), 1); if (over) sample(over, 1, over.mask, over.w, 0);
    for (const i of order) {
      const o = pose[i], n = o.rest, rt = 1 - o.wt, rr = 1 - o.wr, rs = 1 - o.ws;
      S.set(o.s[0] + n.s[0] * rs, o.s[1] + n.s[1] * rs, o.s[2] + n.s[2] * rs); T.set(o.t[0] + n.t[0] * rt, o.t[1] + n.t[1] * rt, o.t[2] + n.t[2] * rt);
      Q.set(o.r[0] + n.r[0] * rr, o.r[1] + n.r[1] * rr, o.r[2] + n.r[2] * rr, o.r[3] + n.r[3] * rr); Q.normalize();
      Matrix.ComposeToRef(S, Q, T, L); if (n.parent < 0) o.g.copyFrom(L); else L.multiplyToRef(pose[n.parent].g, o.g);
    }
    if (K.crouch > 0.001) crouch(); if (K.grab > 0.001) reach("arm.R", "fore.R", "hand.R", Vector3.Lerp(pose[J["hand.R"]].g.getTranslation(), GRAB, K.grab));
    joints.forEach((j, i) => { bones[i].getLocalMatrix().copyFrom(pose[j].g); bones[i].markAsDirty(); });
  }

  // Two bones reach for a point: the first turns about its root, the second about the new elbow or knee
  const GRAB = new Vector3(0.02, 0.1, 0.22), M1 = new Matrix(), M2 = new Matrix(), M3 = new Matrix();
  function swing(list, pivot, from, to) {
    Quaternion.FromUnitVectorsToRef(from.normalizeToNew(), to.normalizeToNew(), Q); Matrix.FromQuaternionToRef(Q, M1); Matrix.TranslationToRef(-pivot.x, -pivot.y, -pivot.z, M2); M2.multiplyToRef(M1, M3); M3.addTranslationFromFloats(pivot.x, pivot.y, pivot.z);
    for (const j of list) { pose[j].g.multiplyToRef(M3, M1); pose[j].g.copyFrom(M1); }
  }
  function reach(a, b, c, target) {
    const p = n => pose[J[n]].g.getTranslation(), A = p(a), B = p(b), C = p(c), l1 = Vector3.Distance(A, B), l2 = Vector3.Distance(B, C), dir = target.subtract(A), d = Math.max(Math.abs(l1 - l2) + 0.01, Math.min(l1 + l2 - 0.002, dir.length())); dir.normalize();
    const pole = B.subtract(A); pole.subtractInPlace(dir.scale(Vector3.Dot(pole, dir))); if (pole.length() < 1e-4) pole.set(0, 0, 1); pole.normalize();
    const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), B2 = A.add(dir.scale(x)).add(pole.scale(Math.sqrt(Math.max(0, l1 * l1 - x * x))));
    swing(kin[a], A, B.subtract(A), B2.subtract(A)); swing(kin[b], B2, p(c).subtract(B2), A.add(dir.scale(d)).subtract(B2));
  }
  // The body sinks, the feet stay where they are
  function crouch() {
    const feet = ["L", "R"].map(s => pose[J["foot." + s]].g.clone()); for (const j of kin.hips) pose[j].g.addAtIndex(13, -K.crouch);
    ["L", "R"].forEach((s, i) => { reach("leg." + s, "shin." + s, "foot." + s, feet[i].getTranslation()); pose[J["foot." + s]].g.copyFrom(feet[i]); });
  }

  const CENTRE = new Vector3(0, 0.95, 0), F = new Quaternion(), C2 = new Vector3();
  const K = {
    // flip: turns about the middle of the body, board included. crouch: how far the hips sink. grab: hand to the edge of the board.
    flip: { x: 0, y: 0, z: 0 }, crouch: 0, grab: 0,
    root, clip: "idle", x: 0, y: 0, z: 0, s: 1, yaw: 0, pitch: 0, roll: 0, speed: 1, clips: Object.keys(clips),
    // Starts a clip with a soft cross-fade. One-shots return to `then` (default idle) by themselves.
    play(name, { fade = 0.28, then = "idle", loop, speed = 1, from = 0 } = {}) {
      const n = find(name), looping = loop ?? LOOPS.has(n), top = layers[layers.length - 1];
      K.clip = n; if (top && top.clip.name === n && looping && top.loop) { top.speed = speed; return 0; }
      for (const l of layers) l.out = fade;
      layers.push({ clip: clips[n], t: from, w: layers.length ? 0 : 1, in: fade, loop: looping, speed, then }); return clips[n].end;
    },
    // A gesture of the upper body over the running clip, until `to` seconds of its clip. null ends it.
    over(name, { from = 0, to, fade = 0.2, speed = 1, part = "body" } = {}) { if (!name) { if (over) over.to = 0; return; } const clip = clips[find(name)]; over = { clip, t: from, to: to ?? clip.end - 0.2, w: over ? over.w : 0, fade, speed, mask: masks[part], loop: LOOPS.has(clip.name) && to == null }; },
    /** A point of the figure in the world, in body units. */
    at(x, y, z) { return Vector3.TransformCoordinates(new Vector3(x, y, z), root.getWorldMatrix()); },
    /** Points on the surface of everything he wears right now, in the world. Used to check that nothing covers him. */
    outline(every = 9) {
      const out = [], W = root.getWorldMatrix(), skins = joints.map((j, i) => Matrix.FromArray(ibm, i * 16).multiply(pose[j].g)), v = new Vector3();
      for (const m of Object.values(meshes).flat()) if (m.isEnabled()) { const { positions: P, joints: J4, weights: W4 } = m.src, local = J4 ? null : m.computeWorldMatrix(true);
        for (let i = 0; i < P.length / 3; i += every) { v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); if (!J4) { out.push(Vector3.TransformCoordinates(v, local)); continue; }
          const a = new Vector3(); for (let k = 0; k < 4; k++) if (W4[i * 4 + k] > 0) a.addInPlace(Vector3.TransformCoordinates(v, skins[J4[i * 4 + k]]).scale(W4[i * 4 + k])); out.push(Vector3.TransformCoordinates(a, W)); } }
      return out;
    },
    get riding() { return K.clip === "surf" && !!meshes["gear.board"]?.[0].isEnabled(); },
    // The shades are part of the character. "mirror" swaps their lenses for golden ones.
    setGear(name) { for (const m of meshes["kroko.sleeves"] || []) m.setEnabled(name !== "jacket2"); /* hidden under the blazer */ for (const g of GEAR) show(g, g === "shades" || g === name); for (const m of meshes["gear.shades"] || []) if (m.lens) m.material = name === "mirror" ? mirror : m.lens; },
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
      if (over) { over.t += dt * over.speed * K.speed; if (over.loop) over.t %= over.clip.end; const on = over.loop ? over.to !== 0 : over.t < over.to; over.w = on ? Math.min(1, over.w + dt / over.fade) : over.w - dt / 0.25; if (!on && over.w <= 0) over = null; }
      applyPose();
      root.position.set(K.x, K.y, K.z); root.scaling.setAll(K.s); Quaternion.RotationYawPitchRollToRef(K.yaw, K.pitch, K.roll, root.rotationQuaternion);
      const f = K.flip; if (f.x || f.y || f.z) { // turn first about the length of the board, then about the vertical
        Quaternion.RotationAxisToRef(Vector3.Up(), f.y, F); F.multiplyInPlace(Quaternion.RotationAxis(new Vector3(0, 0, 1), f.z)); F.multiplyInPlace(Quaternion.RotationAxis(new Vector3(1, 0, 0), f.x));
        CENTRE.rotateByQuaternionToRef(F, C2); CENTRE.subtractToRef(C2, C2); C2.scaleInPlace(K.s).rotateByQuaternionToRef(root.rotationQuaternion, C2); root.position.addInPlace(C2); root.rotationQuaternion.multiplyInPlace(F);
      }
      root.computeWorldMatrix(true);
    },
  };
  K.setGear(null); K.board(false); K.play("idle"); K.update(0);
  return K;
}
