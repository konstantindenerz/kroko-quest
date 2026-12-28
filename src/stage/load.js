// Parses model files in a worker, or on the main thread where workers are not allowed.
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { loadGlb, readTemplates } from "./glb.js";

const here = async (url) => readTemplates(await loadGlb(url));
export function loadTemplates(path) {
  const url = new URL(path, document.baseURI).href;
  let w;
  try {
    w = new Worker(new URL("./glb-worker.js", import.meta.url), { type: "module" });
  } catch {
    return here(url);
  }
  return new Promise((done, fail) => {
    w.onmessage = ({ data }) => {
      w.terminate();
      if (data.error) return fail(new Error(data.error));
      for (const t of Object.values(data.all))
        for (const k of Object.values(t.kids || {})) if (k.axis) k.axis = Vector3.FromArray(k.axis);
      done(data.all);
    };
    w.onerror = () => {
      w.terminate();
      here(url).then(done, fail);
    };
    w.postMessage(url);
  });
}
