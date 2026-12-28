// The neon sign around the board. signShader measures the whole outline per pixel; here a narrow strip of triangles
// carries the distances. Sizes in CSS pixels of the window.
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial.js";
import { Engine } from "@babylonjs/core/Engines/engine.js";

const MAX = 150,
  IN = -21,
  OUT = 40,
  STEP = 44,
  ARC = 6;
const IGNITE = `
float ignite(float u) {
  return u<0.?0.:u<.12?.55*u/.12:u<.34?.55*(1.-(u-.12)/.22)+.06:u<.62?.06+.94*smoothstep(.34,.62,u):1.;
}
`;
const HUE = `
vec3 hue(float k) {
  return k<.5?mix(vec3(.06,.86,.86),vec3(1.,.2,.56),smoothstep(.12,.5,k)):mix(vec3(1.,.2,.56),vec3(1.,.36,
    .05),smoothstep(.5,.85,k));
}
`;
const PLACE = `
uniform vec2 uSize;
vec4 place(vec2 p,float z) {
  return vec4(p.x/uSize.x*2.-1.,1.-p.y/uSize.y*2.,z,1.);
}
`;

// position: x, y, distance from the tube. normal: outward direction, share of the way. uv: hue, distance to the next gap
const tube = {
  vertexSource: `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute vec2 uv;
uniform vec3 uTone;
uniform vec2 uShift;
uniform float uMix,uAge,uRun,uBeat,uLong;
varying vec4 vE;
varying vec3 vC,vB,vR;
${PLACE}
${IGNITE}
${HUE}
void main() {
  float s=normal.z,on=ignite(uAge-.08-fract(sin((floor(s*5.+.35)+2.)*91.7)*4375.5)*.55)*(1.+.22*uBeat),run=0.;
  if(uRun>=0.) {
    float a=fract(uRun-s+1.);
    run=exp(-a*uLong/90.)*step(a,.6)+exp(-(1.-a)*uLong/30.);
  }
  vec3 c=mix(hue(uv.x),uTone,uMix);
  vC=c*on;
  vR=(c*.7+.5)*run;
  vB=mix(hue(1.-uv.x),uTone,uMix*.7)*ignite(uAge-.35);
  vE=vec4(position.z,position.z-dot(normal.xy,vec2(5.,6.)+uShift),uv.y,on);
  gl_Position=place(position.xy,0.);
}
`,
  fragmentSource: `
precision highp float;
varying vec4 vE;
varying vec3 vC,vB,vR;
uniform float uOpen;
void main() {
  float e=abs(vE.x),b=abs(vE.y),h=vE.z,open=clamp((h-3.6)*.7,0.,1.);
  float w=max(0.,1.-e*.025),glow=(.55/(1.+e*e*.055)+.24*w*w)*clamp(.5+h*.036,.5,1.)*min(1.,w*6.),
    body=clamp((3.5-e)*.85,0.,1.)*open,core=clamp((1.9-e)*.63,0.,1.)*open;
  float bw=max(0.,1.-b*.05),back=clamp((1.7-b)*.77,0.,1.)*.75+.15*bw*bw;
  float plate=step(-3.,vE.x);
  vec3 o=vB*(back*plate*(1.-body));
  float a=clamp((1.7-b)*.77,0.,1.)*.6*plate;
  o+=vC*(body*.95+glow*mix(.6,1.,plate))*clamp(.35+h*.054,.35,1.)+vec3(1.,.95,.9)*(core*.62*vE.w)+vR*(body
    +.5*w*w*w*w*open);
  a=max(a,body*.9);
  vec2 q=vec2(2.6,5.6)-abs(vec2(h-15.,vE.x));
  float k=clamp(min(q.x,q.y)+.6,0.,1.);
  vec3 m=mix(vec3(.20,.16,.42),vC*.5+.18,.35);
  o=mix(o,m,k);
  a=max(a,k);
  gl_FragColor=vec4(o,a)*uOpen;
}
`,
};
// position.z: 0 striped sun, 1 light on the water
const extra = {
  vertexSource: `
precision highp float;
attribute vec3 position;
uniform vec4 uSunAt,uBox;
uniform vec2 uShift;
varying vec2 vU;
varying float vK;
${PLACE}
void main() {
  vec2 p=position.xy;
  vK=position.z;
  vec2 at;
  if(vK<.5) {
    float r=uSunAt.z+12.;
    vU=vec2(p.x*2.-1.,-p.y)*r;
    at=uSunAt.xy-uShift*1.6+vU;
    if(uSunAt.w<.5) at=vec2(-99.);
  }
  else {
    vU=vec2((p.x*2.-1.)*(uBox.z+6.),p.y*66.);
    at=vec2(uBox.x+vU.x,uBox.y+uBox.w+10.+vU.y);
  }
  gl_Position=place(at,vK<.5?-.9998:0.);
}
`,
  fragmentSource: `
precision highp float;
varying vec2 vU;
varying float vK;
uniform vec4 uSunAt,uBox;
uniform vec3 uTone;
uniform float uMix,uAge,uTime,uOpen;
${IGNITE}
${HUE}
void main() {
  vec4 o;
  if(vK<.5) {
    float R=uSunAt.z,l=length(vU),up=-vU.y/R,k=ignite(uAge-.55),a=clamp(R-l+.7,0.,1.),
      gap=clamp(.5-(abs(fract(up*5.2+.18)-.5)*R*.192-mix(3.4,.6,min(1.,up*1.5)))*.55,0.,1.)*step(up,.72);
    vec3 c=mix(vec3(1.,.22,.5),vec3(1.,.8,.2),smoothstep(.05,.85,up));
    o=vec4(mix(c*(.22+.85*k),vec3(.09,.05,.24),gap),1.)*a;
    float g=max(0.,1.-abs(l-R)*.085);
    o.rgb+=vec3(1.,.55,.2)*(g*g*.5*k*(1.-a));
  }
  else {
    float x=vU.x+sin(vU.y*.21+uTime*1.7)*(2.+vU.y*.07),y=1.-vU.y*.0152,w=.35+.65*smoothstep(-.2,.9,sin(vU.y
      *.62-uTime*1.9+sin(x*.035+uTime*.6)*1.7));
    o=vec4(mix(hue(clamp(.31+.31*x/uBox.z,0.,1.)),uTone,uMix)*(clamp((uBox.z-abs(x))*.05,0.,1.)*w*y*y*y
      *.42),0.);
  }
  gl_FragColor=o*uOpen;
}
`,
};
const plate = {
  vertexSource: `
precision highp float;
attribute vec3 position;
${PLACE}
void main() {
  gl_Position=place(position.xy,-.9999);
}
`,
  fragmentSource: `precision mediump float; void main(){ gl_FragColor=vec4(.071,.055,.215,1.); }`,
};

export function createCheapSign(core, plain) {
  const { scene } = core,
    names = ["uSize", "uBox", "uSunAt", "uTone", "uShift", "uMix", "uTime", "uAge", "uRun", "uBeat", "uOpen", "uLong"];
  const make = (name, shader, attributes, blend) => {
    const m = new ShaderMaterial(name, scene, shader, {
      attributes,
      uniforms: names,
      needAlphaBlending: blend,
      useClipPlane: false,
    });
    m.backFaceCulling = false;
    if (blend) {
      m.alphaMode = Engine.ALPHA_PREMULTIPLIED;
      m.disableDepthWrite = true;
    }
    return m;
  };
  const at = new Float32Array(MAX * 6),
    out = new Float32Array(MAX * 6),
    uv = new Float32Array(MAX * 4),
    ix = [];
  for (let i = 0; i < MAX - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
  const strip = plain("low.tube", { positions: at, normals: out, uvs: uv, indices: ix, dynamic: true }),
    more = plain("low.sign", {
      positions: [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1],
      indices: [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7],
    });
  const round = new Float32Array(4 * ARC * 3),
    card = plain("low.plate", {
      positions: round,
      indices: Array.from({ length: 4 * ARC - 2 }, (_, i) => [0, i + 1, i + 2]).flat(),
      dynamic: true,
    });
  const mats = [
    (strip.material = make("low.tube", tube, ["position", "normal", "uv"], true)),
    (more.material = make("low.sign", extra, ["position"], true)),
    (card.material = make("low.plate", plate, ["position"], false)),
  ];
  // The plate hides half the picture: drawn first, it saves everything behind it
  card.late = -9;
  for (const m of [strip, more]) {
    m.renderingGroupId = 1;
    m.material.depthFunction = Engine.ALWAYS;
  }
  more.alphaIndex = 1;
  strip.alphaIndex = 2;
  const meshes = [strip, more, card];
  for (const m of meshes) m.isVisible = false;
  let seen = "";

  /** Rounded rectangle, clockwise from the upper left corner: [{ x, y, nx, ny }] */
  function outline(x0, y0, x1, y1, r, step) {
    const p = [],
      corner = (x, y, a) => {
        for (let i = 0; i < ARC; i++) {
          const w = ((a + (i / (ARC - 1)) * 90) * Math.PI) / 180,
            nx = Math.cos(w),
            ny = Math.sin(w);
          p.push({ x: x + nx * r, y: y + ny * r, nx, ny });
        }
      };
    const side = (ax, ay, bx, by, nx, ny) => {
      const n = step ? Math.ceil(Math.hypot(bx - ax, by - ay) / step) : 0;
      for (let i = 1; i < n; i++) p.push({ x: ax + ((bx - ax) * i) / n, y: ay + ((by - ay) * i) / n, nx, ny });
    };
    corner(x0 + r, y0 + r, 180);
    side(x0 + r, y0, x1 - r, y0, 0, -1);
    corner(x1 - r, y0 + r, 270);
    side(x1, y0 + r, x1, y1 - r, 1, 0);
    corner(x1 - r, y1 - r, 0);
    side(x1 - r, y1, x0 + r, y1, 0, 1);
    corner(x0 + r, y1 - r, 90);
    side(x0, y1 - r, x0, y0 + r, -1, 0);
    return p;
  }
  function build(r) {
    const x1 = r.x + r.width,
      y1 = r.y + r.height,
      k = r.title,
      top = k ? (k.y + k.bottom) / 2 : r.y,
      hx = r.width / 2,
      hy = (y1 - top) / 2,
      cx = r.x + hx,
      cy = top + hy;
    outline(r.x, r.y, x1, y1, 20, 0).forEach((p, i) => round.set([p.x, p.y, 0], i * 3));
    card.updateVerticesData("position", round);
    const gapX = Math.max(cx + hx * 0.3, k ? k.right + 45 : 0),
      gaps = [
        [cx + hx + 3, cy + hy * 0.22],
        [cx + hx * 0.46, y1 + 3],
        [cx - hx * 0.52, y1 + 3],
        [r.x - 3, cy - hy * 0.1],
      ];
    if (gapX < x1 - 30) gaps.push([gapX, top - 3]);
    const step = Math.max(STEP, ((hx + hy) * 4) / (MAX - 60)),
      line = outline(r.x - 3, top - 3, x1 + 3, y1 + 3, 23, step),
      all = [];
    // Extra points around every gap keep the interpolated distance exact
    const free = (p) => {
      let d = 999;
      for (const [x, y] of gaps)
        if (Math.abs(p.x - x) < 1 || Math.abs(p.y - y) < 1) d = Math.min(d, Math.hypot(p.x - x, p.y - y));
      if (k && p.ny < -0.99) {
        const t = Math.max(p.x - (k.right + 11), k.x - 11 - p.x);
        if (t < 1.9) d = Math.min(d, t + 3);
      }
      return Math.min(60, d);
    };
    line.push(line[0]);
    for (let i = 0; i < line.length; i++) {
      const p = line[i],
        q = line[i + 1];
      all.push(p);
      if (!q || p.nx !== q.nx || p.ny !== q.ny) continue;
      const L = Math.hypot(q.x - p.x, q.y - p.y),
        ux = (q.x - p.x) / L,
        uy = (q.y - p.y) / L,
        cuts = [];
      for (const [x, y, title] of [
        ...gaps,
        ...(k && p.ny < -0.99
          ? [
              [k.right + 11, p.y, 1],
              [k.x - 11, p.y, 1],
            ]
          : []),
      ])
        for (const o of title ? [-2, 0, 2] : [-60, -22, 0, 22, 60]) {
          const u = (x - p.x) * ux + (y - p.y) * uy + o,
            off = Math.abs((x - p.x) * uy - (y - p.y) * ux);
          if (off < 1 && u > 1 && u < L - 1) cuts.push(u);
        }
      for (const u of cuts.sort((a, b) => a - b)) all.push({ x: p.x + ux * u, y: p.y + uy * u, nx: p.nx, ny: p.ny });
    }
    let way = 0;
    const n = Math.min(MAX, all.length),
      long = all.slice(1).reduce((a, p, i) => a + Math.hypot(p.x - all[i].x, p.y - all[i].y), 0);
    for (let i = 0; i < MAX; i++) {
      const p = all[Math.min(i, n - 1)],
        b = all[Math.max(0, Math.min(i, n - 1) - 1)];
      if (i < n) way += Math.hypot(p.x - b.x, p.y - b.y);
      const hue = Math.max(0, Math.min(1, 0.5 + 0.5 * (((p.x - cx) / hx) * 0.62 - ((p.y - cy) / hy) * 0.38))),
        h = free(p);
      [IN, OUT].forEach((t, j) => {
        const o = i * 2 + j;
        at.set([p.x + p.nx * t, p.y + p.ny * t, t], o * 3);
        out.set([p.nx, p.ny, way / long], o * 3);
        uv.set([hue, h], o * 2);
      });
    }
    strip.updateVerticesData("position", at);
    strip.updateVerticesData("normal", out);
    strip.updateVerticesData("uv", uv);
    mats[0].setFloat("uLong", long);
  }
  return {
    hide() {
      for (const m of meshes) m.isVisible = false;
    },
    show(r, v) {
      const k = [r.x, r.y, r.width, r.height, r.title?.x, r.title?.right, r.title?.y]
        .map((n) => Math.round((n || 0) * 4))
        .join();
      if (k !== seen) {
        seen = k;
        build(r);
      }
      strip.isVisible = more.isVisible = true;
      card.isVisible = v.open >= 1;
      const box = { x: r.x + r.width / 2, y: r.y + r.height / 2, z: r.width / 2, w: r.height / 2 },
        sun = v.sun ? { x: v.sun.x, y: v.sun.y, z: v.sun.r, w: 1 } : { x: 0, y: 0, z: 1, w: 0 },
        tone = { x: v.tone[0], y: v.tone[1], z: v.tone[2] };
      for (const m of mats) {
        m.setVector2("uSize", { x: core.W, y: core.H });
        m.setVector4("uBox", box);
        m.setVector4("uSunAt", sun);
        m.setVector3("uTone", tone);
        m.setVector2("uShift", v.shift);
        m.setFloat("uMix", v.mix);
        m.setFloat("uTime", v.time);
        m.setFloat("uAge", v.age);
        m.setFloat("uRun", v.run);
        m.setFloat("uBeat", v.beat);
        m.setFloat("uOpen", v.open);
      }
    },
  };
}
