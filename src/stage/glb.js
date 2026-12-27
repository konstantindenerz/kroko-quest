// Minimal GLB reader for the two model files of this project (triangles, vertex colours, skins, LINEAR/STEP clips,
// KHR_mesh_quantization, KHR_materials_emissive_strength). It replaces the stock loader to keep the bundle small
// and to make sure nothing is ever fetched from another server.
import { unpackModel } from "./unpack.js";
import { Matrix, Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector.js";

const TYPES = {
  5120: Int8Array,
  5121: Uint8Array,
  5122: Int16Array,
  5123: Uint16Array,
  5125: Uint32Array,
  5126: Float32Array,
};
const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const NORM = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };
const gamma = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);

export async function loadGlb(url) {
  const ctl = new AbortController(),
    timer = setTimeout(() => ctl.abort(), 30000);
  try {
    const res = await fetch(url, { signal: ctl.signal });
    if (!res.ok) throw new Error(url + ": " + res.status);
    return parseGlb(await unpackModel(await res.json()));
  } finally {
    clearTimeout(timer);
  }
}

function parseGlb(buf) {
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error("not a GLB file");
  const n = dv.getUint32(12, true),
    json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, n)));
  const binAt = 20 + n + 8,
    cache = new Map();
  for (const x of json.extensionsRequired || [])
    if (x !== "KHR_mesh_quantization") throw new Error("unsupported extension " + x);

  // Accessor as a tightly packed array; normalised integers become floats
  function read(i) {
    if (cache.has(i)) return cache.get(i);
    const a = json.accessors[i],
      k = SIZE[a.type],
      T = TYPES[a.componentType],
      v = json.bufferViews[a.bufferView];
    const at = binAt + (v.byteOffset || 0) + (a.byteOffset || 0),
      b = T.BYTES_PER_ELEMENT,
      stride = v.byteStride || k * b;
    let out;
    if (stride === k * b && at % b === 0) out = new T(buf, at, a.count * k);
    else {
      out = new T(a.count * k);
      const src = new Uint8Array(buf),
        dst = new Uint8Array(out.buffer);
      for (let e = 0; e < a.count; e++) dst.set(src.subarray(at + e * stride, at + e * stride + k * b), e * k * b);
    }
    if (a.normalized) {
      const f = NORM[a.componentType];
      out = Float32Array.from(out, (x) => Math.max(-1, x / f));
    }
    cache.set(i, out);
    return out;
  }

  const nodes = json.nodes.map((d) => ({
    name: d.name || "",
    mesh: d.mesh,
    skin: d.skin,
    kids: d.children || [],
    parent: -1,
    t: d.translation || [0, 0, 0],
    r: d.rotation || [0, 0, 0, 1],
    s: d.scale || [1, 1, 1],
    matrix: d.matrix,
  }));
  nodes.forEach((d, i) =>
    d.kids.forEach((k) => {
      nodes[k].parent = i;
    }),
  );
  for (const d of nodes)
    d.local = d.matrix
      ? Matrix.FromArray(d.matrix)
      : Matrix.Compose(new Vector3(...d.s), new Quaternion(...d.r), new Vector3(...d.t));

  function material(i) {
    const m = (json.materials || [])[i] || {},
      p = m.pbrMetallicRoughness || {},
      e = m.emissiveFactor || [0, 0, 0];
    const rough = p.roughnessFactor ?? 1,
      metal = p.metallicFactor ?? 1,
      name = m.name || "",
      col = p.baseColorFactor || [1, 1, 1, 1];
    const neon = name.startsWith("neon.") || Math.max(...e) > 0.02;
    return {
      name,
      neon,
      base: col,
      double: !!m.doubleSided,
      color: (Math.max(...e) > 0.02 ? e : col).slice(0, 3).map((v) => gamma(Math.min(1, v))),
      kind: neon
        ? "neon"
        : col[3] < 0.99 && m.alphaMode === "BLEND"
          ? "glass"
          : metal > 0.5
            ? "metal"
            : rough < 0.4
              ? "gloss"
              : "matte",
    };
  }

  // Raw primitive with gamma-space RGBA vertex colours (material colour multiplied in)
  function primitive(p) {
    const A = p.attributes,
      m = material(p.material),
      pos = read(A.POSITION),
      count = pos.length / 3;
    const c = A.COLOR_0 != null ? read(A.COLOR_0) : null,
      k = c ? c.length / count : 0,
      colors = new Float32Array(count * 4);
    for (let v = 0; v < count; v++) {
      for (let j = 0; j < 3; j++)
        colors[v * 4 + j] = m.neon ? 1 : gamma(Math.min(1, (c ? c[v * k + j] : 1) * m.base[j]));
      colors[v * 4 + 3] = m.kind === "glass" ? m.base[3] : 1;
    }
    const indices = p.indices != null ? Array.from(read(p.indices)) : Array.from({ length: count }, (_, i) => i);
    return {
      m,
      mat: m.kind,
      color: m.color,
      double: m.double,
      positions: Float32Array.from(pos),
      normals: A.NORMAL != null ? Float32Array.from(read(A.NORMAL)) : null,
      colors,
      indices,
      joints: A.JOINTS_0 != null ? Float32Array.from(read(A.JOINTS_0)) : null,
      weights: A.WEIGHTS_0 != null ? Float32Array.from(read(A.WEIGHTS_0)) : null,
    };
  }
  return { json, nodes, read, primitive };
}

// Bakes each top-level node into a template (see geometry.js). Children called "<name>.lid" or
// "<name>.wheel.xx" stay separate so they can turn around their x axis.
// Children called "spin.*", "swing.*" and "bob.*" stay separate too and move by themselves (see props.live).
// Islands: triangles close to the waterline and the shore form the ring and become a part of their own.
export function readTemplates(glb) {
  const out = {},
    v = new Vector3();
  const append = (parts, key, props, p, tris, M) => {
    let o = parts.get(key);
    if (!o)
      parts.set(
        key,
        (o = {
          mat: p.mat,
          color: p.color,
          double: p.double,
          ...props,
          positions: [],
          normals: [],
          colors: [],
          indices: [],
        }),
      );
    const N = Matrix.Transpose(Matrix.Invert(M)),
      flip = M.determinant() < 0,
      seen = new Map(),
      P = p.positions,
      Q = p.normals;
    const vert = (i) => {
      if (seen.has(i)) return seen.get(i);
      const at = o.positions.length / 3;
      seen.set(i, at);
      v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
      Vector3.TransformCoordinatesToRef(v, M, v);
      o.positions.push(v.x, v.y, v.z);
      if (Q) v.set(Q[i * 3], Q[i * 3 + 1], Q[i * 3 + 2]);
      else v.set(0, 1, 0);
      Vector3.TransformNormalToRef(v, N, v);
      v.normalize();
      o.normals.push(v.x, v.y, v.z);
      for (let k = 0; k < 4; k++) o.colors.push(p.colors[i * 4 + k]);
      return at;
    };
    for (const [x, y, z] of tris) o.indices.push(vert(x), vert(flip ? z : y), vert(flip ? y : z));
  };
  const push = (parts, i, M, top) => {
    const nd = glb.nodes[i];
    if (nd.mesh != null)
      for (const raw of glb.json.meshes[nd.mesh].primitives) {
        const p = glb.primitive(raw),
          P = p.positions,
          tris = [];
        for (let k = 0; k < p.indices.length; k += 3) tris.push([p.indices[k], p.indices[k + 1], p.indices[k + 2]]);
        if (p.mat !== "neon") {
          append(parts, p.mat + (p.double ? "2" : ""), {}, p, tris, M);
          continue;
        }
        const own = top.startsWith("isle."),
          shore = (k) => {
            if (!own) return P[k * 3 + 1] < 0.3 && Math.hypot(P[k * 3], P[k * 3 + 2]) > 2.3;
            v.set(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]);
            Vector3.TransformCoordinatesToRef(v, M, v);
            return v.y < 0.1;
          },
          ring = own || top.startsWith("island.") ? tris.filter((t) => t.every(shore)) : [];
        if (ring.length) append(parts, "ring", { ring: true }, p, ring, M);
        // Neon colours that look alike share one mesh to save draw calls
        const rest = ring.length ? tris.filter((t) => !t.every(shore)) : tris,
          like = [...parts].find(
            ([, q]) => q.mat === "neon" && !q.ring && Math.hypot(...q.color.map((c, k) => c - p.color[k])) < 0.22,
          );
        if (rest.length) append(parts, like ? like[0] : "neon" + p.color.map((c) => c.toFixed(2)), {}, p, rest, M);
      }
  };
  const walk = (tpl, parts, i, M, top) => {
    push(parts, i, M, top);
    for (const c of glb.nodes[i].kids) {
      const W = glb.nodes[c].local.multiply(M);
      const own = glb.nodes[c].name,
        moving = /\.(lid|wheel\.\w+)$/.exec(own) || /^((?:spin|swing|bob)\..+)$/.exec(own);
      if (moving) {
        const pivot = W.getTranslation(),
          sub = new Map(),
          R = W.clone();
        R.setTranslation(Vector3.Zero());
        const kind = own.split(".")[0],
          axis = Vector3.TransformNormal(kind === "spin" ? Vector3.Up() : new Vector3(1, 0, 0), R).normalize();
        walk({ kids: {} }, sub, c, R, "");
        tpl.kids[moving[1]] = { kind, axis, pivot: [pivot.x, pivot.y, pivot.z], parts: [...sub.values()] };
      } else walk(tpl, parts, c, W, top);
    }
  };
  const roots = glb.json.scenes[glb.json.scene || 0].nodes;
  for (const i of roots) {
    const tpl = { kids: {} },
      parts = new Map(),
      L = glb.nodes[i].local.clone();
    L.setTranslation(Vector3.Zero()); // templates may be laid out side by side in the file
    walk(tpl, parts, i, L, glb.nodes[i].name);
    tpl.parts = [...parts.values()];
    if (tpl.parts.length) out[glb.nodes[i].name] = tpl;
  }
  return out;
}
