// Sky and water of the low level: waves, grid and sky colours come from small textures, everything local is a small mesh.
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial.js";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture.js";
import { Texture } from "@babylonjs/core/Materials/Textures/texture.js";
import { Engine } from "@babylonjs/core/Engines/engine.js";
import { MAX_LIGHTS, RINGS } from "./shaders.js";

const SW = 24,
  SH = 96,
  SHALLOWS = 5,
  SLOTS = SHALLOWS + RINGS + 1 + MAX_LIGHTS;
const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Contrast and vignette as in core.js. uView: lower left corner and 1 / size of the picture, in pixels
const GRADE = `
uniform vec4 uView;
uniform float uDim;
vec3 grade(vec3 c) {
  c=clamp(c,0.,1.);
  c=mix(c,c*c*(3.-2.*c),.32);
  vec2 p=(gl_FragCoord.xy-uView.xy)*uView.zw-.5;
  float d=clamp(dot(p,p)*2.5-.24,0.,1.);
  return c*((1.-.5*d*d*(3.-2.*d))*uDim);
}
`;
const SKY = `
uniform sampler2D uSkyT;
uniform vec3 uGlow,uSun;
uniform float uSunR,uSunP;
vec3 skyAt(float h,float s) {
  return texture2D(uSkyT,vec2(s*.5+.5,sqrt(h))).rgb;
}
vec3 glowAt(vec3 d) {
  vec3 o=d-uSun;
  float q=dot(o,o)/(uSunR*uSunR);
  return uGlow*(uSunP*(.29/(1.+.25*q*q)+.045/(1.+.08*q)));
}
`;

const skyShader = {
  vertexSource: `
precision highp float;
attribute vec3 position;
uniform mat4 viewProjection;
uniform vec3 uEye;
varying vec3 vD;
void main() {
  vD=position;
  vec4 p=viewProjection*vec4(position*500.+uEye,1.);
  gl_Position=vec4(p.xy,p.w*.99999,p.w);
}
`,
  fragmentSource: `
precision highp float;
varying vec3 vD;
${SKY}
${GRADE}
void main() {
  vec3 d=normalize(vD);
  float s=dot(d.xz,uSun.xz)*inversesqrt(dot(d.xz,d.xz)*dot(uSun.xz,uSun.xz)+1e-6);
  gl_FragColor=vec4(grade(skyAt(max(d.y,0.),s)+glowAt(d)),1.);
}
`,
};
// uBig: size of the square in radii
const sunShader = {
  vertexSource: `
precision highp float;
attribute vec3 position;
uniform mat4 viewProjection;
uniform vec3 uEye,uSun;
uniform float uSunR,uBig;
varying vec2 vS;
void main() {
  vec3 r=normalize(cross(uSun,vec3(0.,1.,0.))),u=cross(r,uSun);
  vS=position.xy*uBig;
  vec4 p=viewProjection*vec4(uEye+(uSun+(r*vS.x+u*vS.y)*uSunR)*490.,1.);
  gl_Position=vec4(p.xy,p.w*.99998,p.w);
}
`,
  fragmentSource: `
precision highp float;
varying vec2 vS;
uniform vec3 uS1,uS2,uS3,uB1,uB2;
uniform float uSunP,uBars,uBeat,uTime;
${GRADE}
void main() {
  vec2 s=vS;
  float l=length(s),w=fwidth(s.x)*1.2;
  vec3 c;
  float a;
  if(l<1.+w) {
    float k=(.32-s.y)*4.6,f=fract(k),gap=clamp(.12+(.32-s.y)*.36,0.,.62),q=w*5.;
    a=smoothstep(1.+w,1.-w,l)*uSunP*(s.y>.32?1.:1.-smoothstep(1.-gap-q,1.-gap+q,f)*(1.-smoothstep(1.-q,1.,f)));
    c=mix(uS3,mix(uS2,uS1,smoothstep(-.1,.85,s.y)),smoothstep(-1.05,.05,s.y))*(1.+.12*uBeat);
  }
  else {
    if(uBars<.01) discard;
    float n=atan(s.x,s.y)*15.,id=abs(floor(n)+.5),f=abs(fract(n)-.5),h=.5+.5*sin(id*1.9+uTime*1.1)*sin(id
      *.71-uTime*.8);
    h=uBars*(.12+.62*h*h)*(.7+.55*uBeat);
    float r=l-1.09;
    a=smoothstep(-w,w,r)*smoothstep(h+w,h-w,r)*smoothstep(.39,.29,f)*.92*min(1.,uBars*2.);
    c=mix(uB1,uB2,clamp(r/.62,0.,1.));
  }
  gl_FragColor=vec4(grade(c)*a,a);
}
`,
};
const starShader = {
  vertexSource: `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute vec2 uv;
uniform mat4 viewProjection;
uniform vec3 uEye,uR,uU;
uniform float uTime,uStars,uDim;
varying vec2 vU;
varying float vA;
void main() {
  vU=uv;
  vA=uStars*uDim*normal.y*(.7+.3*sin(uTime*normal.z+normal.x*9000.));
  vec4 p=viewProjection*vec4(uEye+(position+(uR*uv.x+uU*uv.y)*normal.x)*480.,1.);
  gl_Position=vec4(p.xy,p.w*.99997,p.w);
}
`,
  fragmentSource: `
precision mediump float;
varying vec2 vU;
varying float vA;
void main() {
  float a=max(0.,1.-dot(vU,vU));
  gl_FragColor=vec4(vec3(.8,.88,1.)*(a*a*vA),1.);
}
`,
};
const waterShader = {
  vertexSource: `
precision highp float;
attribute vec3 position;
uniform mat4 viewProjection;
uniform vec3 uEye;
uniform vec2 uScroll;
uniform float uTime;
varying vec3 vP;
varying vec2 vA,vB,vG;
void main() {
  vec2 o=position.xz*900.,b=uEye.xz+uScroll;
  vP=vec3(o.x+uEye.x,0.,o.y+uEye.z);
  vA=o/64.+fract(b/64.+vec2(.004,.017)*uTime);
  vB=o/23.+fract(b/23.+vec2(-.021,.034)*uTime);
  vG=o/vec2(3.6,5.2)+fract(b/vec2(3.6,5.2));
  gl_Position=viewProjection*vec4(vP,1.);
}
`,
  fragmentSource: `
precision highp float;
varying vec3 vP;
varying vec2 vA,vB,vG;
uniform sampler2D uWave,uMap;
uniform vec3 uEye,uR,uU,uDeep,uNear,uTint,uLane,uLaneC,uB1,uB2;
uniform float uGrid,uBeat;
${SKY}
${GRADE}
void main() {
  vec3 e=vP-uEye;
  float i=inversesqrt(dot(e,e)),near=i/(i+.03);
  vec3 v=e*i;
  vec4 a=texture2D(uWave,vA,-1.2),b=texture2D(uWave,vB,-1.2);
  vec2 g=((a.xy-.5)*.44+(b.zw-.5)*.9*near)*mix(.4,1.,near);
  float d=min(v.y-dot(g,v.xz),0.),f=1.+d;
  f=.06+.86*f*f*f;
  vec3 r=vec3(v.x+2.*d*g.x,abs(v.y-2.*d)+.015+.22*near*near,v.z+2.*d*g.y);
  float s=dot(r.xz,uSun.xz)*inversesqrt(dot(r.xz,r.xz)*dot(uSun.xz,uSun.xz));
  vec3 c=mix(uDeep,uNear,min(1.,near*1.3))+uTint*((.16+.9*max(g.x+g.y,0.))*near);
  c=mix(c,(skyAt(r.y,s)+glowAt(r))*.9,f);
  vec3 l=v-uLane;
  float x=(dot(l,uR)+g.x*.22)*11.,y=max(0.,1.-abs(dot(l,uU)+g.y*.2)*2.1);
  x=1./(1.+x*x);
  c+=uLaneC*(x*x*y*y*(.35+3.*b.x*a.y));
  if(uGrid>.01) {
    vec2 m=texture2D(uMap,vG+g*vec2(.10,.07),-1.).rg;
    float k=i/(i+.012);
    c+=(uB1*m.x+mix(uB1,uB2,.65)*m.y)*(uGrid*(.5+.5*uBeat)*k*1.25);
  }
  c=mix(c,skyAt(.012,s),clamp((1./i-70.)*.0029,0.,.7));
  gl_FragColor=vec4(grade(c),1.);
}
`,
};
// One square per thing on the water. position.z is its index: shallows, rings, wake, lamps
const A = SHALLOWS,
  B = A + RINGS,
  C = B + 1;
const decalShader = {
  vertexSource: `
precision highp float;
attribute vec3 position;
uniform mat4 viewProjection;
uniform vec3 uEye,uR,uU,uShalC;
uniform vec4 uShal[${SHALLOWS}],uRip[${RINGS}],uBoat,uLd[${MAX_LIGHTS}];
uniform vec3 uRipC[${RINGS}],uLc[${MAX_LIGHTS}];
uniform float uWake,uN;
varying vec2 vU,vS;
varying vec3 vC,vD;
varying float vT;
void main() {
  float k=position.z;
  vec2 o=position.xy;
  vec3 P=vec3(0.);
  vT=0.;
  vC=vec3(0.);
  vD=vec3(0.,-1.,0.);
  vU=o;
  vS=vec2(1.);
  gl_Position=vec4(2.,2.,2.,1.);
  if(k<${A - 0.5}) {
    vec4 s=uShal[int(k+.5)];
    if(s.w<.01) return;
    vU=o*s.z*1.95;
    vS=vec2(s.z,k*.37);
    vC=uShalC*s.w;
    P=vec3(s.x+vU.x,0.,s.y+vU.y);
    vD.x=s.w;
  }
  else if(k<${B - 0.5}) {
    int i=int(k-${A - 0.5});
    vec4 s=uRip[i];
    if(s.w<.003) return;
    float w=.5+s.z*.1;
    vU=o*(s.z+w*1.3);
    vS=vec2(s.z,1./w);
    vC=uRipC[i]*s.w;
    vT=1.;
    P=vec3(s.x+vU.x,0.,s.y+vU.y);
  }
  else if(k<${C - 0.5}) {
    if(uWake<.01) return;
    float u=o.y*13.7+12.3,m=max(u,0.);
    vU=vec2(o.x*(1.4+m*.24),u);
    vC=vec3(.5,.9,1.)*uWake*.5;
    vT=2.;
    P=vec3(uBoat.x-uBoat.z*u-uBoat.w*vU.x,0.,uBoat.y-uBoat.w*u+uBoat.z*vU.x);
    vD=P;
  }
  else {
    int i=int(k-${C - 0.5});
    if(float(i)>=uN) return;
    vec4 s=uLd[i];
    float h=s.w*2.2+.035;
    vU=o*vec2(2.2,3.);
    vS=vec2(1./s.w,1./h);
    vC=uLc[i];
    vT=3.;
    vD=s.xyz+uR*(vU.x*s.w)+uU*(vU.y*h);
    vec4 c=viewProjection*vec4(vD,0.),e=viewProjection*vec4(uEye,1.);
    gl_Position=vec4(c.xy,c.z-e.z*vD.y/uEye.y-.00003*c.w,c.w);
    return;
  }
  gl_Position=viewProjection*vec4(P,1.);
  gl_Position.z-=.00003*gl_Position.w;
}
`,
  fragmentSource: `
precision highp float;
varying vec2 vU,vS;
varying vec3 vC,vD;
varying float vT;
uniform sampler2D uWave,uMap;
uniform vec3 uEye;
uniform vec2 uScroll;
uniform float uTime,uDim;
float hump(float x) {
  x=max(0.,1.-x*x);
  return x*x;
}
void main() {
  vec4 o=vec4(0.);
  if(vT<.5) {
    float m=smoothstep(1.95,.95,length(vU)/vS.x);
    vec2 p=vU/(vS.x*1.5)+vS.y;
    float a=texture2D(uMap,p+vec2(.021,.013)*uTime).b,b=texture2D(uMap,p.yx*.83-vec2(.017,.024)*uTime).b;
    o=vec4(vC*(m*(.30+1.7*min(a,b)+.18*(a+b))),m*.5*vD.x);
  }
  else if(vT<1.5) {
    float d=(length(vU)-vS.x)*vS.y;
    o.rgb=vC*(hump(d*1.25)+.3*hump((d+1.5)*1.25)+(d<0.?.14/(1.+d*d*.6):0.));
  }
  else if(vT<2.5) {
    float u=vU.y,m=max(u,0.),l=abs(vU.x),r=(l-.32-m*.17)/(.55+m*.07);
    vec4 n=texture2D(uWave,(vD.xz+uScroll)*.11+uTime*.02);
    o.rgb=vC*((hump(r*.7)*.8+hump(l*1.1)*.5*smoothstep(9.,0.,u))*smoothstep(26.,0.,u)*smoothstep(-1.4,1.2,
      u)*(.25+3.*n.z*n.y));
  }
  else {
    float t=uEye.y/max(-vD.y,.004);
    vec4 n=texture2D(uWave,(uEye.xz+vD.xz*t+uScroll)*.043+uTime*.03);
    float x=vU.x+(n.z-.5)*.16*vS.x,y=max(0.,1.-abs(vU.y*.34+(n.w-.5)*.09*vS.y));
    // The waves can push a narrow light past the edge of its square
    vec2 e=smoothstep(vec2(2.2,3.),vec2(1.3,1.9),abs(vU));
    o.rgb=vC*(hump(x*.5)*y*y*(.2+1.1*n.w)*e.x*e.y);
  }
  gl_FragColor=o*uDim;
}
`,
};

/** Wave slopes, rg long and ba short ones, tileable. */
function paintWaves(n) {
  const d = new Uint8Array(n * n * 4),
    TAU = Math.PI * 2,
    long = [
      [2, 5, 0.1, 0],
      [-7, 5, 0.075, 1.3],
      [1, 8, 0.05, 2.1],
      [4, 3, 0.05, 4],
    ],
    short = [
      [7, -2, 0.12, 0.4],
      [1, 10, 0.17, 1.9],
      [-3, 7, 0.12, 3.3],
      [4, 13, 0.08, 5.1],
    ];
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const at = (list, scale) => {
        let x = 0,
          y = 0;
        for (const [a, b, p, o] of list) {
          const l = Math.hypot(a, b),
            k = Math.cos(((a * i + b * j) / n) * TAU + o + 0.9 * Math.sin(((j - i) / n) * TAU + o)) * p;
          x += (a / l) * k;
          y += (b / l) * k;
        }
        return [x * scale, y * scale];
      };
      const [a, b] = at(long, 1 / 0.44),
        [c, e] = at(short, 1 / 0.9);
      [a, b, c, e].forEach((v, k) => {
        d[(j * n + i) * 4 + k] = 127.5 + 255 * Math.max(-0.5, Math.min(0.5, v));
      });
    }
  return d;
}
/** Grid lines in r and g, caustics in b. */
function paintMap(n) {
  const d = new Uint8Array(n * n * 4),
    line = (f) => 1 - smooth(0.007, 0.019, f) + Math.exp(-f * 15) * 0.2;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const u = i / n,
        v = j / n,
        px = u * 6.2832 - 250,
        py = v * 6.2832 - 250;
      let x = px,
        y = py,
        c = 1;
      for (let k = 0; k < 3; k++) {
        const a = 2.3 * (1 - 3.5 / (k + 1)),
          nx = px + Math.cos(a - x) + Math.sin(a + y),
          ny = py + Math.sin(a - y) + Math.cos(a + x);
        x = nx;
        y = ny;
        c += 1 / Math.hypot(px / (Math.sin(x + a) / 0.005), py / (Math.cos(y + a) / 0.005));
      }
      d.set(
        [
          255 * Math.min(1, line(Math.min(u, 1 - u))),
          255 * Math.min(1, line(Math.min(v, 1 - v))),
          255 * Math.min(1, Math.abs(1.17 - (c / 3) ** 1.4) ** 8),
          255,
        ],
        (j * n + i) * 4,
      );
    }
  return d;
}

export function createCheapWater(core, plain) {
  const { scene } = core,
    P = core.P,
    all = [
      "viewProjection",
      "uEye",
      "uSun",
      "uSunR",
      "uSunP",
      "uGlow",
      "uTime",
      "uDim",
      "uView",
      "uBeat",
      "uR",
      "uU",
      "uScroll",
    ];
  const tex = (d, w, h, wrap, mips) => {
    const t = new RawTexture(d, w, h, Engine.TEXTUREFORMAT_RGBA, scene, mips, false, Texture.BILINEAR_SAMPLINGMODE);
    t.wrapU = t.wrapV = wrap ? Texture.WRAP_ADDRESSMODE : Texture.CLAMP_ADDRESSMODE;
    return t;
  };
  const sky8 = new Uint8Array(SW * SH * 4).fill(255),
    skyT = tex(sky8, SW, SH, false, false),
    waveT = tex(paintWaves(128), 128, 128, true, true),
    mapT = tex(paintMap(256), 256, 256, true, true);
  const make = (name, shader, attributes, uniforms, textures = {}, blend = 0) => {
    const m = new ShaderMaterial(name, scene, shader, {
      attributes,
      uniforms: [...all, ...uniforms],
      samplers: Object.keys(textures),
      needAlphaBlending: !!blend,
      useClipPlane: false,
    });
    for (const [k, t] of Object.entries(textures)) m.setTexture(k, t);
    m.backFaceCulling = false;
    if (blend) {
      m.alphaMode = blend;
      m.disableDepthWrite = true;
    }
    return m;
  };
  const sky = make("low.sky", skyShader, ["position"], [], { uSkyT: skyT }),
    sun = make(
      "low.sun",
      sunShader,
      ["position"],
      ["uBig", "uS1", "uS2", "uS3", "uB1", "uB2", "uBars"],
      {},
      Engine.ALPHA_PREMULTIPLIED,
    ),
    stars = make("low.stars", starShader, ["position", "normal", "uv"], ["uStars"], {}, Engine.ALPHA_ONEONE);
  const water = make(
      "low.water",
      waterShader,
      ["position"],
      ["uDeep", "uNear", "uTint", "uLane", "uLaneC", "uB1", "uB2", "uGrid"],
      { uSkyT: skyT, uWave: waveT, uMap: mapT },
    ),
    decals = make(
      "low.decals",
      decalShader,
      ["position"],
      ["uShal", "uShalC", "uRip", "uRipC", "uBoat", "uWake", "uLd", "uLc", "uN"],
      { uWave: waveT, uMap: mapT },
      Engine.ALPHA_PREMULTIPLIED,
    );
  sky.disableDepthWrite = true;
  const mats = [sky, sun, stars, water, decals];

  const square = (k = 0) => [-1, -1, k, 1, -1, k, 1, 1, k, -1, 1, k],
    quads = (n) => Array.from({ length: n }, (_, i) => [0, 1, 2, 0, 2, 3].map((v) => v + i * 4)).flat(),
    low = -0.03;
  // late: drawn after everything that hides it
  const skyM = plain("low.sky", {
    positions: [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].flatMap(([x, z]) => [x, low, z, x, 1, z]),
    indices: [0, 1, 3, 0, 3, 2, 2, 3, 5, 2, 5, 4, 4, 5, 7, 4, 7, 6, 6, 7, 1, 6, 1, 0, 1, 3, 5, 1, 5, 7],
  });
  skyM.material = sky;
  skyM.late = 8;
  const waterM = plain("low.water", {
    positions: [-1, 0, 1, 1, 0, 1, 1, 0, -1, -1, 0, -1],
    indices: [0, 1, 2, 0, 2, 3],
  });
  waterM.material = water;
  waterM.late = 9;
  const sunM = plain("low.sun", { positions: square(), indices: quads(1) });
  sunM.material = sun;
  sunM.alphaIndex = -3;
  const decalM = plain("low.decals", {
    positions: Array.from({ length: SLOTS }, (_, k) => square(k)).flat(),
    indices: quads(SLOTS),
  });
  decalM.material = decals;
  decalM.alphaIndex = -1;
  const N = 420,
    sp = [],
    sn = [],
    su = [];
  for (let i = 0; i < N; i++) {
    const a = i * 2.39996,
      y = 0.05 + 0.75 * ((i * 0.618034) % 1),
      r = Math.sqrt(1 - y * y),
      h = Math.abs(Math.sin(i * 12.9898) * 43758.5) % 1;
    for (const c of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      sp.push(Math.sin(a) * r, y, Math.cos(a) * r);
      sn.push(0.0016 + 0.0016 * h * h, smooth(0.04, 0.3, y) * (0.35 + 0.65 * h), 1 + h * 3);
      su.push(...c);
    }
  }
  const starM = plain("low.stars", { positions: sp, normals: sn, uvs: su, indices: quads(N) });
  starM.material = stars;
  starM.alphaIndex = -4;

  let stale = true,
    skip = 0;
  function paintSky() {
    for (let j = 0; j < SH; j++) {
      const h = ((j + 0.5) / SH) ** 2,
        wide = 0.085 * (1 - smooth(0, 0.4, h));
      for (let i = 0; i < SW; i++) {
        const s = Math.max(0, ((i + 0.5) / SW) * 2 - 1),
          hh = h + (1 - s ** 4) * wide,
          o = (j * SW + i) * 4;
        let [r, g, b] = P.sky[0][1];
        for (let k = 1; k < P.sky.length; k++) {
          if (hh <= P.sky[k - 1][0]) break;
          const t = smooth(P.sky[k - 1][0], P.sky[k][0], hh),
            c = P.sky[k][1];
          r += (c[0] - r) * t;
          g += (c[1] - g) * t;
          b += (c[2] - b) * t;
        }
        sky8[o] = r * 255;
        sky8[o + 1] = g * 255;
        sky8[o + 2] = b * 255;
      }
    }
    skyT.update(sky8);
  }
  const rgb = (c) => ({ r: c[0], g: c[1], b: c[2] });
  return {
    meshes: [skyM, waterM, sunM, decalM, starM],
    look() {
      stale = true;
      for (const m of mats) {
        m.setColor3("uGlow", rgb(P.sunGlow));
        m.setFloat("uSunP", P.sunPower);
      }
      P.sun.forEach((c, i) => sun.setColor3("uS" + (i + 1), rgb(c)));
      stars.setFloat("uStars", P.stars * 1.5);
      water.setColor3("uDeep", rgb(P.waterDeep));
      water.setColor3("uNear", rgb(P.waterNear));
      water.setColor3("uTint", rgb(P.waterTint));
      decals.setColor3("uShalC", rgb(P.hue.turquoise));
      for (const m of [sun, water]) {
        m.setColor3("uB1", rgb(P.hue.main));
        m.setColor3("uB2", rgb(P.hue.second));
      }
    },
    /** w: light and ring values of this frame from core.js; the first light is the sun. */
    update(w) {
      if (--skip <= 0 && stale) {
        stale = false;
        skip = 3;
        paintSky();
      }
      const eye = scene.activeCamera.position,
        s = core.sun;
      for (const m of mats) {
        m.setVector3("uEye", eye);
        m.setVector3("uSun", s.dir);
        m.setFloat("uSunR", s.r);
        m.setFloat("uTime", w.t);
        m.setFloat("uDim", core.dim);
        m.setFloat("uBeat", core.beat);
        m.setVector4("uView", core.view);
        m.setVector3("uR", core.right);
        m.setVector3("uU", core.up);
        m.setVector2("uScroll", w.scroll);
      }
      sun.setFloat("uBars", core.bars);
      sun.setFloat("uBig", core.bars > 0.01 ? 2 : 1.03);
      water.setFloat("uGrid", core.grid);
      water.setVector3("uLane", { x: w.ld[0], y: w.ld[1], z: w.ld[2] });
      water.setVector3("uLaneC", { x: w.lc[0], y: w.lc[1], z: w.lc[2] });
      decals.setArray4("uShal", w.sh);
      decals.setArray4("uRip", w.rp);
      decals.setArray3("uRipC", w.rc);
      decals.setVector4("uBoat", w.boat);
      decals.setFloat("uWake", w.wake);
      decals.setArray4("uLd", w.ld);
      decals.setArray3("uLc", w.lc);
      decals.setFloat("uN", w.n);
    },
  };
}
