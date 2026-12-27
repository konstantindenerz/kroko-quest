// All colours of the scene in one place. Switch the mood here or with createStage(canvas, { look }).
// The values follow the stills (MOODS in 3d/render_stills.py); light strengths are scaled for real-time shading.
//   sunset: warm stripe on the horizon, turquoise neon (default)
//   night:  deep blue, small pale sun, cool neon
//   mix:    violet dusk, pink instead of orange neon
export const DEFAULT_LOOK = "sunset";

export const NEON = { turquoise: "#19e3d6", cyan: "#38b6ff", orange: "#ff8a3d", gold: "#ffc83d", pink: "#ff4f9a" };

export const LOOKS = {
  sunset: {
    // [height above the horizon as the sine of the angle, colour]
    sky: [[0, "#ff8f62"], [0.03, "#f4714c"], [0.075, "#b9485f"], [0.14, "#70357c"], [0.25, "#3d2877"], [0.5, "#1c174c"], [1, "#0b1030"]], stars: 0.45,
    sun: ["#ffd84f", "#ff9c3a", "#ff5575"], sunScale: 1, sunGlow: "#ff7a3a", sunPower: 1,
    waterDeep: "#0b0d33", waterNear: "#121b4e", waterTint: "#1b4f86", haze: "#743a63",
    hemiSky: "#8f97ff", hemiGround: "#33205c", hemi: 0.6, key: "#f0e4ff", keyPower: 0.9, rim: "#ff9a50", rimPower: 0.95,
    tint: {},                                 // neon materials that change colour in this mood
  },
  night: {
    sky: [[0, "#0e5a78"], [0.05, "#0d3a66"], [0.16, "#0c2150"], [0.3, "#0a183e"], [0.45, "#081030"], [0.7, "#060c24"], [1, "#040719"]], stars: 1,
    sun: ["#e9fffb", "#5fd9e6", "#2280c8"], sunScale: 0.62, sunGlow: "#1c86a8", sunPower: 0.95,
    waterDeep: "#04122e", waterNear: "#081f49", waterTint: "#0f5a80", haze: "#0d3a66",
    hemiSky: "#86aaff", hemiGround: "#122a55", hemi: 0.6, key: "#d5e3ff", keyPower: 0.88, rim: "#2fd8e0", rimPower: 0.8,
    tint: { orange: "#38b6ff", gold: "#8ff3ea", pink: "#19e3d6", window: "#ffc27a" },
  },
  mix: {
    sky: [[0, "#c4468c"], [0.035, "#7d378c"], [0.1, "#472a82"], [0.28, "#221a5c"], [0.45, "#181750"], [0.7, "#101440"], [1, "#080c28"]], stars: 0.75,
    sun: ["#ffd84f", "#ff7f6a", "#d9459f"], sunScale: 0.8, sunGlow: "#c04a96", sunPower: 0.95,
    waterDeep: "#0a0d33", waterNear: "#10184c", waterTint: "#24508c", haze: "#5a2c7a",
    hemiSky: "#949cff", hemiGround: "#2c1e5c", hemi: 0.6, key: "#ece3ff", keyPower: 0.9, rim: "#ff7ab0", rimPower: 0.8,
    tint: { orange: "#ff4f9a", gold: "#19e3d6", window: "#ffb35c" },
  },
};
// Effect colours of a look. Gold keeps its meaning (mastered, reward) in every mood.
for (const L of Object.values(LOOKS)) L.hue = { ...NEON, ...L.tint, gold: NEON.gold };

export const rgb = h => typeof h === "string" ? [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255) : h;
