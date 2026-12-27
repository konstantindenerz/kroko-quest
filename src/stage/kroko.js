// The character: skinning, cross-faded clips and gear. Clips are sampled here instead of using the engine's
// animation groups; that gives exact control over blending and costs far less code in the bundle.
import { Skeleton } from "@babylonjs/core/Bones/skeleton.js";
import { Bone } from "@babylonjs/core/Bones/bone.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import { Matrix, Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector.js";

const LOOPS = new Set(["idle", "run", "surf", "think", "dance"]);
// Used when a clip is missing from the file
const ELSE = {
  correct: "cheer1",
  cheer1: "cheer",
  cheer2: "cheer1",
  cheer3: "cheer1",
  open: "cheer1",
  wrong: "idle",
  think: "idle",
  run: "surf",
  surf: "idle",
  dance: "cheer1",
  wave: "idle",
  cheer: "idle",
};
const GEAR = ["shades", "headphones", "cap", "chain", "crown", "jacket2"];

export function createKroko(core, glb) {
  const { scene } = core,
    { json, nodes, read } = glb;
  const root = new TransformNode("kroko.root", scene);
  root.rotationQuaternion = new Quaternion();
  const skin = json.skins[0],
    joints = skin.joints,
    ibm = read(skin.inverseBindMatrices);
  const skeleton = new Skeleton("kroko", "kroko", scene);
  // Bones are kept flat: each one simply receives the global matrix of its joint
  const bones = joints.map(
    (j, i) => new Bone(nodes[j].name, skeleton, null, Matrix.Invert(Matrix.FromArray(ibm, i * 16)), null, null, i),
  );

  const meshes = {};
  nodes.forEach((nd) => {
    if (nd.mesh == null) return;
    meshes[nd.name] = json.meshes[nd.mesh].primitives.map((raw) => {
      const p = glb.primitive(raw);
      if (nd.name === "gear.board" && p.colors) p.colors = p.colors.map((v, i) => (i % 4 === 3 ? v : Math.min(v, 0.6)));
      /* its white underside would glare in the light of a stunt */ const m = core.mesh(nd.name, p, root);
      m.skeleton = p.joints ? skeleton : null;
      m.numBoneInfluencers = 4;
      m.src = p;
      if (!p.joints) nd.local.decompose(m.scaling, (m.rotationQuaternion = new Quaternion()), m.position);
      if (p.mat === "neon") core.neonMaterial(m, p.color).delay = 0;
      else m.material = core.material(p.m.name === "skin" ? "skin" : p.mat, { double: p.double, rim: core.P.hue.cyan });
      if (p.m.name === "lens") m.lens = m.material;
      return m;
    });
  });
  const mirror = core.material("mirror");
  const show = (name, on) => {
    for (const m of meshes["gear." + name] || []) m.setEnabled(on);
  };

  // Clips: per node and path one sampler
  const clips = {};
  for (const a of json.animations || []) {
    const tracks = [];
    let end = 0;
    for (const c of a.channels) {
      const s = a.samplers[c.sampler],
        t = read(s.input),
        v = read(s.output),
        k = c.target.path === "rotation" ? 4 : 3;
      if (c.target.path === "weights") continue;
      const cubic = s.interpolation === "CUBICSPLINE";
      end = Math.max(end, t[t.length - 1]);
      tracks.push({
        node: c.target.node,
        path: c.target.path[0],
        k,
        t,
        v,
        step: s.interpolation === "STEP",
        stride: cubic ? k * 3 : k,
        off: cubic ? k : 0,
        at: 0,
      });
    }
    clips[a.name] = { name: a.name, tracks, end };
  }
  const find = (n) => {
    for (let i = 0; i < 6 && n; i++) {
      if (clips[n]) return n;
      n = ELSE[n];
    }
    return clips.idle ? "idle" : Object.keys(clips)[0];
  };

  const pose = nodes.map((n) => ({
    t: new Float32Array(3),
    r: new Float32Array(4),
    s: new Float32Array(3),
    rest: n,
    g: new Matrix(),
    wt: 0,
    wr: 0,
    ws: 0,
  }));
  const order = [];
  const visit = (i) => {
    order.push(i);
    nodes[i].kids.forEach(visit);
  };
  nodes.forEach((n, i) => n.parent < 0 && visit(i));
  let layers = [],
    over = null,
    fading = [];
  const left = new Float32Array(nodes.length); // fading: gestures that make room for the next one
  // Everything above the hips; a gesture can play here while the legs keep standing on the board
  const nodeAt = (n) => nodes.findIndex((x) => x.name === n),
    below = (i) => {
      const out = [];
      const go = (j) => {
        out.push(j);
        nodes[j].kids.forEach(go);
      };
      if (i >= 0) go(i);
      return out;
    };
  const maskOf = (i) => {
      const m = new Uint8Array(nodes.length);
      for (const j of below(i)) m[j] = 1;
      return m;
    },
    masks = { body: maskOf(nodeAt("spine")), face: maskOf(nodeAt("head")) };
  const limbs = Object.fromEntries(
      [
        "hips",
        "leg.L",
        "shin.L",
        "foot.L",
        "leg.R",
        "shin.R",
        "foot.R",
        "arm.R",
        "fore.R",
        "hand.R",
        "arm.L",
        "fore.L",
        "hand.L",
        "neck",
        "head",
      ].map((n) => [n, nodeAt(n)]),
    ),
    kin = Object.fromEntries(Object.entries(limbs).map(([n, i]) => [n, below(i)]));

  function sample(layer, full, mask) {
    // left: the share of a node that no gesture above has taken yet
    for (const c of layer.clip.tracks) {
      const w = full * left[c.node];
      if (w <= 0 || (mask && !mask[c.node])) continue;
      const n = c.t.length;
      let i = c.at;
      if (i >= n - 1 || c.t[i] > layer.t) i = 0;
      while (i < n - 2 && c.t[i + 1] <= layer.t) i++;
      c.at = i;
      const j = Math.min(n - 1, i + 1),
        d = c.t[j] - c.t[i],
        u = c.step || d <= 0 ? 0 : Math.max(0, Math.min(1, (layer.t - c.t[i]) / d)),
        A = i * c.stride + c.off,
        B = j * c.stride + c.off,
        o = pose[c.node];
      if (c.path === "r") {
        const v = c.v,
          s1 = v[A] * v[B] + v[A + 1] * v[B + 1] + v[A + 2] * v[B + 2] + v[A + 3] * v[B + 3] < 0 ? -1 : 1,
          q = [0, 0, 0, 0];
        for (let k = 0; k < 4; k++) q[k] = v[A + k] * (1 - u) + v[B + k] * u * s1;
        const s2 = o.r[0] * q[0] + o.r[1] * q[1] + o.r[2] * q[2] + o.r[3] * q[3] < 0 ? -1 : 1;
        for (let k = 0; k < 4; k++) o.r[k] += q[k] * w * s2;
        o.wr += w;
      } else {
        const dst = c.path === "t" ? o.t : o.s;
        for (let k = 0; k < 3; k++) dst[k] += (c.v[A + k] * (1 - u) + c.v[B + k] * u) * w;
        if (c.path === "t") o.wt += w;
        else o.ws += w;
      }
    }
  }
  const tmpScale = new Vector3(),
    tmpTurn = new Quaternion(),
    tmpShift = new Vector3(),
    tmpLocal = new Matrix();
  function applyPose() {
    for (const o of pose) {
      o.t.fill(0);
      o.r.fill(0);
      o.s.fill(0);
      o.wt = o.wr = o.ws = 0;
    }
    left.fill(1);
    for (const o of over ? [over, ...fading] : fading) {
      sample(o, o.w, o.mask);
      for (let i = 0; i < left.length; i++) if (o.mask[i]) left[i] *= 1 - o.w;
    }
    const sum = layers.reduce((a, l) => a + l.w, 0) || 1;
    for (const l of layers) sample(l, l.w / sum);
    for (const i of order) {
      const o = pose[i],
        n = o.rest,
        rt = 1 - o.wt,
        rr = 1 - o.wr,
        rs = 1 - o.ws;
      tmpScale.set(o.s[0] + n.s[0] * rs, o.s[1] + n.s[1] * rs, o.s[2] + n.s[2] * rs);
      tmpShift.set(o.t[0] + n.t[0] * rt, o.t[1] + n.t[1] * rt, o.t[2] + n.t[2] * rt);
      tmpTurn.set(o.r[0] + n.r[0] * rr, o.r[1] + n.r[1] * rr, o.r[2] + n.r[2] * rr, o.r[3] + n.r[3] * rr);
      tmpTurn.normalize();
      Matrix.ComposeToRef(tmpScale, tmpTurn, tmpShift, tmpLocal);
      if (n.parent < 0) o.g.copyFrom(tmpLocal);
      else tmpLocal.multiplyToRef(pose[n.parent].g, o.g);
    }
    if (figure.eye) for (const o of over ? [over, ...fading] : fading) if (o.gaze) gaze(o.w);
    if (figure.crouch > 0.001) crouch();
    if (figure.grab > 0.001)
      reach("arm.R", "fore.R", "hand.R", Vector3.Lerp(pose[limbs["hand.R"]].g.getTranslation(), GRAB, figure.grab));
    joints.forEach((j, i) => {
      bones[i].getLocalMatrix().copyFrom(pose[j].g);
      bones[i].markAsDirty();
    });
  }

  // The gestures are made for a camera at CAMERA and for the hips of the first surf frame. The rest is done here: the
  // head
  // makes up for the sway of the board and follows the real camera, as far as a neck can turn.
  const CAMERA = new Vector3(Math.sin(0.384), -0.1, Math.cos(0.384)).normalize(),
    LIMIT = 0.62,
    turnOf = (m) => Quaternion.FromRotationMatrix(m.getRotationMatrix());
  let stance = null;
  function gaze(w) {
    if (w < 0.001 || limbs.neck < 0 || limbs.head < 0) return;
    const inv = Matrix.Invert(root.getWorldMatrix()),
      eye = Vector3.TransformCoordinates(figure.eye, inv).subtract(pose[limbs.head].g.getTranslation()).normalize();
    // Quaternion products apply the right factor first: undo the sway, then turn to the camera
    Quaternion.FromUnitVectorsToRef(CAMERA, eye, tmpTurn);
    const q = tmpTurn
      .multiply(stance)
      .multiply(Quaternion.Inverse(turnOf(pose[limbs.hips].g)))
      .normalize();
    if (q.w < 0) q.scaleInPlace(-1);
    const a = 2 * Math.acos(Math.min(1, q.w)),
      part = Quaternion.Slerp(Quaternion.Identity(), q, (w * (a > LIMIT ? LIMIT / a : 1)) / 2);
    // A hand at the face stays there
    const before = pose[limbs.head].g.clone(),
      hands = ["L", "R"].map((s) => {
        const h = pose[limbs["hand." + s]].g.getTranslation(),
          k = 1 - (Vector3.Distance(h, before.getTranslation()) - 0.42) / 0.16;
        return { s, h, k: Math.max(0, Math.min(1, k)) };
      });
    for (const n of ["neck", "head"]) {
      const p = pose[limbs[n]].g.getTranslation();
      Matrix.FromQuaternionToRef(part, tmpA);
      Matrix.TranslationToRef(-p.x, -p.y, -p.z, tmpB);
      tmpB.multiplyToRef(tmpA, tmpC);
      tmpC.addTranslationFromFloats(p.x, p.y, p.z);
      for (const j of kin[n]) {
        pose[j].g.multiplyToRef(tmpC, tmpA);
        pose[j].g.copyFrom(tmpA);
      }
    }
    const moved = Matrix.Invert(before).multiply(pose[limbs.head].g);
    for (const { s, h, k } of hands)
      if (k > 0)
        reach("arm." + s, "fore." + s, "hand." + s, Vector3.Lerp(h, Vector3.TransformCoordinates(h, moved), k));
  }

  // Two bones reach for a point: the first turns about its root, the second about the new elbow or knee
  const GRAB = new Vector3(0.02, 0.1, 0.22),
    tmpA = new Matrix(),
    tmpB = new Matrix(),
    tmpC = new Matrix();
  function swing(list, pivot, from, to) {
    Quaternion.FromUnitVectorsToRef(from.normalizeToNew(), to.normalizeToNew(), tmpTurn);
    Matrix.FromQuaternionToRef(tmpTurn, tmpA);
    Matrix.TranslationToRef(-pivot.x, -pivot.y, -pivot.z, tmpB);
    tmpB.multiplyToRef(tmpA, tmpC);
    tmpC.addTranslationFromFloats(pivot.x, pivot.y, pivot.z);
    for (const j of list) {
      pose[j].g.multiplyToRef(tmpC, tmpA);
      pose[j].g.copyFrom(tmpA);
    }
  }
  function reach(a, b, c, target) {
    const p = (n) => pose[limbs[n]].g.getTranslation(),
      A = p(a),
      B = p(b),
      C = p(c),
      l1 = Vector3.Distance(A, B),
      l2 = Vector3.Distance(B, C),
      dir = target.subtract(A),
      d = Math.max(Math.abs(l1 - l2) + 0.01, Math.min(l1 + l2 - 0.002, dir.length()));
    dir.normalize();
    const pole = B.subtract(A);
    pole.subtractInPlace(dir.scale(Vector3.Dot(pole, dir)));
    if (pole.length() < 1e-4) pole.set(0, 0, 1);
    pole.normalize();
    const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d),
      B2 = A.add(dir.scale(x)).add(pole.scale(Math.sqrt(Math.max(0, l1 * l1 - x * x))));
    swing(kin[a], A, B.subtract(A), B2.subtract(A));
    swing(kin[b], B2, p(c).subtract(B2), A.add(dir.scale(d)).subtract(B2));
  }
  // The body sinks, the feet stay where they are
  function crouch() {
    const feet = ["L", "R"].map((s) => pose[limbs["foot." + s]].g.clone());
    for (const j of kin.hips) pose[j].g.addAtIndex(13, -figure.crouch);
    ["L", "R"].forEach((s, i) => {
      reach("leg." + s, "shin." + s, "foot." + s, feet[i].getTranslation());
      pose[limbs["foot." + s]].g.copyFrom(feet[i]);
    });
  }

  const CENTRE = new Vector3(0, 0.95, 0),
    flipTurn = new Quaternion(),
    flipShift = new Vector3();
  const figure = {
    // flip: turns about the middle of the body, board included. crouch: how far the hips sink. grab: hand to the edge
    // of the board.
    flip: { x: 0, y: 0, z: 0 },
    crouch: 0,
    grab: 0,
    eye: null, // eye: the camera, for gestures
    root,
    clip: "idle",
    x: 0,
    y: 0,
    z: 0,
    s: 1,
    yaw: 0,
    pitch: 0,
    roll: 0,
    speed: 1,
    clips: Object.keys(clips),
    // Starts a clip with a soft cross-fade. One-shots return to `then` (default idle) by themselves.
    play(name, { fade = 0.28, then = "idle", loop, speed = 1, from = 0 } = {}) {
      const n = find(name),
        looping = loop ?? LOOPS.has(n),
        top = layers[layers.length - 1];
      figure.clip = n;
      if (top && top.clip.name === n && looping && top.loop) {
        top.speed = speed;
        return 0;
      }
      for (const l of layers) l.out = fade;
      layers.push({ clip: clips[n], t: from, w: layers.length ? 0 : 1, in: fade, loop: looping, speed, then });
      return clips[n].end;
    },
    // A gesture of the upper body over the running clip, until `to` seconds of its clip. null ends it.
    over(name, { from = 0, to, fade = 0.2, speed = 1, part = "body" } = {}) {
      if (!name) {
        if (over) over.to = 0;
        return;
      }
      const clip = clips[find(name)];
      if (over) fading.unshift(over);
      over = {
        clip,
        t: from,
        to: to ?? clip.end - 0.2,
        w: 0,
        fade,
        speed,
        mask: masks[part],
        loop: LOOPS.has(clip.name) && to == null,
      };
    },
    /**
     * A gesture to the player: it drives only the bones in its clip and keeps the eyes on the camera. Returns its
     * length, 0 if the file lacks it.
     */
    gesture(name) {
      const clip = clips[name];
      if (!clip) return 0;
      figure.over(name, { speed: 1 / figure.speed, fade: 0.16, to: clip.end - 0.16 });
      over.gaze = true;
      over.mask = clip.mask ||= clip.tracks.reduce((m, c) => ((m[c.node] = 1), m), new Uint8Array(nodes.length));
      return clip.end;
    },
    get busy() {
      return !!over;
    },
    get gesturing() {
      return over?.gaze ? over.clip.name : "";
    },
    /** A point of the figure in the world, in body units. */
    at(x, y, z) {
      return Vector3.TransformCoordinates(new Vector3(x, y, z), root.getWorldMatrix());
    },
    /** Points on the surface of everything he wears right now, in the world. Used to check that nothing covers him. */
    outline(every = 9) {
      const out = [],
        W = root.getWorldMatrix(),
        skins = joints.map((j, i) => Matrix.FromArray(ibm, i * 16).multiply(pose[j].g)),
        v = new Vector3();
      for (const m of Object.values(meshes).flat())
        if (m.isEnabled()) {
          const { positions: P, joints: J4, weights: W4 } = m.src,
            local = J4 ? null : m.computeWorldMatrix(true);
          for (let i = 0; i < P.length / 3; i += every) {
            v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
            if (!J4) {
              out.push(Vector3.TransformCoordinates(v, local));
              continue;
            }
            const a = new Vector3();
            for (let k = 0; k < 4; k++)
              if (W4[i * 4 + k] > 0)
                a.addInPlace(Vector3.TransformCoordinates(v, skins[J4[i * 4 + k]]).scale(W4[i * 4 + k]));
            out.push(Vector3.TransformCoordinates(a, W));
          }
        }
      return out;
    },
    /** Where the snout points, in the world. For tests. */
    facing() {
      return Vector3.TransformNormal(
        Vector3.TransformNormal(new Vector3(0, 0, 1), pose[limbs.head].g),
        root.getWorldMatrix(),
      ).normalize();
    },
    get riding() {
      return figure.clip === "surf" && !!meshes["gear.board"]?.[0].isEnabled();
    },
    // The shades are part of the character. "mirror" swaps their lenses for golden ones.
    setGear(name) {
      for (const m of meshes["kroko.sleeves"] || []) m.setEnabled(name !== "jacket2");
      /* hidden under the blazer */ for (const g of GEAR) show(g, g === "shades" || g === name);
      for (const m of meshes["gear.shades"] || []) if (m.lens) m.material = name === "mirror" ? mirror : m.lens;
    },
    wears: (name) => !!meshes["gear." + name]?.[0]?.isEnabled(),
    board(on) {
      show("board", on);
    },
    visible(on) {
      root.setEnabled(on);
    },
    // World position of a joint, for effects that start at the body
    joint(name) {
      const i = nodes.findIndex((n) => n.name === name);
      const v = i < 0 ? new Vector3(0, 1.2, 0) : pose[i].g.getTranslation();
      return Vector3.TransformCoordinates(v, root.getWorldMatrix());
    },
    update(dt) {
      const top = layers[layers.length - 1];
      for (const l of layers) {
        l.t += dt * l.speed * figure.speed;
        if (l.loop) l.t %= l.clip.end || 1;
        l.w = l === top ? Math.min(1, l.w + dt / Math.max(0.001, l.in)) : l.w - dt / Math.max(0.001, l.out);
      }
      layers = layers.filter((l) => l === top || l.w > 0.001);
      if (top && !top.loop && top.t >= top.clip.end - 0.24 && top.then) figure.play(top.then, { fade: 0.24 });
      if (over) {
        over.t += dt * over.speed * figure.speed;
        if (over.loop) over.t %= over.clip.end;
        const on = over.loop ? over.to !== 0 : over.t < over.to;
        over.w = on ? Math.min(1, over.w + dt / over.fade) : over.w - dt / 0.25;
        if (!on && over.w <= 0) over = null;
      }
      fading = fading.filter((o) => {
        o.t = Math.min(o.clip.end, o.t + dt * o.speed * figure.speed);
        return (o.w -= dt / 0.2) > 0;
      });
      applyPose();
      root.position.set(figure.x, figure.y, figure.z);
      root.scaling.setAll(figure.s);
      Quaternion.RotationYawPitchRollToRef(figure.yaw, figure.pitch, figure.roll, root.rotationQuaternion);
      const f = figure.flip;
      if (f.x || f.y || f.z) {
        // turn first about the length of the board, then about the vertical
        Quaternion.RotationAxisToRef(Vector3.Up(), f.y, flipTurn);
        flipTurn.multiplyInPlace(Quaternion.RotationAxis(new Vector3(0, 0, 1), f.z));
        flipTurn.multiplyInPlace(Quaternion.RotationAxis(new Vector3(1, 0, 0), f.x));
        CENTRE.rotateByQuaternionToRef(flipTurn, flipShift);
        CENTRE.subtractToRef(flipShift, flipShift);
        flipShift.scaleInPlace(figure.s).rotateByQuaternionToRef(root.rotationQuaternion, flipShift);
        root.position.addInPlace(flipShift);
        root.rotationQuaternion.multiplyInPlace(flipTurn);
      }
      root.computeWorldMatrix(true);
    },
  };
  figure.setGear(null);
  figure.board(false);
  figure.play("surf");
  figure.update(0);
  stance = turnOf(pose[limbs.hips].g);
  layers = [];
  figure.play("idle");
  figure.update(0);
  return figure;
}
