import { loadGlb, readTemplates } from "./glb.js";

onmessage = async ({ data: url }) => {
  try {
    const all = readTemplates(await loadGlb(url)),
      buffers = [];
    const pack = (t) => {
      for (const p of t.parts) {
        for (const k of ["positions", "normals", "colors"]) {
          p[k] = Float32Array.from(p[k]);
          buffers.push(p[k].buffer);
        }
        p.indices = Uint32Array.from(p.indices);
        buffers.push(p.indices.buffer);
      }
      for (const kid of Object.values(t.kids || {})) {
        if (kid.axis) kid.axis = kid.axis.asArray();
        pack(kid);
      }
    };
    Object.values(all).forEach(pack);
    postMessage({ all }, buffers);
  } catch (e) {
    postMessage({ error: String(e?.message || e) });
  }
};
