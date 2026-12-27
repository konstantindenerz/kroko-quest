/** The "Kroko Quest" lettering. Everything about its look lives here and in the .wordmark rules of wordmark.css. */
import "./wordmark.css";
import { h } from "./dom.js";

const NAME = "Kroko Quest";

/**
 * size: "large" for the start screen, "small" for the header.
 * flicker: the two words switch on one after the other, once.
 */
export function wordmark({ size = "small", flicker = false } = {}) {
  return h(
    "span",
    { class: `wordmark ${size}${flicker ? " flicker" : ""}`, role: "img", "aria-label": NAME },
    NAME.split(" ").map((word, i) => h("span", { class: "tube", style: `--n:${i}`, "aria-hidden": "true" }, word)),
  );
}
