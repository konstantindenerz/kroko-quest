// Engine, camera rig, lights, materials, sky, water, light effects, particles and instanced props.
// Everything below is mode-agnostic; the choreography lives in index.js.
import { Engine } from "@babylonjs/core/Engines/engine.js";
import "@babylonjs/core/Engines/Extensions/engine.rawTexture.js";
import { Scene } from "@babylonjs/core/scene.js";
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera.js";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight.js";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight.js";
import { PointLight } from "@babylonjs/core/Lights/pointLight.js";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { FresnelParameters } from "@babylonjs/core/Materials/fresnelParameters.js";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial.js";
import { Material } from "@babylonjs/core/Materials/material.js";
import { RawCubeTexture } from "@babylonjs/core/Materials/Textures/rawCubeTexture.js";
import { GlowLayer } from "@babylonjs/core/Layers/glowLayer.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import "@babylonjs/core/Meshes/thinInstanceMesh.js";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData.js";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer.js";
import { ImageProcessingConfiguration } from "@babylonjs/core/Materials/imageProcessingConfiguration.js";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color.js";
import { Matrix, Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { Viewport } from "@babylonjs/core/Maths/math.viewport.js";
import { LOOKS, DEFAULT_LOOK, NEON, rgb } from "./palette.js";
import { skyShader, waterShader, fxShader, sparkShader, MAX_LIGHTS, RINGS } from "./shaders.js";
import { bufferSize, createGovernor, firstLevel, LAST, LEVELS, LOW, PACE } from "./quality.js";

const vec = (x, y, z) => new Vector3(x, y, z);
const col = (h) => Color3.FromArray(typeof h === "string" ? rgb(h) : h);
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const mix = (a, b, t) => a + (b - a) * t;
export const ease = (t) => {
  t = clamp(t);
  return t * t * (3 - 2 * t);
};

// createCheap: from cheap.js, given when a device starts on the low level
export function createCore(canvas, { reducedMotion = false, look, quality, chip = "", createCheap = null } = {}) {
  const cores = globalThis.navigator?.hardwareConcurrency;
  const coarse = matchMedia("(pointer: coarse)").matches;
  const start = clamp(quality ?? firstLevel({ chip, cores, coarse }), 0, LAST);
  const bornLow = start >= LOW && !!createCheap;
  // The live look: colours as rgb arrays, so that it can fade from one mood to another while the scene runs
  const COLORS = ["sunGlow", "waterDeep", "waterNear", "waterTint", "haze", "hemiSky", "hemiGround", "key", "rim"],
    NUMBERS = ["stars", "sunScale", "sunPower", "hemi", "keyPower", "rimPower"];
  const live = (L) => {
    const o = { sky: L.sky.map(([h, c]) => [h, rgb(c).slice()]), sun: L.sun.map((c) => rgb(c).slice()), hue: {} };
    for (const k of COLORS) o[k] = rgb(L[k]).slice();
    for (const k of NUMBERS) o[k] = L[k];
    for (const k in L.hue) o.hue[k] = rgb(L.hue[k]).slice();
    return o;
  };
  const palette = live(LOOKS[look] || LOOKS[DEFAULT_LOOK]);
  const engine = new Engine(
    canvas,
    !bornLow,
    {
      alpha: !bornLow,
      stencil: false,
      powerPreference: "high-performance",
      audioEngine: false,
      preserveDrawingBuffer: false,
      failIfMajorPerformanceCaveat: false,
    },
    false,
  );
  if (engine.version < 2 && engine.webGLVersion < 2) {
    engine.dispose();
    return null;
  }
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  scene.autoClear = false;
  scene.skipPointerMovePicking = true;
  scene.skipFrustumClipping = true;
  scene.clearColor = Color4.FromColor3(col(palette.waterDeep), 1);
  scene.fogMode = Scene.FOGMODE_LINEAR;
  scene.fogStart = 60;
  scene.fogEnd = 520;
  scene.fogColor = col(palette.haze);

  // Deeper shadows and a light vignette. Applied inside the materials, so it costs no extra pass on phones.
  const CONTRAST = 0.32,
    VIGNETTE = 0.5,
    grading = scene.imageProcessingConfiguration;
  grading.contrast = 1 + CONTRAST;
  grading.vignetteEnabled = true;
  grading.vignetteWeight = 1.6;
  grading.vignetteColor = new Color4(0.02, 0.01, 0.09, 1);
  grading.vignetteBlendMode = ImageProcessingConfiguration.VIGNETTEMODE_MULTIPLY;

  const core = {
    engine,
    scene,
    P: palette,
    reducedMotion,
    time: 0,
    dt: 0,
    W: 1,
    H: 1,
    aspect: 1,
    level: start,
    q: LEVELS[start],
    view: { x: 0, y: 0, z: 1, w: 1 },
    dim: 1,
    scroll: 0,
    flow: { x: 0, z: 0 },
    boot: reducedMotion ? 1 : 0,
  };

  // camera
  const cam = new FreeCamera("cam", vec(0, 5, 10), scene);
  cam.minZ = 0.3;
  cam.maxZ = 1200;
  cam.inputs.clear();
  const rig = (core.rig = { eye: vec(0, 5, 10), at: vec(0, 0, 0), fov: 0.9, roll: 0, shiftX: 0, shiftY: 0, shake: 0 });
  core.right = vec(1, 0, 0);
  core.up = vec(0, 1, 0);
  core.vp = Matrix.Identity();
  const proj = Matrix.Identity(),
    tmpV = vec(0, 0, 0);
  core.aim = () => {
    cam.position.copyFrom(rig.eye);
    if (rig.shake > 0.001) {
      cam.position.x += Math.sin(core.time * 47) * rig.shake * 0.12;
      cam.position.y += Math.sin(core.time * 39 + 1) * rig.shake * 0.1;
    }
    cam.upVector.set(Math.sin(rig.roll), Math.cos(rig.roll), 0);
    cam.setTarget(rig.at);
    // Off-axis projection: moves the picture inside the canvas without distorting the figure
    Matrix.PerspectiveFovRHToRef(rig.fov, core.aspect, cam.minZ, cam.maxZ, proj, true);
    proj.setRowFromFloats(2, -rig.shiftX, -rig.shiftY, proj.m[10], proj.m[11]);
    cam.freezeProjectionMatrix(proj);
    const view = cam.getViewMatrix(true),
      m = view.m;
    core.right.set(m[0], m[4], m[8]);
    core.up.set(m[1], m[5], m[9]);
    view.multiplyToRef(proj, core.vp);
  };
  // World point to CSS pixels
  core.project = (x, y, z) => {
    tmpV.set(x, y, z);
    const m = core.vp.m,
      w = x * m[3] + y * m[7] + z * m[11] + m[15];
    Vector3.TransformCoordinatesToRef(tmpV, core.vp, tmpV);
    return { x: (tmpV.x * 0.5 + 0.5) * core.W, y: (0.5 - tmpV.y * 0.5) * core.H, front: w > 0 };
  };

  // lights
  const hemi = new HemisphericLight("hemi", vec(0, 1, 0.2), scene),
    key = new DirectionalLight("key", vec(0.55, -0.75, -0.8).normalize(), scene),
    rim = new DirectionalLight("rim", vec(-0.35, -0.35, 1).normalize(), scene);
  const accent = new PointLight("accent", vec(0, 3, 3), scene);
  accent.range = 40;
  core.accent = { light: accent, color: rgb(palette.hue.turquoise), power: 0 };
  core.calm = 0;
  core.party = 0;
  core.resetLights = () => {
    hemi.diffuse = col(palette.hemiSky);
    hemi.groundColor = col(palette.hemiGround);
    hemi.specular = Color3.Black();
    hemi.intensity = palette.hemi;
    key.diffuse = col(palette.key);
    key.specular = col("#ffffff");
    key.intensity = palette.keyPower;
    rim.diffuse = col(palette.rim);
    rim.specular = col(palette.rim);
    rim.intensity = palette.rimPower;
  };
  core.resetLights();
  core.lamps = { hemi, key, rim };

  // Small reflection cube painted in code: dark sky, warm horizon, two soft boxes
  const CUBE_SIZE = 32,
    paintCube = () => {
      const cube = [],
        top = rgb(palette.sky[6][1]),
        mid = rgb(palette.sky[4][1]),
        hor = rgb(palette.sky[1][1]),
        gr = rgb(palette.waterDeep),
        neon = rgb(palette.hue.turquoise);
      const FACE = [
        (a, b) => [1, -b, -a],
        (a, b) => [-1, -b, a],
        (a, b) => [a, 1, b],
        (a, b) => [a, -1, -b],
        (a, b) => [a, -b, 1],
        (a, b) => [-a, -b, -1],
      ];
      for (const f of FACE) {
        const d = new Uint8Array(CUBE_SIZE * CUBE_SIZE * 4);
        for (let j = 0; j < CUBE_SIZE; j++)
          for (let i = 0; i < CUBE_SIZE; i++) {
            const v = f(((i + 0.5) / CUBE_SIZE) * 2 - 1, ((j + 0.5) / CUBE_SIZE) * 2 - 1),
              l = Math.hypot(...v),
              x = v[0] / l,
              y = v[1] / l,
              z = v[2] / l;
            const box = Math.exp(-(((y - 0.55) / 0.13) ** 2)) * ease((z + 0.2) * 2) * (Math.abs(x) < 0.75 ? 1 : 0.15);
            const strip = Math.exp(-(((x + 0.8) / 0.12) ** 2)) * ease((0.75 - Math.abs(y)) * 3);
            for (let k = 0; k < 3; k++) {
              let c =
                y < 0
                  ? mix(hor[k] * 0.45, gr[k], clamp(-y * 3))
                  : mix(mix(hor[k] * 0.8, mid[k] * 1.2, clamp(y * 3.5)), top[k], clamp(y * 1.4 - 0.4));
              d[(j * CUBE_SIZE + i) * 4 + k] = 255 * clamp(c + box * 0.85 + strip * neon[k] * 0.8);
            }
            d[(j * CUBE_SIZE + i) * 4 + 3] = 255;
          }
        cube.push(d);
      }
      return cube;
    };
  const env = new RawCubeTexture(
    scene,
    paintCube(),
    CUBE_SIZE,
    Engine.TEXTUREFORMAT_RGBA,
    Engine.TEXTURETYPE_UNSIGNED_BYTE,
    true,
    false,
    Engine.TEXTURE_TRILINEAR_SAMPLINGMODE,
  );

  // materials
  const SPEC = {
    matte: [0.07, 18, 0.05],
    gloss: [0.5, 90, 0.42],
    metal: [0.9, 60, 0.95],
    glass: [0.8, 120, 0.7],
    mirror: [1, 70, 1],
    skin: [0.24, 34, 0.22],
  };
  const mats = new Map(),
    kinds = new Map();
  core.material = (kind, { double = false, rim: edge } = {}) => {
    const id = kind + double + (edge || "");
    if (mats.has(id)) return mats.get(id);
    const [s, p, r] = SPEC[kind] || SPEC.matte,
      m = new StandardMaterial(id, scene);
    m.specularColor = new Color3(s, s, s);
    m.specularPower = p;
    m.maxSimultaneousLights = 4;
    m.sideOrientation = Material.CounterClockWiseSideOrientation;
    if (kind !== "matte") {
      m.reflectionTexture = env;
      m.reflectionFresnelParameters = new FresnelParameters({
        bias: kind === "metal" ? 0.55 : 0.06,
        power: 2.4,
        leftColor: new Color3(r, r, r).scale(1.6),
        rightColor: new Color3(r, r, r).scale(kind === "metal" ? 0.8 : 0.18),
      });
    }
    if (edge) {
      m.emissiveColor = col(edge).scale(0.62);
      m.emissiveFresnelParameters = new FresnelParameters({
        bias: 0.02,
        power: 3.2,
        leftColor: Color3.White(),
        rightColor: Color3.Black(),
      });
    }
    if (kind === "mirror") {
      m.diffuseColor = col("#ffb02e");
      m.emissiveColor = col("#6a3a00");
    }
    if (double) {
      m.backFaceCulling = false;
      m.twoSidedLighting = true;
    }
    kinds.set(m, {
      spec: s,
      edge: edge && rgb(edge),
      tone: kind === "mirror" ? rgb("#ffb02e") : null,
      self: kind === "mirror" ? rgb("#6a3a00") : null,
    });
    mats.set(id, m);
    return m;
  };
  // Neon tubes: every mesh owns its material so tubes can be switched one by one
  const tubes = (core.tubes = []);
  function neonMaterial(mesh, c, known) {
    if (known?.m) return known;
    const m = new StandardMaterial("neon", scene);
    m.disableLighting = true;
    m.specularColor = Color3.Black();
    m.sideOrientation = Material.CounterClockWiseSideOrientation;
    m.backFaceCulling = false;
    mesh.material = m;
    const t = known || newTube(mesh.name, c);
    mesh.tube = Object.assign(t, { mesh, m, p: -1 });
    return t;
  }
  function newTube(name, c) {
    const delay = 0.25 + ((tubes.length * 0.37) % 1) * 1.7;
    const t = { mesh: null, m: null, c, rgb: [0, 0, 0], p: -1, gain: 1, ring: false, delay, soft: false };
    tubes.push(t);
    // Tubes in one of the standard colours follow the look; rewards keep their gold
    if (!/^(chest|coin|trophy|car)/.test(name))
      for (const k in NEON) if (rgb(NEON[k]).every((v, j) => Math.abs(v - c[j]) < 0.02)) t.key = k;
    if (Math.min(...c) > 0.99) t.key = "second"; // emblem of the world
    if (t.key) t.c = palette.hue[t.key];
    return t;
  }
  core.setTubeColor = (t, c) => {
    t.c = c;
    t.p = -1;
    t.key = null;
  };
  // One tube: a dim blink, a pause, then steady. Two rises in about 0.6 s stay below three flashes per second.
  const ignite = (u) =>
    u < 0
      ? 0
      : u < 0.12
        ? (0.55 * u) / 0.12
        : u < 0.34
          ? 0.55 * (1 - (u - 0.12) / 0.22) + 0.06
          : u < 0.62
            ? 0.06 + 0.94 * ease((u - 0.34) / 0.28)
            : 1;
  function updateTubes() {
    for (const t of tubes) {
      const p = (reducedMotion ? 1 : ignite(core.bootT - t.delay)) * t.gain;
      if (Math.abs(p - t.p) < 0.004) continue;
      t.p = p;
      const k = Math.min(1.25, p);
      for (let i = 0; i < 3; i++) {
        const c = t.c[i];
        t.rgb[i] = clamp(mix(0.1 + c * 0.12, mix(c, 1, 0.1), k));
      }
      if (t.m) t.m.emissiveColor.set(...t.rgb);
    }
  }
  core.bootT = 0;

  // Bloom over the whole picture is reserved for strong devices and loaded only there
  let glow = null,
    pipeline = null,
    wantBloom = false;
  async function makeBloom() {
    wantBloom = !!core.q.bloom;
    if (pipeline && !wantBloom) {
      pipeline.dispose();
      pipeline = null;
      grading.applyByPostProcess = false;
    }
    if (!wantBloom || pipeline) return;
    const { createBloom } = await import("./bloom.js");
    if (wantBloom && !pipeline && !scene.isDisposed) pipeline = createBloom(scene, cam);
  }
  function makeGlow() {
    if (glow) {
      glow.dispose();
      glow = null;
    }
    if (!core.q.glow) return;
    glow = new GlowLayer("glow", scene, {
      mainTextureRatio: core.q.glow,
      blurKernelSize: core.q.glow > 0.35 ? 40 : 24,
      mainTextureSamples: 1,
    });
    glow.intensity = 0.7;
    glow.customEmissiveColorSelector = (mesh, sub, mat, out) => {
      const t = mesh.tube;
      if (t) {
        const k = clamp(t.p, 0, 1.3);
        out.set(t.c[0] ** 3 * k, t.c[1] ** 3 * k, t.c[2] ** 3 * k, 1); /* cubed: keeps the hue when the glow adds up */
      } else out.set(0, 0, 0, 1);
    };
    for (const m of scene.meshes) if (m.noGlow || (!core.q.occlude && !m.tube && !m.occluder)) glow.addExcludedMesh(m);
  }

  // mesh helpers
  function mesh(name, d, parent) {
    const m = new Mesh(name, scene),
      vd = new VertexData();
    vd.positions = d.positions;
    vd.indices = d.indices;
    if (d.normals) vd.normals = d.normals;
    if (d.uvs) vd.uvs = d.uvs;
    if (d.colors) vd.colors = d.colors;
    if (d.joints) {
      vd.matricesIndices = d.joints;
      vd.matricesWeights = d.weights;
    }
    vd.applyToMesh(m, !!d.dynamic);
    m.isPickable = false;
    m.alwaysSelectAsActiveMesh = true;
    m.doNotSyncBoundingInfo = true;
    m.hasVertexAlpha = d.mat === "glass";
    if (parent) m.parent = parent;
    return m;
  }
  core.mesh = mesh;
  core.neonMaterial = neonMaterial;
  const plain = (name, d) => {
    const m = mesh(name, d);
    m.noGlow = true;
    m.applyFog = false;
    return m;
  };

  // sky and water
  const skyU = ["uSky", "uGlow", "uSun", "uSunR", "uSunP", "uTime", "uDim"];
  const sky = new ShaderMaterial("sky", scene, skyShader, {
    attributes: skyShader.attributes,
    uniforms: [
      "viewProjection",
      "uEye",
      "uS1",
      "uS2",
      "uS3",
      "uStars",
      "uB1",
      "uB2",
      "uBars",
      "uBeat",
      "uGrade",
      ...skyU,
    ],
  });
  const water = new ShaderMaterial("water", scene, waterShader, {
    attributes: waterShader.attributes,
    uniforms: [
      "viewProjection",
      "uEye",
      "uR",
      "uU",
      "uDeep",
      "uNear",
      "uTint",
      "uCity",
      "uScroll",
      "uLd",
      "uLc",
      "uN",
      "uRip",
      "uRipC",
      "uBoat",
      "uWake",
      "uShal",
      "uShalC",
      "uB1",
      "uB2",
      "uGrid",
      "uBeat",
      "uGrade",
      ...skyU,
    ],
  });
  core.sun = { dir: vec(0, 0.09, -1).normalize(), r: 0.12 };
  for (const m of [sky, water]) m.backFaceCulling = false;
  sky.disableDepthWrite = true;
  water.setColor3("uCity", col("#ffb878"));
  function showLook() {
    for (const m of [sky, water]) {
      m.setArray4(
        "uSky",
        palette.sky.flatMap(([h, c]) => [...c, h]),
      );
      m.setColor3("uGlow", col(palette.sunGlow));
      m.setFloat("uSunP", palette.sunPower);
    }
    ["uS1", "uS2", "uS3"].forEach((u, i) => sky.setColor3(u, col(palette.sun[i])));
    sky.setFloat("uStars", palette.stars);
    water.setColor3("uDeep", col(palette.waterDeep));
    water.setColor3("uNear", col(palette.waterNear));
    water.setColor3("uTint", col(palette.waterTint));
    water.setColor3("uShalC", col(palette.hue.turquoise));
    for (const m of [sky, water]) {
      m.setColor3("uB1", col(palette.hue.main));
      m.setColor3("uB2", col(palette.hue.second));
    }
    cheap?.water.look();
    scene.fogColor = col(palette.haze);
    core.resetLights();
    for (const t of tubes) {
      if (t.key) t.c = palette.hue[t.key];
      t.p = -1;
    }
  }
  // Colours are changed in place: everything that points at them follows
  let fade = null,
    cheap = null;
  const blend = (a, b, t) => {
    const v = (o, x, y) => {
      for (let i = 0; i < 3; i++) o[i] = mix(x[i], y[i], t);
    };
    palette.sky.forEach((s, i) => {
      s[0] = mix(a.sky[i][0], b.sky[i][0], t);
      v(s[1], a.sky[i][1], b.sky[i][1]);
    });
    palette.sun.forEach((s, i) => v(s, a.sun[i], b.sun[i]));
    for (const k of COLORS) v(palette[k], a[k], b[k]);
    for (const k of NUMBERS) palette[k] = mix(a[k], b[k], t);
    for (const k in palette.hue) v(palette.hue[k], a.hue[k] || palette.hue[k], b.hue[k] || palette.hue[k]);
    showLook();
  };
  const snapshot = () => live({ ...palette, sky: palette.sky, hue: palette.hue });
  let wanted = "";
  core.setLook = (L, seconds = 0) => {
    const k = JSON.stringify([L.sky, L.hue]);
    if (k === wanted) return;
    wanted = k;
    const b = live(L);
    if (!seconds || reducedMotion) {
      fade = null;
      blend(b, b, 1);
      env.update(paintCube(), Engine.TEXTUREFORMAT_RGBA, Engine.TEXTURETYPE_UNSIGNED_BYTE, true);
    } else fade = { a: snapshot(), b, t: 0, dur: seconds };
  };
  function updateLook(dt) {
    if (!fade) return;
    fade.t += dt;
    const u = clamp(fade.t / fade.dur);
    blend(fade.a, fade.b, ease(u));
    if (u >= 1) {
      fade = null;
      env.update(paintCube(), Engine.TEXTUREFORMAT_RGBA, Engine.TEXTURETYPE_UNSIGNED_BYTE, true);
    }
  }
  showLook();
  const corners = [-1, 1],
    skyPositions = [],
    skyIndices = [];
  for (const x of corners) for (const y of corners) for (const z of corners) skyPositions.push(x, y, z);
  skyIndices.push(
    0,
    1,
    3,
    0,
    3,
    2,
    4,
    6,
    7,
    4,
    7,
    5,
    0,
    4,
    5,
    0,
    5,
    1,
    2,
    3,
    7,
    2,
    7,
    6,
    0,
    2,
    6,
    0,
    6,
    4,
    1,
    5,
    7,
    1,
    7,
    3,
  );
  const skyMesh = plain("sky", { positions: skyPositions, indices: skyIndices });
  skyMesh.material = sky;
  const waterMesh = plain("water", {
    positions: [-1, 0, 1, 1, 0, 1, 1, 0, -1, -1, 0, -1],
    indices: [0, 1, 2, 0, 2, 3],
  });
  waterMesh.material = water;

  core.glints = []; // [{ x, y, z, c: rgb, p: power, size }] mirrored in the water
  core.ripples = Array.from({ length: RINGS }, () => ({ x: 0, z: 0, r: 0, p: 0, c: [1, 1, 1], v: 0, fade: 1 }));
  core.shallows = []; // [{ x, z, r, p }] islands with bright shallow water, five at most
  core.bars = 0;
  core.grid = 0; // wreath of the sun and light lines on the water, both follow the beat
  core.boat = { x: 0, z: 0, dx: 0, dz: -1, wake: 0 };
  let nextRipple = 0;
  // A calm wave of light that runs outwards over the water
  core.wave = (x, z, color, power = 0.6, speed = 7, life = 1.4) => {
    Object.assign(core.ripples[nextRipple++ % RINGS], {
      x,
      z,
      r: 0.6,
      p: power,
      p0: power,
      c: rgb(color),
      v: speed,
      t: 0,
      life,
    });
  };
  const lightPositions = new Float32Array(MAX_LIGHTS * 4),
    lightColors = new Float32Array(MAX_LIGHTS * 3),
    ringPositions = new Float32Array(RINGS * 4),
    ringColors = new Float32Array(RINGS * 3),
    shallowSpots = new Float32Array(20),
    sunC = palette.sun[1];
  function updateWater() {
    const e = rig.eye;
    let n = 0;
    const put = (x, y, z, c, p, size) => {
      if (n >= core.q.lights || p < 0.01) return;
      const dx = x - e.x,
        dy = -y - e.y,
        dz = z - e.z,
        l = Math.hypot(dx, dy, dz);
      lightPositions.set([dx / l, dy / l, dz / l, clamp(size / l, 0.006, 0.2)], n * 4);
      lightColors.set([c[0] * p, c[1] * p, c[2] * p], n * 3);
      n++;
    };
    const s = core.sun;
    put(e.x + s.dir.x * 900, s.dir.y * 900 - e.y, e.z + s.dir.z * 900, sunC, 0.5 * palette.sunPower, s.r * 620);
    for (const g of core.boardGlints || []) put(g.x, g.y, g.z, g.c, g.p, g.size);
    for (const g of core.glints) put(g.x, g.y, g.z, g.c, g.p * (g.live ? 1 : core.boot), g.size || 0.6);
    core.ripples.forEach((r, i) => {
      if (r.p > 0) {
        r.t += core.dt;
        r.r += r.v * core.dt;
        r.p = r.p0 * clamp(1 - r.t / r.life) ** 1.3;
      }
      ringPositions.set([r.x, r.z, r.r, r.p], i * 4);
      ringColors.set(r.c, i * 3);
    });
    const t = reducedMotion ? 3 : core.time;
    if (core.q.cheap && cheap) {
      shallowSpots.fill(0);
      core.shallows.slice(0, 5).forEach((o, i) => shallowSpots.set([o.x, o.z, o.r, o.p ?? 1], i * 4));
      const b = core.boat;
      cheap.update({
        t,
        n,
        ld: lightPositions,
        lc: lightColors,
        rp: ringPositions,
        rc: ringColors,
        sh: shallowSpots,
        boat: { x: b.x, y: b.z, z: b.dx, w: b.dz },
        wake: b.wake,
        scroll: { x: core.flow.x, y: core.flow.z - core.scroll },
      });
      return;
    }
    for (const m of [sky, water]) {
      m.setVector3("uEye", cam.position);
      m.setVector3("uSun", s.dir);
      m.setFloat("uSunR", s.r);
      m.setFloat("uTime", t);
      m.setFloat("uDim", core.dim);
      m.setFloat("uBeat", core.beat);
      m.setVector4(
        "uGrade",
        pipeline
          ? { x: 0, y: 0, z: 0, w: 0 }
          : { x: CONTRAST, y: VIGNETTE, z: 1 / engine.getRenderWidth(), w: 1 / engine.getRenderHeight() },
      );
    }
    sky.setFloat("uBars", core.bars);
    water.setFloat("uGrid", core.grid);
    shallowSpots.fill(0);
    core.shallows.slice(0, 5).forEach((o, i) => shallowSpots.set([o.x, o.z, o.r, o.p ?? 1], i * 4));
    water.setArray4("uShal", shallowSpots);
    water.setVector3("uR", core.right);
    water.setVector3("uU", core.up);
    water.setVector2("uScroll", { x: core.flow.x, y: core.flow.z - core.scroll });
    water.setArray4("uLd", lightPositions);
    water.setArray3("uLc", lightColors);
    water.setFloat("uN", n);
    water.setArray4("uRip", ringPositions);
    water.setArray3("uRipC", ringColors);
    const b = core.boat;
    water.setVector4("uBoat", { x: b.x, y: b.z, z: b.dx, w: b.dz });
    water.setFloat("uWake", b.wake);
  }

  // additive light shapes
  const fx = new ShaderMaterial("fx", scene, fxShader, {
    attributes: fxShader.attributes,
    uniforms: ["world", "viewProjection", "uTint", "uStyle", "uShift", "uTime"],
    needAlphaBlending: true,
  });
  fx.alphaMode = Engine.ALPHA_ONEONE;
  fx.disableDepthWrite = true;
  fx.backFaceCulling = false;
  fx.onBindObservable.add((m) => {
    const f = m.fx,
      e = fx.getEffect();
    if (!f || !e) return;
    e.setFloat4("uTint", f.c[0], f.c[1], f.c[2], f.a);
    e.setFloat("uStyle", f.style);
    e.setFloat("uShift", f.shift || 0);
    e.setFloat("uTime", core.time);
  });
  const SHAPES = {
    quad: {
      positions: [-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0],
      uvs: [0, 0, 1, 0, 1, 1, 0, 1],
      indices: [0, 1, 2, 0, 2, 3],
    },
    flat: {
      positions: [-1, 0, 1, 1, 0, 1, 1, 0, -1, -1, 0, -1],
      uvs: [0, 0, 1, 0, 1, 1, 0, 1],
      indices: [0, 1, 2, 0, 2, 3],
    },
  };
  {
    const p = [],
      u = [],
      ix = [],
      n = 28;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      for (const y of [0, 1]) {
        p.push(Math.sin(a), y, Math.cos(a));
        u.push(i / n, y);
      }
      if (i < n) ix.push(i * 2, i * 2 + 2, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 1);
    }
    SHAPES.column = { positions: p, uvs: u, indices: ix };
  }
  {
    const p = [],
      u = [],
      ix = [];
    for (let i = 0; i < 34; i++) {
      const s = i % 2 ? 1 : -1,
        x = s * (3.7 + ((i * 0.618) % 1) * 5),
        y = 0.4 + ((i * 0.381) % 1) * 5.5,
        z = ((i * 0.733) % 1) * 90,
        l = 4 + ((i * 0.27) % 1) * 5,
        w = 0.03,
        b = p.length / 3;
      p.push(x, y - w, z, x, y + w, z, x, y + w, z + l, x, y - w, z + l);
      u.push(0, 0, 1, 0, 1, 1, 0, 1);
      ix.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    SHAPES.lines = { positions: p, uvs: u, indices: ix };
  }
  // Returns a mesh with .fx = { c, a, style }; it is skipped while its strength is 0
  const shapes = [];
  core.shape = (kind, style, color, a = 0) => {
    const m = plain("fx", SHAPES[kind] || kind);
    m.material = fx;
    m.fx = { c: rgb(color), a, style };
    m.isVisible = false;
    shapes.push(m);
    return m;
  };

  // particles
  const MAX = 1500,
    sparks = {
      p: new Float32Array(MAX * 12),
      n: new Float32Array(MAX * 12),
      c: new Float32Array(MAX * 16),
      a: new Float32Array(MAX * 16).fill(-99),
      u: new Float32Array(MAX * 8),
      i: [],
    };
  for (let i = 0; i < MAX; i++) {
    sparks.u.set([-1, -1, 1, -1, 1, 1, -1, 1], i * 8);
    sparks.i.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    for (let k = 0; k < 4; k++) sparks.a[i * 16 + k * 4 + 1] = 1;
  }
  const sparkMesh = plain("sparks", {
    positions: sparks.p,
    normals: sparks.n,
    colors: sparks.c,
    uvs: sparks.u,
    indices: sparks.i,
    dynamic: true,
  });
  sparkMesh.setVerticesBuffer(new VertexBuffer(engine, sparks.a, "aux", true, false, 4));
  const spark = new ShaderMaterial("spark", scene, sparkShader, {
    attributes: sparkShader.attributes,
    uniforms: ["viewProjection", "uR", "uU", "uTime", "uDrag"],
    needAlphaBlending: true,
  });
  spark.alphaMode = Engine.ALPHA_ONEONE;
  spark.disableDepthWrite = true;
  spark.backFaceCulling = false;
  spark.setFloat("uDrag", 1.5);
  sparkMesh.material = spark;
  sparkMesh.isVisible = false;
  let si2 = 0,
    sent = 0,
    sparkDirty = false,
    sparkEnd = 0;
  // drag 0..1 scales air resistance, delay in seconds
  core.spark = (x, y, z, vx, vy, vz, c, life, size, grav = 0, drag = 0, delay = 0) => {
    const i = si2++ % (core.q.maxSparks || MAX);
    for (let k = 0; k < 4; k++) {
      sparks.p.set([x, y, z], i * 12 + k * 3);
      sparks.n.set([vx, vy, vz], i * 12 + k * 3);
      sparks.c.set([c[0], c[1], c[2], drag], i * 16 + k * 4);
      sparks.a.set([core.time + delay, life, size, grav], i * 16 + k * 4);
    }
    sparkDirty = true;
    sparkEnd = Math.max(sparkEnd, core.time + delay + life);
  };
  core.burst = (n, make) => {
    n = Math.round(n * core.q.sparks * 1.9);
    for (let i = 0; i < n; i++) core.spark(...make(i, n));
  };
  function updateSparks() {
    sparkMesh.isVisible = core.time < sparkEnd;
    if (!sparkMesh.isVisible) return;
    if (sparkDirty) {
      // only the new ones travel to the graphics card
      const all = core.q.maxSparks || MAX,
        n = Math.min(all, si2 - sent),
        a = sent % all,
        parts = a + n > all ? [[0, all]] : [[a, n]];
      sent = si2;
      sparkDirty = false;
      for (const [k, d, w] of [
        ["position", sparks.p, 12],
        ["normal", sparks.n, 12],
        ["color", sparks.c, 16],
        ["aux", sparks.a, 16],
      ])
        for (const [i, c] of parts)
          sparkMesh.getVertexBuffer(k).updateDirectly(d.subarray(i * w, (i + c) * w), i * w * 4, true);
    }
    spark.setVector3("uR", core.right);
    spark.setVector3("uU", core.up);
    spark.setFloat("uTime", core.time);
  }

  // instanced props
  const batches = new Map(),
    tmpTurn = new Quaternion(),
    tmpScale = vec(1, 1, 1),
    tmpPosition = vec(0, 0, 0),
    tmpMatrix = new Matrix();
  core.addTemplate = (name, tpl) => {
    const make = (parts, id) => {
      const b = {
        name: id,
        n: 0,
        cap: 0,
        data: null,
        dirty: false,
        parts,
        fine: null,
        cheap: null,
        meshes: null,
        tubes: parts
          .filter((p) => p.mat === "neon")
          .map((p) => Object.assign(newTube(id, p.color), { ring: !!p.ring })),
      };
      dressBatch(b);
      batches.set(id, b);
      return b;
    };
    make(tpl.parts, name).kids = Object.entries(tpl.kids || {}).map(([k, v]) => {
      make(v.parts, name + "." + k);
      return { id: name + "." + k, pivot: v.pivot, kind: v.kind, axis: v.axis };
    });
  };
  // Each template has one mesh per material, or merged ones on the low level; both sets are built when first needed.
  // b.list has one entry per neon part even where only the merged mesh exists.
  function dressBatch(b) {
    const low = !!(core.q.cheap && cheap),
      town = b.name === "skyline";
    let k = 0;
    const part = (p) => {
      const m = mesh(b.name, p);
      m.isVisible = false;
      m.receiveShadows = false;
      if (p.mat === "neon") m.tube = b.tubes[k++];
      else m.material = core.material(p.mat, { double: p.double });
      return m;
    };
    // The windows of the town are switched on house by house, so they stay separate meshes
    if (town)
      b.windows ||= b.parts
        .filter((p) => p.mat === "neon")
        .map((p, i) =>
          Object.assign(part({ ...p, colors: p.colors.map((v, j) => (j % 4 === 3 ? -1 : v)) }), {
            tubes: [b.tubes[i]],
            tubeRgb: new Float32Array(3),
          }),
        );
    for (const m of b.meshes || []) m.isVisible = false;
    if (low) {
      b.cheap ||= town
        ? [
            ...cheap.props.batch(
              b.name,
              b.parts.filter((p) => p.mat !== "neon"),
              [],
              false,
            ),
            ...b.windows,
          ]
        : cheap.props.batch(b.name, b.parts, b.tubes);
      b.meshes = b.cheap;
      for (const m of b.windows || []) m.material = cheap.props.solid;
    } else {
      b.fine ||= [...b.parts.filter((p) => !town || p.mat !== "neon").map(part), ...(b.windows || [])];
      b.meshes = b.fine;
      for (const m of b.fine)
        if (m.tube) {
          if (m.tube.m) m.material = m.tube.m;
          else neonMaterial(m, m.tube.c, m.tube);
        }
    }
    b.list = b.fine || b.windows || b.tubes.map((tube) => ({ name: b.name, tube }));
    if (b.cap) for (const m of b.meshes) m.thinInstanceSetBuffer("matrix", b.data, 16, false);
    b.dirty = true;
  }
  const slot = (b, i) => {
    if (i >= b.cap) {
      const cap = Math.max(core.q.cheap ? 16 : 4, b.cap * 2, i + 1),
        d = new Float32Array(cap * 16);
      if (b.data) d.set(b.data);
      b.data = d;
      b.cap = cap;
      for (const m of b.meshes) m.thinInstanceSetBuffer("matrix", d, 16, false);
    }
    b.dirty = true;
  };
  const compose = (o) => {
    tmpScale.set(o.s * (o.sx || 1), o.s * (o.sy || 1), o.s);
    Quaternion.RotationYawPitchRollToRef(o.ry || 0, o.rx || 0, o.rz || 0, tmpTurn);
    tmpPosition.set(o.x, o.y, o.z);
    Matrix.ComposeToRef(tmpScale, tmpTurn, tmpPosition, tmpMatrix);
    return tmpMatrix;
  };
  const GEARS = { pinion: -12 / 7 }; // a small wheel of 7 teeth driven by one of 12
  const props = (core.props = {
    has: (n) => batches.has(n),
    meshes: (n) => batches.get(n).list,
    clear() {
      for (const b of batches.values()) {
        b.n = 0;
        b.dirty = true;
      }
    },
    // o: { x, y, z, s, rx, ry, rz }; the returned object can be changed and passed to set()
    put(name, o) {
      const b = batches.get(name);
      o.s ??= 1;
      o.x ??= 0;
      o.y ??= 0;
      o.z ??= 0;
      o.b = b;
      o.i = b.n++;
      slot(b, o.i);
      compose(o).copyToArray(b.data, o.i * 16);
      return o;
    },
    set(o) {
      compose(o).copyToArray(o.b.data, o.i * 16);
      o.b.dirty = true;
    },
    // Turns the child parts (chest lid, wheels) of a prop around the x axis through their pivots
    turn(o, angle) {
      for (const k of o.b.kids) {
        const b = batches.get(k.id);
        b.n = Math.max(b.n, o.i + 1);
        slot(b, o.i);
        const M = Matrix.RotationX(angle);
        M.setTranslationFromFloats(...k.pivot);
        M.multiply(compose(o)).copyToArray(b.data, o.i * 16);
      }
    },
    // Moving parts of an island: spin turns slowly, swing sways, bob moves up and down. t = 0 is the pose of the model.
    live(o, t) {
      // on top of the pose the part has in the model
      o.b.kids.forEach((k, j) => {
        const b = batches.get(k.id);
        b.n = Math.max(b.n, o.i + 1);
        slot(b, o.i);
        const M =
          k.kind === "bob"
            ? Matrix.Translation(0, Math.sin(t * 1.3 + j) * 0.08, 0)
            : Matrix.RotationAxis(
                k.axis,
                k.kind === "spin" ? t * 0.45 * (GEARS[k.id.split(".").pop()] || 1) : Math.sin(t * 1.1 + j) * 0.16,
              );
        M.addTranslationFromFloats(...k.pivot);
        M.multiply(compose(o)).copyToArray(b.data, o.i * 16);
      });
    },
    flush() {
      for (const b of batches.values())
        if (b.dirty) {
          b.dirty = false;
          for (const m of b.meshes) {
            m.isVisible = b.n > 0;
            if (b.n) {
              m.thinInstanceCount = b.n;
              m.thinInstanceBufferUpdated("matrix");
            }
          }
        }
    },
  });

  // size and quality
  const governor = createGovernor(start);
  let frames = 0,
    spent = 0,
    size = null,
    share = 1,
    dressedOnce = false;
  core.fps = 60;
  const dressed = new Map(); // mesh -> its original material
  function applyScale() {
    const b = bufferSize(core.level, core.W, core.H, globalThis.devicePixelRatio || 1);
    size = b;
    engine.setHardwareScalingLevel(1 / b.scale);
    engine.resize();
    share = 0;
    core.hurry("");
  }
  // Fewer pixels for fast movement ("ride", "fly" or ""). Reallocating the buffer would cause a visible pause, so only its
  // upper left part is drawn and CSS stretches it over the window.
  core.hurry = (kind) => {
    const k = kind ? size[kind] : 1;
    if (k === share) return;
    share = k;
    const W = engine.getRenderWidth(),
      H = engine.getRenderHeight(),
      w = Math.round(W * k),
      h = Math.round(H * k);
    cam.viewport = new Viewport(0, 1 - h / H, w / W, h / H);
    canvas.style.transformOrigin = "0 0";
    canvas.style.transform = k < 1 ? `scale(${W / w}, ${H / h})` : "";
    core.view = { x: 0, y: H - h, z: 1 / w, w: 1 / h };
  };
  /** Swaps the materials of single meshes (Kroko, the posts of the board). */
  core.dress = () => {
    const low = !!(core.q.cheap && cheap);
    if (!low && !dressed.size) return;
    for (const m of scene.meshes) {
      if (m.tubes) continue;
      const now = m.material,
        kind = m.tube && now === m.tube.m ? {} : kinds.get(now);
      if (low && kind) {
        dressed.set(m, now);
        cheap.props.dress(m, { ...kind, clear: m.hasVertexAlpha });
      } else if (!low && dressed.has(m)) {
        m.material = dressed.get(m);
        m.late = 0;
        dressed.delete(m);
      }
    }
  };
  function setLevel(l) {
    const was = core.q.cheap && cheap;
    core.level = clamp(l, 0, LAST);
    core.q = LEVELS[core.level];
    governor.set(core.level);
    const low = !!core.q.cheap;
    document.body.dataset.tier = core.q.tier;
    if (low && !cheap && createCheap) {
      cheap = core.cheap = createCheap(core, plain);
      cheap.water.look();
    }
    if (low !== !!was || !dressedOnce) {
      dressedOnce = true;
      cheap?.on(low);
      skyMesh.isVisible = waterMesh.isVisible = !low;
      for (const b of batches.values()) dressBatch(b);
      core.dress();
    }
    for (const s of sparkMesh.subMeshes) s.indexCount = (core.q.maxSparks || MAX) * 6;
    applyScale();
    makeGlow();
    makeBloom();
  }
  core.setQuality = async (l) => {
    if (clamp(l, 0, LAST) >= LOW && !createCheap) {
      ({ createCheap } = await import("./cheap.js"));
      if (scene.isDisposed) return;
    }
    setLevel(l);
  };
  core.resize = () => {
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    const changed = w !== core.W || h !== core.H;
    core.W = w;
    core.H = h;
    core.aspect = w / h;
    // A window is slower than full screen on the small chip, so a new size gets another chance
    if (changed && quality == null && start === LOW && core.level > LOW) setLevel(LOW);
    else applyScale();
  };
  core.pace = (calm, typing) => (core.q.cheap && typing ? PACE.typing : calm || core.q.cheap ? PACE.half : PACE.full);
  core.watchFps = (dt) => {
    frames++;
    spent += dt;
    if (spent < 1) return;
    core.fps = frames / spent;
    frames = spent = 0;
    if (quality != null) return;
    const l = governor.sample(core.fps);
    if (l !== core.level) core.setQuality(l);
  };
  core.skipFpsWindow = () => {
    frames = spent = 0;
    governor.pause();
  };

  core.render = (dt) => {
    core.dt = dt;
    core.time += dt;
    core.bootT += dt;
    core.boot = reducedMotion ? 1 : ease(core.bootT / 2);
    core.phase = core.clock?.() ?? core.time / 0.6;
    core.beat = reducedMotion ? 0.3 : (1 - (core.phase % 1)) ** 2.2;
    updateLook(dt);
    core.aim();
    updateTubes();
    updateWater();
    updateSparks();
    accent.diffuse.set(...core.accent.color);
    accent.specular.copyFrom(accent.diffuse);
    accent.intensity = core.accent.power;
    for (const m of shapes) m.isVisible = m.fx.a > 0.003 && (!m.fx.optional || core.q.beams);
    props.flush();
    const dc = engine._drawCalls,
      before = dc ? dc.current : 0;
    scene.render(false);
    core.drawCalls = dc ? dc.current - before : 0;
  };
  core.ready = () => {
    core.resize();
    setLevel(start);
  };
  /** Draws everything once, so that no shader is compiled in the middle of a flight. */
  core.warm = async () => {
    if (!core.q.cheap || !cheap) return;
    const batchesOn = [...batches.values()],
      seen = scene.meshes.map((m) => [m, m.isVisible, m.isEnabled(false)]);
    for (const b of batchesOn) if (!b.cap) slot(b, 0);
    core.aim();
    updateTubes();
    updateWater();
    for (const [m] of seen) {
      m.setEnabled(true);
      m.isVisible = m !== skyMesh && m !== waterMesh;
      if (m.tubes) m.thinInstanceCount = 1;
    }
    for (let i = 0; i < 60; i++) {
      scene.render(false);
      if (scene.meshes.every((m) => !m.isVisible || m.material?.isReady?.(m, !!m.hasThinInstances))) break;
      await new Promise((r) => setTimeout(r, 30));
    }
    scene.render(false);
    for (const [m, v, e] of seen) {
      m.isVisible = v;
      m.setEnabled(e);
    }
    for (const b of batchesOn) b.dirty = true;
    cheap.props.freeze(true);
  };
  if (bornLow) {
    cheap = core.cheap = createCheap(core, plain);
    cheap.water.look();
  }
  core.dispose = () => {
    glow && glow.dispose();
    scene.dispose();
    engine.dispose();
  };
  return core;
}
