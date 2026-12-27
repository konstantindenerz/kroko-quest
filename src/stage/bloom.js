// Bloom, contrast and vignette over the whole picture. A separate file so that phones never load it.
import { DefaultRenderingPipeline } from "@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline.js";

export function createBloom(scene, camera) {
  const p = new DefaultRenderingPipeline("bloom", false, scene, [camera]);
  p.samples = 4;
  p.bloomEnabled = true;
  p.bloomThreshold = 0.72;
  p.bloomWeight = 0.42;
  p.bloomKernel = 72;
  p.bloomScale = 0.5;
  return p; // contrast and vignette come from scene.imageProcessingConfiguration
}
