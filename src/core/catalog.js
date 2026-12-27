/** Turns the content into an index: worlds, islands, items and skills with stable ids. */
import { hash } from "./util.js";
import { rightOf } from "./english.js";

export const MIX_ID = "mix";

/** Words are typed, never assembled from letter tiles. */
function spelled(it) {
  if (!(it.t === "b" && it.letters)) return it;
  const { letters, cap, x, extra, ...rest } = it;
  return { ...rest, t: "v", ans: [rightOf(it)] };
}

export function buildCatalog(subjects, extras = {}) {
  const cat = { subjects: [], worlds: {}, stations: {}, items: {}, skills: {} };

  let subj = "";
  function register(raw, sid, topic, rule) {
    const say = (raw.scene && raw.scene.say) || "";
    let id = raw.id || `${sid}.${hash(`${raw.t}|${raw.q}|${rightOf(raw)}|${say}`)}`;
    while (cat.items[id]) id += "x";
    const it = { ...spelled(raw), id, sid, subj, topic: raw.topic || topic, rule: raw.rule || rule || "" };
    cat.items[id] = it;
    return it;
  }

  for (const subject of subjects) {
    subj = subject.id;
    const sub = { id: subject.id, name: subject.name, worlds: [] };
    subject.worlds.forEach((w, wi) => {
      const more = extras[w.id] || {};
      const world = { ...w, subj: subject.id, no: wi + 1, extras: more, stations: [], levels: [] };
      w.levels.forEach((level, li) => {
        const islands = level.islands.map((st) => {
          const station = { ...st, world: w.id, subj: subject.id, level: li, no: world.stations.length + 1 };
          station.groups = (st.groups || []).map((g) =>
            g.items ? { ...g, items: g.items.map((it) => register(it, st.id, st.name, g.rule)) } : g,
          );
          for (const skill of station.groups.flatMap((g) => g.skills || []).concat(st.boss || [])) {
            if (!cat.skills[skill.key]) cat.skills[skill.key] = { skill, st: station };
          }
          world.stations.push(station);
          cat.stations[st.id] = station;
          return station;
        });
        world.levels.push({ ...level, index: li, no: li + 1, key: `${w.id}.${li + 1}`, islands });
      });
      world.math = world.stations.some((st) => st.groups.some((g) => g.skills));
      world.mix = (more.mix || []).map((it) => register(it, MIX_ID, it.topic || ""));
      // Pools that only the finale draws from: known here so that a mistake there returns in the daily mix.
      for (const it of more.language || []) register(it, MIX_ID, "");
      for (const text of more.reading || []) for (const it of text.items) register(it, MIX_ID, "Reading");
      world.finale = { ...w.finale, world: w.id, subj: subject.id, finale: true };
      cat.stations[w.finale.id] = world.finale;
      cat.worlds[w.id] = world;
      sub.worlds.push(world);
    });
    cat.subjects.push(sub);
  }
  return cat;
}

export const subjectOf = (cat, id) => cat.subjects.find((s) => s.id === id) || cat.subjects[0];

/** Does a remembered item or skill belong to this subject? */
export function belongsTo(cat, subj, id) {
  if (cat.skills[id]) return cat.skills[id].st.subj === subj;
  return cat.items[id]?.subj === subj;
}
