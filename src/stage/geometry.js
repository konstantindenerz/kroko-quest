// Small geometry kit for stand-in models, plus the template format shared with the GLB reader.
// Template: { parts: [{ mat, color, positions, normals, colors, indices }], kids: { name: { pivot, parts } } }
//   A neon part with ring: true is the tube at the waterline of an island.
//   mat: "matte" | "gloss" | "metal" | "glass" | "neon"; `color` (gamma rgb) is only used by neon parts.
import { Matrix, Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { rgb } from "./palette.js";

const RAD = Math.PI / 180;

export class Kit {
  constructor() { this.byMat = new Map(); this.kids = {}; }

  part(mat, color) {
    const key = mat === "neon" ? "neon" + color : mat;
    let p = this.byMat.get(key);
    if (!p) this.byMat.set(key, p = { mat, color: rgb(color), positions: [], normals: [], colors: [], indices: [] });
    return p;
  }

  // verts: [x, y, z, nx, ny, nz]; tris index into verts
  add(verts, tris, { at = [0, 0, 0], rot = [0, 0, 0], scale = 1, color = "#ffffff", mat = "matte", shade } = {}) {
    const p = this.part(mat, color), base = p.positions.length / 3, c = rgb(color);
    const s = Array.isArray(scale) ? scale : [scale, scale, scale];
    const m = Matrix.Compose(new Vector3(...s), Quaternion.FromEulerAngles(rot[0] * RAD, rot[1] * RAD, rot[2] * RAD), new Vector3(...at));
    const a = new Vector3(), n = new Vector3();
    for (const v of verts) {
      a.set(v[0], v[1], v[2]); Vector3.TransformCoordinatesToRef(a, m, a);
      n.set(v[3] / s[0], v[4] / s[1], v[5] / s[2]); Vector3.TransformNormalToRef(n, m, n); n.normalize();
      const k = shade ? shade(v[0], v[1], v[2]) : 1;
      p.positions.push(a.x, a.y, a.z); p.normals.push(n.x, n.y, n.z); if (mat === "neon") p.colors.push(1, 1, 1, 1); else p.colors.push(c[0] * k, c[1] * k, c[2] * k, 1);
    }
    for (const t of tris) p.indices.push(t[0] + base, t[1] + base, t[2] + base);
    return this;
  }

  // Surface of revolution around y; profile from bottom to top as [radius, y]
  lathe(profile, seg = 16, o = {}) {
    const v = [], t = [], flat = o.flat;
    for (let i = 0; i < profile.length - 1; i++) {
      const [r0, y0] = profile[i], [r1, y1] = profile[i + 1], ny = r0 - r1, nr = y1 - y0, l = Math.hypot(ny, nr) || 1;
      for (let k = 0; k < seg; k++) {
        const a = k / seg * Math.PI * 2, b = (k + 1) / seg * Math.PI * 2, m = (a + b) / 2, q = v.length;
        for (const [ang, r, y] of [[a, r0, y0], [b, r0, y0], [b, r1, y1], [a, r1, y1]]) {
          const d = flat ? m : ang;
          v.push([Math.sin(ang) * r, y, Math.cos(ang) * r, Math.sin(d) * nr / l, ny / l, Math.cos(d) * nr / l]);
        }
        t.push([q, q + 1, q + 2], [q, q + 2, q + 3]);
      }
    }
    return this.add(v, t, o);
  }

  ball(r, o = {}, seg = 14) {
    const v = [], t = [], n = Math.ceil(seg * 0.6);
    for (let i = 0; i <= n; i++) for (let k = 0; k <= seg; k++) {
      const a = i / n * Math.PI - Math.PI / 2, b = k / seg * Math.PI * 2, x = Math.cos(a) * Math.sin(b), y = Math.sin(a), z = Math.cos(a) * Math.cos(b);
      v.push([x * r, y * r, z * r, x, y, z]);
      if (i < n && k < seg) { const q = i * (seg + 1) + k; t.push([q, q + 1, q + seg + 2], [q, q + seg + 2, q + seg + 1]); }
    }
    return this.add(v, t, o);
  }

  box(w, h, d, o = {}) {
    const v = [], t = [], X = w / 2, Y = h, Z = d / 2;
    const face = (pts, n) => { const q = v.length; for (const p of pts) v.push([...p, ...n]); t.push([q, q + 1, q + 2], [q, q + 2, q + 3]); };
    face([[-X, 0, Z], [X, 0, Z], [X, Y, Z], [-X, Y, Z]], [0, 0, 1]);
    face([[X, 0, -Z], [-X, 0, -Z], [-X, Y, -Z], [X, Y, -Z]], [0, 0, -1]);
    face([[X, 0, Z], [X, 0, -Z], [X, Y, -Z], [X, Y, Z]], [1, 0, 0]);
    face([[-X, 0, -Z], [-X, 0, Z], [-X, Y, Z], [-X, Y, -Z]], [-1, 0, 0]);
    face([[-X, Y, Z], [X, Y, Z], [X, Y, -Z], [-X, Y, -Z]], [0, 1, 0]);
    face([[-X, 0, -Z], [X, 0, -Z], [X, 0, Z], [-X, 0, Z]], [0, -1, 0]);
    return this.add(v, t, o);
  }

  // Tube along points; radius may be a number or a function of 0..1
  tube(pts, r, o = {}, seg = 7) {
    const v = [], t = [], P = pts.map(p => new Vector3(...p)), n = P.length;
    let side = null;
    for (let i = 0; i < n; i++) {
      const d = P[Math.min(n - 1, i + 1)].subtract(P[Math.max(0, i - 1)]).normalize();
      if (!side) side = Vector3.Cross(d, Math.abs(d.y) > 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0)).normalize();
      else side = side.subtract(d.scale(Vector3.Dot(side, d))).normalize();
      const up = Vector3.Cross(side, d), R = typeof r === "function" ? r(i / (n - 1)) : r;
      for (let k = 0; k <= seg; k++) {
        const a = k / seg * Math.PI * 2, x = side.scale(Math.cos(a)).add(up.scale(Math.sin(a)));
        v.push([P[i].x + x.x * R, P[i].y + x.y * R, P[i].z + x.z * R, x.x, x.y, x.z]);
        if (i < n - 1 && k < seg) { const q = i * (seg + 1) + k; t.push([q, q + seg + 1, q + 1], [q + 1, q + seg + 1, q + seg + 2]); }
      }
    }
    return this.add(v, t, o);
  }

  ring(R, r, o = {}, seg = 40) {
    return this.tube(Array.from({ length: seg + 1 }, (_, i) => [Math.sin(i / seg * Math.PI * 2) * R, 0, Math.cos(i / seg * Math.PI * 2) * R]), r, o, 6);
  }

  // Drooping leaf blade, visible from both sides
  leaf(len, wid, droop, o = {}) {
    const v = [], t = [], n = 6;
    for (const s of [1, -1]) {
      const base = v.length;
      for (let i = 0; i <= n; i++) {
        const u = i / n, x = u * len * (1 - 0.18 * droop * u), y = 0.28 * len * Math.sin(u * 1.7) - droop * len * u * u, w = wid * Math.sin(Math.PI * Math.min(1, 0.12 + u * 0.88)) ** 0.7;
        for (const e of [-1, 0, 1]) v.push([x, y - Math.abs(e) * w * 0.35, e * w, 0, s, 0.35 * e * s]);
        if (i < n) for (const e of [0, 1]) {
          const q = base + i * 3 + e, A = [q, q + 1, q + 4], B = [q, q + 4, q + 3];
          t.push(s > 0 ? A : [A[0], A[2], A[1]], s > 0 ? B : [B[0], B[2], B[1]]);
        }
      }
    }
    return this.add(v, t, { ...o, shade: x => 0.7 + 0.4 * x / len });
  }

  kid(name, pivot, kit) { this.kids[name] = { pivot, parts: kit.done().parts }; return this; }
  // Marks the most recent neon colour as the island ring
  mark(color) { this.byMat.get("neon" + color).ring = true; return this; }
  done() { return { parts: [...this.byMat.values()], kids: this.kids }; }
}

// Bounding box over all parts, children included
export function bounds(tpl) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  const scan = (parts, o) => { for (const p of parts) for (let i = 0; i < p.positions.length; i++) { const v = p.positions[i] + o[i % 3]; if (v < lo[i % 3]) lo[i % 3] = v; if (v > hi[i % 3]) hi[i % 3] = v; } };
  scan(tpl.parts, [0, 0, 0]);
  for (const k of Object.values(tpl.kids || {})) scan(k.parts, k.pivot);
  return { lo, hi };
}
