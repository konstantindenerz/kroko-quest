// All colours of the scene in one place. Switch the mood here or with createStage(canvas, { look }).
// The values follow the stills (MOODS in 3d/render_stills.py); light strengths are scaled for real-time shading.
//   sunset: warm stripe on the horizon, turquoise neon (default)
//   night:  deep blue, small pale sun, cool neon
//   mix:    violet dusk, pink instead of orange neon
//   evening, voyage: see below
export const DEFAULT_LOOK = "sunset";

export const NEON = { turquoise: "#19e3d6", cyan: "#38b6ff", orange: "#ff8a3d", gold: "#ffc83d", pink: "#ff4f9a" };

export const LOOKS = {
  sunset: {
    // [height above the horizon as the sine of the angle, colour]
    sky: [
      [0, "#ff8f62"],
      [0.03, "#f4714c"],
      [0.075, "#b9485f"],
      [0.14, "#70357c"],
      [0.25, "#3d2877"],
      [0.5, "#1c174c"],
      [1, "#0b1030"],
    ],
    stars: 0.45,
    sun: ["#ffd84f", "#ff9c3a", "#ff5575"],
    sunScale: 1,
    sunGlow: "#ff7a3a",
    sunPower: 1,
    waterDeep: "#0b0d33",
    waterNear: "#121b4e",
    waterTint: "#1b4f86",
    haze: "#743a63",
    hemiSky: "#8f97ff",
    hemiGround: "#33205c",
    hemi: 0.6,
    key: "#f0e4ff",
    keyPower: 0.9,
    rim: "#ff9a50",
    rimPower: 0.95,
    tint: {}, // neon materials that change colour in this mood
  },
  // Later in the same evening: the sun almost gone, a golden rim, turquoise sky above it
  evening: {
    sky: [
      [0, "#ffc061"],
      [0.022, "#ec8a52"],
      [0.06, "#9a5a72"],
      [0.12, "#3f5488"],
      [0.24, "#1d3f78"],
      [0.5, "#122457"],
      [1, "#0a1233"],
    ],
    stars: 0.8,
    sun: ["#fff0a8", "#ffc447", "#f08a3c"],
    sunScale: 0.86,
    sunGlow: "#ffae42",
    sunPower: 1,
    waterDeep: "#06183a",
    waterNear: "#0b2c55",
    waterTint: "#12808c",
    haze: "#4c5a80",
    hemiSky: "#86b4ff",
    hemiGround: "#1d2b60",
    hemi: 0.62,
    key: "#e8f1ff",
    keyPower: 0.88,
    rim: "#ffc05a",
    rimPower: 0.95,
    tint: {},
  },
  // Open sea between the worlds: night, a thin warm line on the horizon, many stars
  voyage: {
    sky: [
      [0, "#b8506a"],
      [0.02, "#7d3a78"],
      [0.06, "#432a78"],
      [0.14, "#241d5e"],
      [0.3, "#141446"],
      [0.6, "#0b0f33"],
      [1, "#070a24"],
    ],
    stars: 1,
    sun: ["#fff6e0", "#ffe0b0", "#ffb98a"],
    sunScale: 0.6,
    sunGlow: "#b05a86",
    sunPower: 0.6,
    waterDeep: "#070a2a",
    waterNear: "#0d1440",
    waterTint: "#1a3f7c",
    haze: "#35205f",
    hemiSky: "#8f97ff",
    hemiGround: "#241c56",
    hemi: 0.56,
    key: "#dfe2ff",
    keyPower: 0.85,
    rim: "#ff9a70",
    rimPower: 0.8,
    tint: {},
  },
  night: {
    sky: [
      [0, "#0e5a78"],
      [0.05, "#0d3a66"],
      [0.16, "#0c2150"],
      [0.3, "#0a183e"],
      [0.45, "#081030"],
      [0.7, "#060c24"],
      [1, "#040719"],
    ],
    stars: 1,
    sun: ["#e9fffb", "#5fd9e6", "#2280c8"],
    sunScale: 0.62,
    sunGlow: "#1c86a8",
    sunPower: 0.95,
    waterDeep: "#04122e",
    waterNear: "#081f49",
    waterTint: "#0f5a80",
    haze: "#0d3a66",
    hemiSky: "#86aaff",
    hemiGround: "#122a55",
    hemi: 0.6,
    key: "#d5e3ff",
    keyPower: 0.88,
    rim: "#2fd8e0",
    rimPower: 0.8,
    tint: { orange: "#38b6ff", gold: "#8ff3ea", pink: "#19e3d6", window: "#ffc27a" },
  },
  // Highest stage of the ride. No tint: orange and turquoise tell the sharks apart
  storm: {
    sky: [
      [0, "#2b4f9a"],
      [0.03, "#2a357f"],
      [0.09, "#1f2263"],
      [0.2, "#141644"],
      [0.4, "#0b0e2e"],
      [0.7, "#070a20"],
      [1, "#040616"],
    ],
    stars: 0.35,
    sun: ["#f3f0ff", "#a9b4ff", "#6a5be0"],
    sunScale: 0.7,
    sunGlow: "#4a5ad0",
    sunPower: 0.8,
    waterDeep: "#040a24",
    waterNear: "#081538",
    waterTint: "#123f78",
    haze: "#1a2258",
    hemiSky: "#8c9cff",
    hemiGround: "#161a48",
    hemi: 0.58,
    key: "#d8dcff",
    keyPower: 0.88,
    rim: "#7a8cff",
    rimPower: 0.85,
    tint: {},
  },
  mix: {
    sky: [
      [0, "#c4468c"],
      [0.035, "#7d378c"],
      [0.1, "#472a82"],
      [0.28, "#221a5c"],
      [0.45, "#181750"],
      [0.7, "#101440"],
      [1, "#080c28"],
    ],
    stars: 0.75,
    sun: ["#ffd84f", "#ff7f6a", "#d9459f"],
    sunScale: 0.8,
    sunGlow: "#c04a96",
    sunPower: 0.95,
    waterDeep: "#0a0d33",
    waterNear: "#10184c",
    waterTint: "#24508c",
    haze: "#5a2c7a",
    hemiSky: "#949cff",
    hemiGround: "#2c1e5c",
    hemi: 0.6,
    key: "#ece3ff",
    keyPower: 0.9,
    rim: "#ff7ab0",
    rimPower: 0.8,
    tint: { orange: "#ff4f9a", gold: "#19e3d6", window: "#ffb35c" },
  },
};
// Effect colours of a look. Gold keeps its meaning (mastered, reward) in every mood.
for (const L of Object.values(LOOKS)) {
  L.hue = { ...NEON, ...L.tint, gold: NEON.gold };
  L.hue.main = L.hue.turquoise;
  L.hue.second = L.hue.orange;
}

// A look for a world: the mood with the two neon colours of its theme
export const lookOf = (theme) => {
  const L = LOOKS[theme.mood] || LOOKS[DEFAULT_LOOK];
  return { ...L, hue: { ...L.hue, main: L.hue[theme.neon[0]], second: L.hue[theme.neon[1]] } };
};

export const rgb = (h) => (typeof h === "string" ? [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) : h);
