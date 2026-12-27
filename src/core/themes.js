/**
 * The look of a world. A world file may set any of these fields in `theme`; missing ones come from the defaults.
 * Only names are listed here. Colours of the moods live in src/stage/palette.js, models and emblems in src/stage/.
 */
export const THEME = {
  /** Sky, sun or moon, water and light */
  mood: ["sunset", "evening", "night", "mix"],
  /** Two neon colours: the first for frames and water, the second for the emblem and the name sign */
  neon: ["turquoise", "cyan", "orange", "gold", "pink"],
  /** The island that stands out on every map and carries the world in the selection */
  landmark: ["lighthouse", "hotel", "pool", "bar"],
  /** Large neon figure beside the landmark */
  emblem: ["mast", "shapes", "arch", "palm", "wave"],
  /** How the four islands are spread */
  layout: ["wave", "arc"],
};

const DEFAULTS = [
  { mood: "sunset", neon: ["cyan", "orange"], landmark: "bar", emblem: "palm", layout: "wave" },
  { mood: "evening", neon: ["turquoise", "orange"], landmark: "pool", emblem: "wave", layout: "arc" },
  { mood: "mix", neon: ["cyan", "gold"], landmark: "hotel", emblem: "arch", layout: "wave" },
];

/** Complete theme of a world. no: position within the subject, so that worlds without a theme still differ. */
export const themeOf = (world) => ({ ...DEFAULTS[((world.no || 1) - 1) % DEFAULTS.length], ...world.theme });

/** Problems of a theme as a list of texts, empty means fine. */
export function themeProblems(theme) {
  if (theme === undefined) return [];
  if (!theme || typeof theme !== "object" || Array.isArray(theme)) return ["theme must be an object"];
  const out = [];
  for (const [key, value] of Object.entries(theme)) {
    if (!THEME[key]) out.push(`theme.${key} is not known, use ${Object.keys(THEME).join(", ")}`);
    else if (key === "neon") {
      if (!Array.isArray(value) || value.length !== 2 || !value.every((v) => THEME.neon.includes(v)))
        out.push(`theme.neon needs two of ${THEME.neon.join(", ")}`);
    } else if (!THEME[key].includes(value)) out.push(`theme.${key} „${value}“ is not one of ${THEME[key].join(", ")}`);
  }
  return out;
}
