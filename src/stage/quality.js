// Quality levels, best first, and the rules that pick one.
export const LEVELS = [
  { tier: "high", dpr: 2, glow: 0.5, lights: 12, sparks: 1, beams: true, occlude: true, bloom: true },
  { tier: "high", dpr: 1.6, glow: 0.4, lights: 10, sparks: 0.8, beams: true, occlude: true },
  { tier: "medium", dpr: 1.3, glow: 0.3, lights: 7, sparks: 0.6, beams: true, occlude: false },
  { tier: "medium", dpr: 1, glow: 0.25, lights: 5, sparks: 0.4, beams: false, occlude: false },
  // Pixels drawn while the camera rests, during a stunt or surf ride, and during a flight. An absolute budget, so a
  // larger screen costs no more. At 1280 x 720 this is 80, 72 and 57 % of each side.
  {
    tier: "low",
    dpr: 1.5,
    glow: 0,
    lights: 8,
    sparks: 0.3,
    beams: true,
    occlude: false,
    cheap: true,
    rest: 590e3,
    ride: 480e3,
    fly: 300e3,
    maxSparks: 420,
  },
  {
    tier: "low",
    dpr: 1.5,
    glow: 0,
    lights: 6,
    sparks: 0.22,
    beams: false,
    occlude: false,
    cheap: true,
    rest: 400e3,
    ride: 330e3,
    fly: 230e3,
    maxSparks: 300,
  },
];
export const LOW = LEVELS.findIndex((l) => l.cheap),
  LAST = LEVELS.length - 1;

/** Least seconds between two frames. half: every second frame of a 60 Hz screen. */
export const PACE = { full: 1 / 100, half: 1 / 34, typing: 1 / 16 };
/** The scene pauses this long (ms) after a key press, so that the letter is painted first. */
export const KEY_PAUSE = 110;

export function chipOf(gl) {
  try {
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    return String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || "");
  } catch {
    return "";
  }
}
/** V3D: Raspberry Pi 4 and 5. */
export const isSmallChip = (chip) => /\bV3D\b/i.test(chip);

export function firstLevel({ chip = "", cores = 8, coarse = false } = {}) {
  return isSmallChip(chip) ? LOW : cores <= 4 ? 2 : coarse ? 1 : 0;
}

/** Buffer scale for a window of w x h CSS pixels, and the share of each side used for rides and flights. */
export function bufferSize(level, w, h, ratio = 1) {
  const q = LEVELS[level],
    full = Math.min(ratio, q.dpr);
  if (!q.cheap) return { scale: full, ride: 1, fly: 1 };
  const scale = Math.min(full, Math.sqrt(q.rest / (w * h)));
  const share = (pixels) => Math.min(1, Math.sqrt(pixels / (w * h)) / scale);
  return { scale, ride: share(q.ride), fly: share(q.fly) };
}

/**
 * Decides once per second. sample(fps) returns the level that should be used now.
 * High and medium aim at 60 fps. The low level is locked to 30 and only counts as slow well below that.
 */
export function createGovernor(start) {
  let level = start,
    slow = 0,
    wait = 2.5,
    drop = null,
    held = false;
  return {
    get level() {
      return level;
    },
    set(l) {
      level = l;
      slow = 0;
      wait = 2;
    },
    pause(s = 1) {
      slow = 0;
      wait = Math.max(wait, s);
    },
    sample(fps) {
      if (wait > 0) {
        wait -= 1;
        return level;
      }
      if (held && level < LOW && fps >= 26) return level;
      const to = level + 1,
        least = level >= LOW ? 26 : 47;
      slow = fps < least ? slow + 1 : 0;
      if (slow < (level >= LOW || to === LOW ? 3 : 2) || level === LAST) return level;
      // A browser capped at 30 fps (battery saver) gains nothing from a lower level: go back once and stay
      if (drop && level < LOW && fps > 27 && fps < 32 && fps < drop.fps * 1.08) {
        held = true;
        this.set(drop.level);
        return level;
      }
      // The low level is locked to 30 fps: no gain for a device that already reaches it
      if (to === LOW && fps >= 28) {
        slow = 0;
        return level;
      }
      drop = drop && fps < drop.fps * 1.08 ? drop : { level, fps };
      this.set(level < LOW && fps < 14 ? LOW : level < LOW - 1 && fps < 25 ? level + 2 : to);
      return level;
    },
  };
}
