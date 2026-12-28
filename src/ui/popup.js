/** Small menus in the head of the map: one open at a time, closed by a tap beside them, Escape or their button. */
import { h } from "./dom.js";

/** root: the screen. */
export function popups(root) {
  const list = [];
  let current = null;
  const scrim = h("div", { class: "scrim", hidden: true, onclick: () => close() });
  root.append(scrim);

  function set(next, back) {
    const last = current;
    current = next;
    for (const x of list) {
      x.panel.classList.toggle("open", x === next);
      x.button.setAttribute("aria-expanded", String(x === next));
    }
    root.classList.toggle("menu-open", !!next);
    scrim.hidden = !next;
    if (next) next.panel.querySelector('[aria-pressed="true"], button:not([hidden])')?.focus({ preventScroll: true });
    else if (back) last?.button.focus({ preventScroll: true });
  }
  const close = (back = true) => current && set(null, back);

  return {
    /** The panel is only visible with the class "open", so that a wide window can show its content without a menu. */
    add(button, panel) {
      const x = { button, panel };
      list.push(x);
      button.setAttribute("aria-expanded", "false");
      button.addEventListener("click", () => (current === x ? close() : set(x)));
    },
    close,
    isOpen: () => !!current,
    /** Escape and the arrow keys belong to the open menu. Returns true when the key is used up. */
    key(e) {
      if (!current) return false;
      const step = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[e.key];
      if (e.key === "Escape") close();
      else if (step) {
        const all = [...current.panel.querySelectorAll("button")].filter((b) => b.offsetParent);
        const at = all.indexOf(document.activeElement);
        all[(at + step + all.length) % all.length]?.focus();
      } else return false;
      e.preventDefault();
      return true;
    },
  };
}
