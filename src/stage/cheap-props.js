// Models of the low level: lit per vertex, one merged mesh per template, glow as additive sprites instead of a blur pass.
// The alpha of the vertex colour holds the gloss, or as a negative number the index of a neon tube.
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial.js";
import "@babylonjs/core/Shaders/ShadersInclude/bonesDeclaration.js";
import "@babylonjs/core/Shaders/ShadersInclude/bonesVertex.js";
import "@babylonjs/core/Shaders/ShadersInclude/instancesDeclaration.js";
import "@babylonjs/core/Shaders/ShadersInclude/instancesVertex.js";
import { Engine } from "@babylonjs/core/Engines/engine.js";
import { Material } from "@babylonjs/core/Materials/material.js";

export const TUBES = 12; // neon colours of one template
const GLOSS = { matte: 0, gloss: 0.5, metal: 1, glass: 0.5 };

const LIGHT = `
uniform vec3 uEye,uHemiS,uHemiG,uKeyD,uKeyC,uRimD,uRimC,uAccP,uAccC,uFogC,uEnvT,uEnvH;
uniform vec2 uFog;
uniform float uDim;
vec3 lit(vec3 p,vec3 n) {
  vec3 a=uAccP-p;
  float l=length(a);
  return min(vec3(1.),mix(uHemiG,uHemiS,n.y*.5+.5)+uKeyC*max(0.,dot(n,uKeyD))+uRimC*max(0.,dot(n,uRimD))
    +uAccC*(max(0.,dot(n,a)/l)*max(0.,1.-l*.025)));
}
vec3 env(vec3 r) {
  return mix(uEnvH*.8,uEnvT,clamp(r.y*1.4+.15,0.,1.))+vec3(.75)*smoothstep(.22,0.,abs(r.y-.55))
    *smoothstep(-.2,.3,r.z);
}
vec3 curve(vec3 c) {
  c=clamp(c,0.,1.);
  return mix(c,c*c*(3.-2.*c),.32);
}
`;

const batchShader = {
  vertexSource: `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute vec4 color;
uniform mat4 viewProjection;
uniform vec3 uTube[${TUBES}];
${LIGHT}
#include<instancesDeclaration>
varying vec3 vC;
varying float vA;
void main() {
#include<instancesVertex>
  vec4 w=finalWorld*vec4(position,1.);
  gl_Position=viewProjection*w;
  vec3 c;
  vA=1.;
  if(color.a<0.) c=uTube[int(-color.a-.5)];
  else {
    vec3 n=normalize(mat3(finalWorld)*normal),v=normalize(uEye-w.xyz);
    c=color.rgb*lit(w.xyz,n);
    float g=color.a;
#ifdef GLASS
    vA=color.a;
    g=.5;
#endif
    if(g>.1) {
      float f=1.-abs(dot(n,v));
      f=f*f*.62+.07;
      c+=env(reflect(-v,n))*(f*g)*mix(vec3(1.),color.rgb,g*g);
    }
  }
  c=curve(mix(uFogC,c,clamp((uFog.x-length(uEye-w.xyz))*uFog.y,0.,1.)));
  vec2 q=gl_Position.xy/max(gl_Position.w,.01)*.5;
  float d=clamp(dot(q,q)*2.5-.24,0.,1.);
  vC=c*((1.-.5*d*d*(3.-2.*d))*uDim);
}
`,
  fragmentSource: `
precision mediump float;
varying vec3 vC;
varying float vA;
void main() {
  gl_FragColor=vec4(vC,vA);
}
`,
};
// uMat: gloss, rim strength, unused, opacity from vertex colour
const figureShader = {
  vertexSource: `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute vec4 color;
uniform mat4 viewProjection;
uniform vec3 uEye;
#include<bonesDeclaration>
#include<instancesDeclaration>
varying vec3 vN,vP;
varying vec4 vC;
void main() {
#include<instancesVertex>
#include<bonesVertex>
  vec4 w=finalWorld*vec4(position,1.);
  vP=w.xyz;
  vN=mat3(finalWorld)*normal;
  vC=color;
  gl_Position=viewProjection*w;
}
`,
  fragmentSource: `
precision highp float;
varying vec3 vN,vP;
varying vec4 vC;
uniform vec4 uMat;
uniform vec3 uTone,uSelf,uEdge;
${LIGHT}
void main() {
  vec3 n=normalize(vN),v=normalize(uEye-vP);
  if(dot(n,v)<0.) n=-n;
  float f=1.-abs(dot(n,v)),e=f*f*f;
  vec3 b=vC.rgb*uTone,c=b*(lit(vP,n)*1.04+.04)+uSelf+uEdge*(e*uMat.y);
  vec3 h=normalize(v+uKeyD);
  float s=max(0.,dot(n,h));
  s*=s;
  s*=s;
  s*=s;
  s*=s;
  c+=(env(reflect(-v,n))*(f*f*.62+.07)+s*s*.8)*uMat.x;
  gl_FragColor=vec4(curve(c)*uDim,mix(1.,vC.a,uMat.w));
}
`,
};
const glowShader = {
  vertexSource: `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute vec2 uv;
uniform mat4 viewProjection;
uniform vec3 uTube[${TUBES}],uR,uU,uEye;
uniform vec2 uFog;
uniform float uDim;
#include<instancesDeclaration>
varying vec2 vU;
varying vec3 vC;
void main() {
#include<instancesVertex>
  vec3 c=uTube[int(normal.y+.5)];
  vec4 w=finalWorld*vec4(position,1.);
  float s=normal.x*length(finalWorld[1].xyz);
  vec3 e=uEye-w.xyz;
  float l=length(e);
  vU=uv;
  c*=c;
  vC=c*(normal.z*uDim*clamp((uFog.x-l)*uFog.y,0.,1.));
  gl_Position=viewProjection*vec4(w.xyz+(uR*uv.x+uU*uv.y)*s+e*(min(s*.6,l*.3)/l),1.);
}
`,
  fragmentSource: `
precision mediump float;
varying vec2 vU;
varying vec3 vC;
void main() {
  float a=max(0.,1.-dot(vU,vU));
  gl_FragColor=vec4(vC*(a*a),1.);
}
`,
};

/** Sprite positions along a neon part, about one per cell. */
function chain(p, most = 70) {
  for (let cell = 0.42; ; cell *= 1.35) {
    const cells = new Map(),
      P = p.positions,
      I = p.indices,
      add = (x, y, z, w) => {
        const k = Math.round(x / cell) + "," + Math.round(y / cell) + "," + Math.round(z / cell),
          c = cells.get(k) || [0, 0, 0, 0];
        c[0] += x * w;
        c[1] += y * w;
        c[2] += z * w;
        c[3] += w;
        cells.set(k, c);
      };
    for (let t = 0; t < I.length; t += 3) {
      const v = [0, 1, 2].map((k) => I[t + k] * 3),
        L = [0, 1, 2].map((k) => {
          const a = v[k],
            b = v[(k + 1) % 3];
          return Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]);
        }),
        k = L.indexOf(Math.max(...L)),
        a = v[k],
        b = v[(k + 1) % 3],
        c = v[(k + 2) % 3],
        n = Math.min(24, Math.ceil((L[k] / cell) * 2));
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n,
          mix = (j) => (P[a + j] * (1 - u) + P[b + j] * u) * 0.75 + P[c + j] * 0.25;
        add(mix(0), mix(1), mix(2), Math.max(1e-5, L[k] / n));
      }
    }
    if (cells.size <= most)
      return { cell, at: [...cells.values()].map((c) => [c[0] / c[3], c[1] / c[3], c[2] / c[3]]) };
  }
}

export function createCheapProps(core) {
  const { scene } = core,
    P = core.P,
    light = [
      "world",
      "viewProjection",
      "uEye",
      "uHemiS",
      "uHemiG",
      "uKeyD",
      "uKeyC",
      "uRimD",
      "uRimC",
      "uAccP",
      "uAccC",
      "uFogC",
      "uFog",
      "uEnvT",
      "uEnvH",
      "uDim",
      "uR",
      "uU",
    ];
  const make = (name, shader, attributes, uniforms, { defines = [], blend = 0 } = {}) => {
    const m = new ShaderMaterial(name, scene, shader, {
      attributes,
      uniforms: [...light, ...uniforms],
      defines,
      needAlphaBlending: !!blend,
      useClipPlane: false,
    });
    if (blend) {
      m.alphaMode = blend;
      m.disableDepthWrite = true;
    }
    m.backFaceCulling = false;
    mats.push(m);
    return m;
  };
  const mats = [],
    base = ["position", "normal", "color"];
  const tubeColours = (m) =>
    m.onBindObservable.add((mesh) => {
      const t = mesh.tubes,
        e = m.getEffect();
      if (!t || !e) return;
      const a = mesh.tubeRgb;
      for (let i = 0; i < t.length; i++) {
        const c = t[i].rgb;
        a[i * 3] = c[0];
        a[i * 3 + 1] = c[1];
        a[i * 3 + 2] = c[2];
      }
      e.setArray3("uTube", a);
    });
  const solid = make("low.solid", batchShader, base, ["uTube"]),
    glass = make("low.glass", batchShader, base, ["uTube"], { defines: ["GLASS"], blend: Engine.ALPHA_COMBINE }),
    glow = make("low.glow", glowShader, ["position", "normal", "uv"], ["uTube"], { blend: Engine.ALPHA_ONEONE });
  tubeColours(solid);
  tubeColours(glow);
  solid.backFaceCulling = true;
  solid.sideOrientation = Material.CounterClockWiseSideOrientation;
  // Babylon keeps one draw wrapper per material, so each combination of defines needs its own
  const figure = {};
  for (const bones of [0, 1])
    for (const clear of [0, 1]) {
      const m = (figure[bones + "" + clear] = make(
        "low.figure" + bones + clear,
        figureShader,
        base,
        ["uMat", "uTone", "uSelf", "uEdge"],
        { blend: clear && Engine.ALPHA_COMBINE },
      ));
      m.onBindObservable.add((mesh) => {
        const e = m.getEffect(),
          k = mesh.cheap;
        if (!k || !e) return;
        const t = mesh.tube?.rgb;
        e.setFloat4("uMat", ...(t ? [0, 0, 0, 0] : k.mat));
        e.setFloat3("uTone", ...(t ? [0, 0, 0] : k.tone));
        e.setFloat3("uSelf", ...(t || k.self));
        e.setFloat3("uEdge", ...k.edge);
      });
    }
  const own = (mesh, tubes) => {
    mesh.tubes = tubes;
    mesh.tubeRgb = new Float32Array(TUBES * 3);
    mesh.isVisible = false;
    return mesh;
  };
  const v3 = (o, k = 1) => ({ x: (o.r ?? o.x) * k, y: (o.g ?? o.y) * k, z: (o.b ?? o.z) * k }),
    arr = (c) => ({ x: c[0], y: c[1], z: c[2] });

  return {
    solid,
    /** tubes: one record per neon part, in the order of the parts. */
    batch(name, parts, tubes, glows = true) {
      const out = [],
        join = (list, clear) => {
          const d = { positions: [], normals: [], colors: [], indices: [] };
          for (const { p, tube } of list) {
            const n = p.positions.length / 3,
              twice = p.double && tube == null;
            for (const side of twice ? [1, -1] : [1]) {
              const at = d.positions.length / 3,
                N = p.normals;
              for (let i = 0; i < n * 3; i++) {
                d.positions.push(p.positions[i]);
                d.normals.push(N ? N[i] * side : i % 3 === 1 ? 1 : 0);
              }
              for (let i = 0; i < n; i++)
                d.colors.push(
                  p.colors[i * 4],
                  p.colors[i * 4 + 1],
                  p.colors[i * 4 + 2],
                  tube != null ? -1 - tube : clear ? p.colors[i * 4 + 3] : GLOSS[p.mat] || 0,
                );
              for (let i = 0; i < p.indices.length; i += 3) {
                const [a, b, c] = [p.indices[i] + at, p.indices[i + 1] + at, p.indices[i + 2] + at];
                if (side > 0) d.indices.push(a, b, c);
                else d.indices.push(a, c, b);
              }
            }
          }
          const m = own(core.mesh(name, d), tubes);
          m.hasVertexAlpha = false;
          m.material = clear ? glass : solid;
          m.receiveShadows = false;
          out.push(m);
        };
      let k = 0;
      const all = parts.map((p) => ({ p, tube: p.mat === "neon" ? Math.min(TUBES - 1, k++) : null })),
        hard = all.filter((o) => o.p.mat !== "glass"),
        soft = all.filter((o) => o.p.mat === "glass");
      if (hard.length) join(hard, false);
      if (soft.length) join(soft, true);
      const neon = glows ? all.filter((o) => o.tube != null) : [];
      if (neon.length) {
        const d = { positions: [], normals: [], uvs: [], indices: [] };
        for (const { p, tube } of neon) {
          const c = chain(p);
          for (const q of c.at) {
            const at = d.positions.length / 3;
            for (const u of [
              [-1, -1],
              [1, -1],
              [1, 1],
              [-1, 1],
            ]) {
              d.positions.push(...q);
              d.normals.push(c.cell * 1.6, tube, 0.11);
              d.uvs.push(...u);
            }
            d.indices.push(at, at + 1, at + 2, at, at + 2, at + 3);
          }
        }
        const m = own(core.mesh(name + ".glow", d), tubes);
        m.material = glow;
        m.alphaIndex = 5;
        out.push(m);
      }
      return out;
    },
    dress(mesh, kind) {
      const { spec, edge, tone, self, clear } = kind;
      mesh.cheap = {
        mat: [spec, edge ? 0.62 : 0, 0, clear ? 1 : 0],
        tone: tone || [1, 1, 1],
        self: self || [0, 0, 0],
        edge: edge || [0, 0, 0],
      };
      mesh.material = figure[(mesh.skeleton ? 1 : 0) + "" + (clear ? 1 : 0)];
      mesh.late = -1;
      // Uniforms are faster than 16 texture reads per vertex on this chip
      if (mesh.skeleton) mesh.skeleton.useTextureToStoreBoneMatrices = false;
      // Depth is not cleared for group 1 on this level, but the posts still have to cover the water
      if (mesh.renderingGroupId && !mesh.free) {
        mesh.free = true;
        const engine = scene.getEngine();
        mesh.onBeforeRenderObservable.add(() => {
          if (core.q.cheap) engine.setDepthBuffer(false);
        });
        mesh.onAfterRenderObservable.add(() => engine.setDepthBuffer(true));
      }
    },
    update() {
      const { hemi, key, rim } = core.lamps,
        a = core.accent,
        eye = scene.activeCamera.position,
        F = { x: scene.fogEnd, y: 1 / (scene.fogEnd - scene.fogStart) };
      const set = {
        uEye: eye,
        uHemiS: v3(hemi.diffuse, hemi.intensity),
        uHemiG: v3(hemi.groundColor, hemi.intensity),
        uKeyD: v3(key.direction, -1),
        uKeyC: v3(key.diffuse, key.intensity),
        uRimD: v3(rim.direction, -1),
        uRimC: v3(rim.diffuse, rim.intensity),
        uAccP: a.light.position,
        uAccC: { x: a.color[0] * a.power, y: a.color[1] * a.power, z: a.color[2] * a.power },
        uFogC: v3(scene.fogColor),
        uEnvT: arr(P.sky[5][1]),
        uEnvH: arr(P.sky[1][1]),
        uR: core.right,
        uU: core.up,
      };
      for (const m of mats) {
        for (const k in set) m.setVector3(k, set[k]);
        m.setVector2("uFog", F);
        m.setFloat("uDim", core.dim);
      }
    },
    freeze(on) {
      for (const m of mats) on ? m.freeze() : m.unfreeze();
    },
  };
}
