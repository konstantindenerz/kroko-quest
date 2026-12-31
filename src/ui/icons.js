/** Line icons for the interface, drawn like bent neon tubes. */
const PATHS = {
  back: "M14 5l-7 7 7 7M7 12h12",
  expand: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5",
  shrink: "M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5",
  sound: "M4 9.5v5h3.5L12 19V5L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11",
  mute: "M4 9.5v5h3.5L12 19V5L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5",
  star: "M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.9-5.2 2.9 1-5.9L3.5 9.7l5.9-.8z",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c.6-4 3.5-6 7.5-6s6.9 2 7.5 6",
  bolt: "M13 3L5 13.5h6L10 21l8.5-11h-6z",
  board: "M3 16.5c5 2.5 13 2.5 18-1.5M6 13c1-5 5-9 12-9-2 3-2 6 0 8.5M3 20.5c2-1.3 4-1.3 6 0s4 1.3 6 0 4-1.3 6 0",
  chest: "M4 11V9a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v2M4 11h16v8H4zM10.5 11v3.5h3V11",
  trophy: "M7 4h10v5a5 5 0 0 1-10 0zM7 6H4c0 3 1 5 3.5 5M17 6h3c0 3-1 5-3.5 5M12 14v3.5M8 20.5h8M9.5 17.5h5",
  crown: "M4 18L3 7.5l5 4 4-7 4 7 5-4L20 18z",
  flame: "M12 3c1 4 5.5 6 5.5 11a5.5 5.5 0 0 1-11 0c0-2 1-3.5 2.2-4.5.3 1.5 1 2.3 1.8 2.5-.5-3 .5-6.5 1.5-9z",
  play: "M8 5l11 7-11 7z",
  pause: "M8 5v14M16 5v14",
  left: "M15 5l-7 7 7 7",
  right: "M9 5l7 7-7 7",
  up: "M5 15l7-7 7 7",
  lock: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3M12 14.5v2.5",
  check: "M5 12.5l4.5 4.5L19 7.5",
  close: "M6 6l12 12M18 6L6 18",
  erase: "M9 5h11v14H9l-6-7zM12 9.5l5 5M17 9.5l-5 5",
  pen: "M4 20l1-4.5L16 4.5l3.5 3.5-11 11z",
  bin: "M5 7h14M9.5 7V4.5h5V7M7 7l1 13h8l1-13",
  report: "M5 20V10M12 20V4M19 20v-7",
  arrow: "M12 4v15M5.5 12.5L12 19l6.5-6.5",
  unfold: "M5 9l7 7 7-7",
  down: "M12 4v11M7 10.5l5 5 5-5M5 20h14",
  load: "M12 16V5M7 9.5l5-5 5 5M5 20h14",
  gear: "M3 9.5h5l1.5 4a3 3 0 0 1-6 0zM21 9.5h-5l-1.5 4a3 3 0 0 0 6 0zM8 9.5h8",
  tap: "M9 11.5V5a1.8 1.8 0 0 1 3.6 0v6M12.6 10.500a1.7 1.7 0 0 1 3.4 0v1.200a1.7 1.7 0 0 1 3.3.500v3.300c0 3-2 5.5-5.3 5.5-2.5 0-3.8-1-5-2.800L6 14.200a1.7 1.7 0 0 1 3-1.7",
  tiles: "M3 5h8v6H3zM14 5h7v6h-7zM3 14h5v6H3zM11 14h10v6H11z",
  time: "M12 3.500a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 7.500V12l3 2",
  eye: "M2.5 12s3.500-6 9.500-6 9.500 6 9.500 6-3.500 6-9.500 6-9.500-6-9.500-6zM12 9.500a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z",
  search: "M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.500L21 21",
  calc: "M6 3h12v18H6zM9 7h6M9 11.500h.01M12 11.500h.01M15 11.500h.01M9 15h.01M12 15h.01M15 15h.01M9 18h.01M12 18h.01M15 18h.01",
  tree: "M3 4h5v4H3zM16 4h5v4h-5zM9.5 16h5v4h-5zM5.5 8v4h13V8M12 12v4",
  tasks: "M9 6h12M9 12h12M9 18h12M3.5 6l1.2 1.200L7 5M3.5 12l1.2 1.200L7 11M3.5 18l1.2 1.200L7 17",
  heart: "M12 20S4 15 4 9.200A4.2 4.2 0 0 1 12 7a4.2 4.2 0 0 1 8 2.200C20 15 12 20 12 20z",
  alert: "M12 3.500L22 20H2zM12 10v4.500M12 17.200h.01",
  island: "M3 18c3-3 15-3 18 0M12 16c0-4 0-7 1-10M13 6c-3-2-6-1-7 1M13 6c3-2 6-1 7 1M13 6c-1.5 1-2 2.5-2 4",
  book: "M4 5c3-1 6-1 8 1 2-2 5-2 8-1v13c-3-1-6-1-8 1-2-2-5-2-8-1zM12 6v13",
  world: "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM3.5 12h17M12 3.5c5 5 5 12 0 17M12 3.5c-5 5-5 12 0 17",
};

export const icon = (name, cls = "") =>
  `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${PATHS[name] || ""}"/></svg>`;

/**
 * A small flag that says which language a word is in: en beside the English word and the field it is typed into, de
 * beside the German meaning. Drawn here, because flag emoji are missing on some devices.
 */
const FLAGS = {
  en:
    '<path fill="#012169" d="M0 0h60v30H0z"/>' +
    '<path stroke="#fff" stroke-width="6" d="M0 0l60 30M60 0L0 30"/>' +
    '<path stroke="#c8102e" stroke-width="2.4" d="M0 0l60 30M60 0L0 30"/>' +
    '<path stroke="#fff" stroke-width="10" d="M30 0v30M0 15h60"/>' +
    '<path stroke="#c8102e" stroke-width="6" d="M30 0v30M0 15h60"/>',
  de: '<path d="M0 0h60v10H0z"/><path fill="#dd0000" d="M0 10h60v10H0z"/><path fill="#ffce00" d="M0 20h60v10H0z"/>',
};
export const flag = (lang) =>
  `<svg class="flag" data-lang="${lang}" viewBox="0 0 60 30" aria-hidden="true" focusable="false">${FLAGS[lang] || ""}</svg>`;
