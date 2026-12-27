// Gestures towards the player: which one, and when. No engine here, only names and seconds, so it can be tested alone.
// The clips come from 3d/kroko_gestures.py; Kroko turns to the camera while his legs keep surfing.

/** When a gesture may be shown, and which ones fit. */
export const SETS = {
  start: ["shaka", "salute", "point", "pistols"], // a round begins
  right: ["thumbsup", "pistols", "shaka", "wink", "nod"], // after a right answer, in turn with the stunts
  streak: ["wink", "pistols", "salute", "shaka"], // after the stunt for 3, 5 or 8 in a row
  wrong: ["cheerup"], // never mind, on we go
  map: ["point", "salute", "shaka", "wink", "nod"], // waiting on the map
  quiet: ["nod", "wink", "shaka", "thumbsup"], // the player has not touched anything for a while
};
export const GESTURES = [...new Set(Object.values(SETS).flat())];
/** Seconds. gap: least pause after any gesture, so that there is time to read. */
export const TIMES = {
  gap: 8,
  start: 0.5,
  streak: 0.25,
  wrong: 1.3,
  wrongGap: 25,
  late: 4,
  map: [6, 9],
  mapNext: [15, 24],
  quiet: [20, 30],
  typing: 2.5,
};
const CALM = "look";

/**
 * calm: reduced motion, then he only looks over quietly. All times are real seconds, handed in by the stage; nothing
 * counts frames.
 * tick(now, free) returns the name of the gesture to start now, or null. free: he surfs, no stunt, no flight, no
 * other clip.
 */
export function createGestures({ calm = false, random = Math.random } = {}) {
  const between = ([a, b]) => a + random() * (b - a),
    seen = new Map();
  let now = 0,
    last = "",
    ended = -Infinity,
    touched = -Infinity,
    comforted = -Infinity,
    wish = null,
    place = "",
    due = Infinity,
    turn = 0,
    count = 0;

  /** Never the same one twice in a row; those not seen for the longest time come first. */
  function pick(set) {
    if (calm) return CALM;
    const list = SETS[set].filter((n) => n !== last);
    if (!list.length) return null;
    const age = (n) => seen.get(n) ?? -1,
      sorted = list.map((n) => [age(n), random(), n]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    return sorted[Math.floor(random() * Math.min(2, sorted.length))][2];
  }
  const typing = () => now - touched < TIMES.typing;
  const ask = (set, delay) => {
    wish = { set, at: now + delay, until: now + delay + TIMES.late };
  };
  const wait = (first) => {
    due = now + between(place === "map" ? (first ? TIMES.map : TIMES.mapNext) : TIMES.quiet);
  };

  return {
    get last() {
      return last;
    },
    get due() {
      return due;
    },
    get wish() {
      return wish?.set || null;
    },
    /** He has arrived: "map", "play", or "" for places without gestures. fresh: a round begins. */
    enter(where, { fresh = false } = {}) {
      place = where;
      wish = null;
      if (!place) {
        due = Infinity;
        return;
      }
      wait(true);
      if (fresh) {
        turn = 0;
        ask("start", TIMES.start);
      }
    },
    /** The player types: whatever is planned is dropped, and the quiet time starts again. */
    input() {
      touched = now;
      wish = null;
      if (place) wait(true);
    },
    /** A tap ends the quiet time but is no reason to drop the answer to it. */
    touch() {
      if (place) wait(true);
    },
    /**
     * A right answer. Returns true if a stunt should celebrate it, false if a gesture does.
     * raised: the streak has just reached the next step; small: right only after a second try.
     */
    right({ raised = false, small = false } = {}) {
      if (place) wait(true);
      wish = null;
      if (calm) return true;
      if (raised) {
        turn = 1;
        ask("streak", TIMES.streak);
        wish.until += 2;
        return true;
      }
      if (small || !place || now - ended < TIMES.gap || turn++ % 2 === 0) return true;
      wish = { set: "right", at: now, until: now + 1, answer: true };
      return false;
    },
    wrong() {
      if (place) wait(true);
      wish = null;
      if (calm || now - comforted < TIMES.wrongGap) return;
      ask("wrong", TIMES.wrong);
    },
    /** The player goes on: nothing is caught up on. */
    cancel() {
      wish = null;
    },
    tick(time, free) {
      now = time;
      if (!place) return null;
      if (wish && now > wish.until) wish = null;
      if (!free) return null;
      let set = null;
      const rested = now - ended >= TIMES.gap;
      if (wish && now >= wish.at) {
        if (wish.answer || (rested && !typing())) set = wish.set;
      } else if (!wish && now >= due) {
        if (!rested || typing()) due = now + 1;
        else set = place === "map" ? "map" : "quiet";
      }
      if (!set) return null;
      const name = pick(set);
      wish = null;
      wait(false);
      if (!name) return null;
      if (set === "wrong") comforted = now;
      last = name;
      seen.set(name, ++count);
      ended = now;
      return name;
    },
    /** The gesture that is running takes this long; the pause counts from its end. */
    busy(seconds) {
      ended = now + seconds;
    },
  };
}
