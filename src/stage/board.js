// The board that carries the HTML: a neon sign standing in the water. A shader draws tube, holders, plate and sun
// around
// the rectangle of the HTML element, asked for in every frame, so both always match, whatever moves or resizes them.
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial.js";
import { Engine } from "@babylonjs/core/Engines/engine.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { clamp, mix } from "./core.js";
import { rgb } from "./palette.js";
import { signShader } from "./shaders.js";

const MARGIN = 74,
  RUN = 1.15; // px of light around the element, seconds for one turn of the light point

export function createBoard(core) {
  const { rig } = core,
    postAt = new Float32Array(2 * 8 * 3),
    postN = new Float32Array(2 * 8 * 3),
    postIndices = [];
  for (let p = 0; p < 2; p++)
    for (const f of [
      [0, 1, 5, 4],
      [1, 3, 7, 5],
      [2, 0, 4, 6],
    ]) {
      const [a, b, c, d] = f.map((v) => v + p * 8);
      postIndices.push(a, b, c, a, c, d);
    }
  const paint = (n, hex) => {
    const c = rgb(hex),
      a = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) a.set([...c, 1], i * 4);
    return a;
  };
  const post = core.mesh("board.post", {
    positions: postAt,
    normals: postN,
    indices: postIndices,
    colors: paint(16, "#3a2f78"),
    dynamic: true,
  });
  post.material = core.material("gloss", { double: true });
  const sign = core.mesh("board.sign", {
    positions: [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0],
    indices: [0, 1, 2, 0, 2, 3],
  });
  sign.noGlow = true;
  sign.applyFog = false;
  const look = (sign.material = new ShaderMaterial("sign", core.scene, signShader, {
    attributes: signShader.attributes,
    uniforms: [
      "uArea",
      "uSize",
      "uBox",
      "uTitle",
      "uSunAt",
      "uTone",
      "uShift",
      "uMix",
      "uTime",
      "uAge",
      "uRun",
      "uBeat",
      "uOpen",
    ],
    needAlphaBlending: true,
  }));
  look.alphaMode = Engine.ALPHA_PREMULTIPLIED;
  look.disableDepthWrite = true;
  look.backFaceCulling = false;
  look.depthFunction = Engine.ALWAYS;
  // A plain dark plate in the same place keeps the glow of tubes far behind from shining through the sign
  const plateAt = new Float32Array(12),
    plate = core.mesh("board.plate", {
      positions: plateAt,
      normals: new Float32Array(12),
      indices: [0, 1, 2, 0, 2, 3],
      colors: paint(4, "#120e37"),
      dynamic: true,
    });
  plate.material = core.material("gloss", { double: true });
  plate.occluder = true;
  const meshes = [post, plate, sign];
  for (const m of meshes) {
    m.renderingGroupId = 1;
    m.isVisible = false;
    m.alwaysSelectAsActiveMesh = true;
  }
  const feet = [0, 1].map(() => core.shape("flat", 1, core.P.hue.turquoise));

  let source = null,
    seen = "",
    tone = null,
    now = rgb(core.P.hue.turquoise).slice(),
    much = 0,
    unit = 0,
    age = 9,
    run = -1,
    box = null,
    distance = 1;
  const forward = new Vector3(),
    point = new Vector3(),
    glints = [0, 1, 2].map(() => ({ x: 0, y: 0, z: 0, c: now, p: 0, size: 1, live: true }));
  core.boardGlints = glints;

  // Point of the scene behind a pixel, d away from the eye
  const at = (px, py, d, out = point) => {
    const R = core.right,
      U = core.up,
      e = rig.eye,
      t = Math.tan(rig.fov / 2),
      x = ((px / core.W) * 2 - 1 - rig.shiftX) * t * core.aspect * d,
      y = (1 - (py / core.H) * 2 - rig.shiftY) * t * d;
    return out.set(
      e.x + forward.x * d + R.x * x + U.x * y,
      e.y + forward.y * d + R.y * x + U.y * y,
      e.z + forward.z * d + R.z * x + U.z * y,
    );
  };

  /** The sun looks over the upper edge at the right, clear of the lettering. */
  function sunOf(r) {
    const R = clamp(r.width * 0.085, 30, 60),
      x = r.x + r.width * 0.86 - R * 0.3;
    // no room between the lettering and the display
    if ((r.title && r.title.right + 14 > x - R) || r.y - R < 56) return null;
    return { x, y: r.y + 3, r: R };
  }

  function place(r) {
    const R = core.right,
      U = core.up,
      H = core.H,
      t = Math.tan(rig.fov / 2),
      e = rig.eye;
    Vector3.CrossToRef(U, R, forward);
    // Distance at which the lower edge floats a little above the water
    const slope = forward.y + U.y * (1 - ((r.y + r.height) / H) * 2 - rig.shiftY) * t,
      lift = (Math.max(0.08 * r.height, 26) * 2 * t) / H,
      d = (distance = clamp(lift - slope > 0.03 ? e.y / (lift - slope) : 60, 1.5, 60));
    unit = (2 * t * d) / H;
    [0.16, 0.84].forEach((s, p) => {
      at(r.x + r.width * s, r.y + r.height, d);
      const half = 5 * unit,
        x = point.x + forward.x * half,
        y = point.y,
        z = point.z + forward.z * half;
      for (let c = 0; c < 8; c++) {
        const side = c % 2 ? half : -half,
          back = c % 4 > 1 ? 1 : 0;
        postAt.set(
          [
            x + R.x * side + forward.x * back * 2 * half,
            c < 4 ? y : -0.6,
            z + R.z * side + forward.z * back * 2 * half,
          ],
          (p * 8 + c) * 3,
        );
        postN.set(
          [-forward.x * 0.7 + R.x * Math.sign(side) * 0.7, 0.1, -forward.z * 0.7 + R.z * Math.sign(side) * 0.7],
          (p * 8 + c) * 3,
        );
      }
      feet[p].position.set(x, 0.05, z);
      feet[p].scaling.setAll(46 * unit);
      Object.assign(glints[p], { x, y: Math.max(0.1, y * 0.6), z, size: 26 * unit });
    });
    at(r.x + r.width / 2, r.y + r.height, d);
    Object.assign(glints[2], { x: point.x, y: Math.max(0.1, point.y), z: point.z, size: 60 * unit });
    post.updateVerticesData("position", postAt);
    post.updateVerticesData("normal", postN);
    [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ].forEach(([a, b], i) => {
      at(r.x + 7 + (r.width - 14) * a, r.y + 7 + (r.height - 14) * b, d);
      plateAt.set([point.x, point.y, point.z], i * 3);
    });
    plate.updateVerticesData("position", plateAt);
    const s = sunOf(r),
      k = r.title,
      c = (x, y, z, w) => ({ x, y, z, w });
    look.setVector4("uArea", c(r.x - MARGIN, r.y - MARGIN, r.x + r.width + MARGIN, r.y + r.height + MARGIN + 30));
    look.setVector2("uSize", { x: core.W, y: core.H });
    look.setVector4("uBox", c(r.x + r.width / 2, r.y + r.height / 2, r.width / 2, r.height / 2));
    look.setVector4(
      "uTitle",
      k ? c((k.x + k.right) / 2, (k.y + k.bottom) / 2, (k.right - k.x) / 2 + 11, (k.bottom - k.y) / 2) : c(0, 0, 0, 0),
    );
    look.setVector4("uSunAt", s ? c(s.x, s.y, s.r, 1) : c(0, 0, 1, 0));
  }

  return {
    /** The place of the sun in px, for the test that nothing covers Kroko. */
    get sun() {
      return box && sunOf(box);
    },
    /** The tube throws sparks, a point of light runs around it and the water below answers with a ring. */
    burst(color, power = 1) {
      if (!box) return;
      run = 0;
      const c = rgb(color),
        R = core.right,
        U = core.up,
        white = [1, 0.95, 0.85],
        n = Math.round(60 + 50 * power),
        r = box,
        L = 2 * (r.width + r.height),
        P = new Vector3();
      core.burst(n, (i) => {
        let s = Math.random() * L,
          x,
          y,
          ox = 0,
          oy = 0;
        if (s < r.width) [x, y, oy] = [r.x + s, r.y, -1];
        else if ((s -= r.width) < r.height) [x, y, ox] = [r.x + r.width, r.y + s, 1];
        else if ((s -= r.height) < r.width) [x, y, oy] = [r.x + s, r.y + r.height, 1];
        else [x, y, ox] = [r.x, r.y + s - r.width, -1];
        at(x, y, distance * 0.99, P);
        const out = (40 + Math.random() ** 2 * 260 * (0.7 + 0.3 * power)) * unit,
          side = (Math.random() - 0.5) * 120 * unit,
          up = 70 * unit,
          vx = ox * out - oy * side,
          vy = -oy * out + ox * side + up;
        return [
          P.x,
          P.y,
          P.z,
          R.x * vx + U.x * vy,
          R.y * vx + U.y * vy,
          R.z * vx + U.z * vy,
          i % 4 ? c : white,
          0.7 + Math.random() * 0.7,
          (4 + Math.random() * 5) * unit,
          260 * unit,
          0.9,
        ];
      });
      const [p, q] = glints;
      core.wave((p.x + q.x) / 2, (p.z + q.z) / 2 - 20 * unit, color, 0.55 + 0.2 * power, 420 * unit, 1.5);
    },
    set(get) {
      source = get;
      seen = "";
    },
    /** A colour with a meaning, or null for the gradient of the evening. */
    tone(c) {
      tone = c && rgb(c);
    },
    // True while the rectangle moves or the light runs. Cheap enough to be asked in every frame.
    moved() {
      const r = source && source(),
        k = r ? `${r.x},${r.y},${r.width},${r.height},${r.title?.right}` : "";
      const yes = k !== seen || run >= 0 || age < 1.4;
      seen = k;
      return yes;
    },
    update(dt, beat, pointer) {
      const r = source && source(),
        on = !!r && r.width > 40 && r.height > 20,
        calm = core.reducedMotion;
      if (on && !box) age = calm ? 9 : 0;
      box = on ? r : null;
      const low = core.q.cheap && core.cheap;
      for (const m of meshes) m.isVisible = on && (!low || m === post);
      if (!on) core.cheap?.sign.hide();
      if (!on) {
        feet[0].fx.a = feet[1].fx.a = 0;
        for (const g of glints) g.p = 0;
        return;
      }
      const f = calm ? 1 : clamp(dt * 9);
      if (tone) now = now.map((c, i) => mix(c, tone[i], much < 0.05 ? 1 : f));
      much = mix(much, tone ? 1 : 0, f);
      age += dt;
      if (run >= 0) {
        run += dt / RUN;
        if (run > 1.25 || calm) run = -1;
      }
      const main = rgb(core.P.hue.turquoise),
        warm = [1, 0.38, 0.42],
        tint = (side) => main.map((c, i) => mix(mix(c, warm[i], side), now[i], much)),
        open = r.opacity ?? 1;
      glints.forEach((g, i) => {
        g.c = tint([0.1, 0.9, 0.5][i]);
        g.p = (0.36 + 0.4 * beat) * open;
      });
      feet.forEach((o, i) => {
        o.fx.c = tint(i);
        o.fx.a = (0.3 + 0.34 * beat) * open;
      });
      core.aim();
      place(r);
      if (low) {
        low.sign.show(r, {
          sun: sunOf(r),
          tone: now,
          mix: much,
          shift: { x: (pointer?.x || 0) * 4, y: (pointer?.y || 0) * 3 },
          time: calm ? 3 : core.time,
          age,
          run,
          beat: calm ? 0 : beat,
          open,
        });
        return;
      }
      look.setVector3("uTone", new Vector3(...now));
      look.setVector2("uShift", { x: (pointer?.x || 0) * 4, y: (pointer?.y || 0) * 3 });
      look.setFloat("uMix", much);
      look.setFloat("uTime", calm ? 3 : core.time);
      look.setFloat("uAge", age);
      look.setFloat("uRun", run);
      look.setFloat("uBeat", calm ? 0 : beat);
      look.setFloat("uOpen", open);
    },
  };
}
