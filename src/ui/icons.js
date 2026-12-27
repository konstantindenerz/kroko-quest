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
  flame: "M12 3c1 4 5.5 6 5.5 11a5.5 5.5 0 0 1-11 0c0-2 1-3.5 2.2-4.5.300 1.5 1 2.3 1.8 2.5-.5-3 .5-6.5 1.5-9z",
  play: "M8 5l11 7-11 7z",
  pause: "M8 5v14M16 5v14",
  left: "M15 5l-7 7 7 7",
  right: "M9 5l7 7-7 7",
  up: "M5 15l7-7 7 7",
  check: "M5 12.5l4.5 4.5L19 7.5",
  close: "M6 6l12 12M18 6L6 18",
  erase: "M9 5h11v14H9l-6-7zM12 9.5l5 5M17 9.5l-5 5",
  pen: "M4 20l1-4.5L16 4.5l3.5 3.5-11 11z",
  bin: "M5 7h14M9.5 7V4.5h5V7M7 7l1 13h8l1-13",
  report: "M5 20V10M12 20V4M19 20v-7",
  down: "M12 4v11M7 10.5l5 5 5-5M5 20h14",
  load: "M12 16V5M7 9.5l5-5 5 5M5 20h14",
  gear: "M3 9.5h5l1.5 4a3 3 0 0 1-6 0zM21 9.5h-5l-1.5 4a3 3 0 0 0 6 0zM8 9.5h8",
  world: "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM3.5 12h17M12 3.5c5 5 5 12 0 17M12 3.5c-5 5-5 12 0 17",
};

export const icon = (name, cls = "") =>
  `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${PATHS[name] || ""}"/></svg>`;
