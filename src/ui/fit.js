/**
 * Fits the content of the board into the free place, so that nothing has to be scrolled inside it. Long content first
 * gives up air, then a wide board shows two columns, then type and gaps get smaller within limits. As the very last
 * step
 * a long calculation or tree and the answers become two pages, one tap apart. Kroko's strip of open
 * scene stays. What still does not fit (reading texts, the report, very low windows) scrolls between a fixed task line
 * and a fixed main button.
 */
import { $, calm } from "./dom.js";

export const isWide = () => matchMedia("(min-aspect-ratio: 11/10) and (min-width: 480px)").matches;

const STEPS = ["tight", "split", "tighter", "dense", "brief", "peek"];
/** Width in px from which two columns are readable. */
const SPLIT = 420;

/**
 * Safari before 16 has no container queries. There the width of the card is written as classes, which the styles
 * use instead: "card-to-300" for a card of up to 300 px, "card-from-440" for one of 440 px or more.
 */
const CARD = globalThis.CSS?.supports("container-type", "inline-size") ? [] : [-300, -340, 440];
function cardWidth(root, body) {
  const pad = getComputedStyle(body);
  const width = body.clientWidth - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight);
  for (const w of CARD)
    root.classList.toggle(w < 0 ? `card-to-${-w}` : `card-from-${w}`, w < 0 ? width <= -w : width >= w);
}

/**
 * The strip above the board. It never gets lower than this share of the height, so Kroko is always seen from head to
 * board.
 */
const strip = (height) => ({ least: Math.max(150, height * 0.26), best: Math.min(340, Math.max(150, height * 0.34)) });

export function fit() {
  const root = $("#app > .view");
  const body = root?.querySelector(".board-body");
  if (!body) return;
  root.classList.remove(...STEPS, "scrolls");
  root.style.removeProperty("--fig");
  if (CARD.length) cardWidth(root, body);
  const levels = STEPS.filter((x) => x !== "split" || body.clientWidth >= SPLIT);
  const keyboard = root.classList.contains("keyboard");
  const desk = root.querySelector(".desk");
  const board = root.querySelector(".board");
  const over = () => body.scrollHeight - body.clientHeight;
  const figure = !isWide() && !keyboard && root.matches(".view-play, .view-surf, .view-gear, .view-welcome");
  const { least, best } = strip(root.clientHeight);
  if (figure) root.style.setProperty("--fig", `${least}px`);
  if (keyboard) root.classList.add("tight", "tighter");
  else while (levels.length && over() > 1) root.classList.add(levels.shift());
  if (over() > 1) root.classList.add("scrolls");
  // What the board leaves free belongs to Kroko
  if (figure) {
    const pad = getComputedStyle(desk);
    const spare = desk.clientHeight - parseFloat(pad.paddingTop) - parseFloat(pad.paddingBottom) - board.offsetHeight;
    root.style.setProperty("--fig", `${Math.round(Math.min(best, least + Math.max(0, spare)))}px`);
  }
}

/** The board slides to its new place instead of jumping there. */
function glide(board, from) {
  const to = board.getBoundingClientRect();
  if (calm()) return;
  board.animate([{ translate: `${from.x - to.x}px ${from.y - to.y}px` }, { translate: "0 0" }], {
    duration: 240,
    easing: "cubic-bezier(.2,.8,.2,1)",
  });
}

/** Keeps the board fitting while the window, the on-screen keyboard or the content changes. */
export function watchFit(root) {
  const vv = window.visualViewport;
  const field = () => !!document.activeElement?.matches("#word, #typed, #text, #name, #new-name, .profile input");
  // Height without the on-screen keyboard: the last one seen while no text field had the focus. The focus alone
  // changes nothing.
  let full = innerHeight,
    width = innerWidth,
    seen = "";
  const adapt = () => {
    if (!field() || innerWidth !== width) [full, width] = [innerHeight, innerWidth];
    if (vv) {
      root.style.setProperty("--vvh", `${Math.round(vv.height)}px`);
      root.style.setProperty("--vvt", `${Math.round(vv.offsetTop)}px`);
      const open = field() && vv.height < full * 0.78;
      const board = root.querySelector(".board"),
        before = root.classList.contains("keyboard") !== open && board?.getBoundingClientRect();
      root.classList.toggle("keyboard", open);
      fit();
      if (before) glide(board, before);
      if (open) document.activeElement.scrollIntoView({ block: "nearest" });
    } else fit();
    const now = `${innerWidth} ${root.style.getPropertyValue("--vvh")}`;
    const sized = now !== seen;
    seen = now; // first, because the card may set the focus, which leads back here
    if (sized) root.querySelector(".card")?.dispatchEvent(new Event("sized"));
    $("#bubble")?.refresh();
  };
  const size = new ResizeObserver(adapt); // also inside a frame and when the window changes without the viewport event
  size.observe(document.body);
  // the frame of the 3D scene changes the board, too
  for (const el of root.querySelectorAll(".brand, .hud, .board, .board-body")) size.observe(el);
  vv?.addEventListener("resize", adapt);
  vv?.addEventListener("scroll", adapt);
  root.addEventListener("focusin", adapt);
  const content = new MutationObserver(fit); // an answer brings new lines
  content.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
  root.addEventListener("toggle", fit, true);
  // A font that arrives late changes the lines; without this the next event, a mere focus, would shift the board
  document.fonts?.ready.then(adapt);
  document.fonts?.addEventListener("loadingdone", adapt);
  adapt();
  return () => {
    size.disconnect();
    content.disconnect();
    document.fonts?.removeEventListener("loadingdone", adapt);
    vv?.removeEventListener("resize", adapt);
    vv?.removeEventListener("scroll", adapt);
  };
}
