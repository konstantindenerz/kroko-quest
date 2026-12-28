// The low level (Raspberry Pi 4), loaded on demand.
import { createCheapWater } from "./cheap-water.js";
import { createCheapProps } from "./cheap-props.js";
import { createCheapSign } from "./cheap-sign.js";

export function createCheap(core, plain) {
  const water = createCheapWater(core, plain),
    props = createCheapProps(core),
    { scene } = core;
  // Front to back, so that hidden pixels are never shaded
  const order = (a, b) => (a.getMesh().late || 0) - (b.getMesh().late || 0);
  const sign = createCheapSign(core, plain);
  return {
    water,
    props,
    sign,
    on(yes) {
      for (const m of water.meshes) m.isVisible = yes;
      if (!yes) sign.hide();
      scene.lightsEnabled = !yes;
      scene.setRenderingOrder(0, yes ? order : null);
      scene.setRenderingAutoClearDepthStencil(1, !yes);
    },
    update(w) {
      water.update(w);
      props.update();
    },
  };
}
