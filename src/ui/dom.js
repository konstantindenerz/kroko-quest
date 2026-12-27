/** Tiny DOM helpers. */

export const $ = (sel, root = document) => root.querySelector(sel);

export const esc = (s) =>
  String(s == null ? "" : s).replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );

/**
 * Creates an element. Keys starting with "on" are listeners, "html" sets markup, "data" sets data attributes,
 * everything else becomes an attribute (false, null and undefined are skipped).
 */
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value == null || value === false) continue;
    if (key.startsWith("on")) el.addEventListener(key.slice(2), value);
    else if (key === "html") el.innerHTML = value;
    else if (key === "data") Object.assign(el.dataset, value);
    else el.setAttribute(key, value === true ? "" : value);
  }
  el.append(...children.flat(3).filter((c) => c != null && c !== false));
  return el;
}

/** Element from trusted markup. */
const node = (html) => {
  const box = document.createElement("template");
  box.innerHTML = html.trim();
  return box.content.firstElementChild;
};

export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Announces a message to screen readers. */
export function announce(text) {
  const live = $("#live");
  if (!live) return;
  live.textContent = "";
  requestAnimationFrame(() => {
    live.textContent = text;
  });
}

/** Restarts a CSS animation class. */
export function replay(el, cls) {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}

export function focusSoon(el) {
  if (!el) return;
  try {
    el.focus({ preventScroll: true });
  } catch {
    /* detached element */
  }
}
