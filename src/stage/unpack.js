import { gunzip } from "./inflate.js";

/** Unpacks a model from its web form (see 3d/pack_models.mjs) to the bytes of the GLB file. */
export async function unpackModel({ gz, bytes }) {
  const text = atob(gz),
    packed = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) packed[i] = text.charCodeAt(i);
  if (typeof DecompressionStream !== "function") return gunzip(packed, bytes).buffer;
  const buf = await new Response(
    new Blob([packed]).stream().pipeThrough(new DecompressionStream("gzip")),
  ).arrayBuffer();
  if (buf.byteLength !== bytes) throw new Error("model file is incomplete");
  return buf;
}
