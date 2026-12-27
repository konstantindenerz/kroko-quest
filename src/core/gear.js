/** How far the player is on the way to a wearable part. The parts themselves are listed in rewards.js. */
import { worldState } from "./progress.js";
import { GEAR } from "./rewards.js";

/**
 * Returns { have, of, unit } with unit "chests", "world" (islands passed) or "gold" (golden islands), taken from the
 * world that is furthest.
 */
export function gearProgress(cat, p, id) {
  const [unit, goal] = Object.entries(GEAR.find((g) => g.id === id).need)[0];
  if (unit === "chests") return { unit, have: Math.min(goal, Object.keys(p.rw.chests).length), of: goal };
  return Object.values(cat.worlds)
    .map((world) => {
      const islands = world.levels.flatMap((level) => level.islands);
      const passed = (st) => (p.st[st.id]?.stars || 0) > 0;
      if (unit === "gold")
        return { unit, have: islands.filter((st) => p.st[st.id]?.perfect).length, of: islands.length };
      // Passed islands only count as a whole world together with the finale
      return {
        unit,
        have: worldState(p, world).done ? islands.length + 1 : [...islands, world.finale].filter(passed).length,
        of: islands.length + 1,
      };
    })
    .reduce((best, x) => (x.have / x.of > best.have / best.of ? x : best));
}
