/** Learning report: evaluates a profile for one subject. Read-only and without texts; the UI phrases the result. */
import { dayOf, daysUntil } from "./util.js";
import { belongsTo, MIX_ID, subjectOf } from "./catalog.js";
import { subjectStars, worldState } from "./progress.js";
import { rightOf } from "./english.js";

const uniq = (list) => [...new Set(list.filter(Boolean))];

/** Not yet correct on a later day first, then the most recent mistake, then the number of mistakes. */
const byNeed = (a, b) => a.tier - b.tier || b.last - a.last || b.mistakes - a.mistakes;

function describe(cat, id) {
  const known = cat.skills[id];
  if (known) return { label: known.skill.tag || known.st.name, sid: known.st.id };
  const it = cat.items[id];
  return it && { label: it.topic, sid: it.sid === MIX_ID ? "" : it.sid, q: it.q, sol: rightOf(it) };
}

/** Open mistakes, grouped by topic and island. */
function weakSpots(cat, its, ids) {
  const groups = {};
  for (const id of ids) {
    const r = its[id];
    const info = describe(cat, id);
    const key = `${info.sid}|${info.label}`;
    const g = groups[key] || (groups[key] = { label: info.label, sid: info.sid, mistakes: 0, last: 0, since: Infinity, items: [] });
    g.mistakes += r.w;
    g.last = Math.max(g.last, r.lw || 0);
    g.since = Math.min(g.since, r.c || 0);
    if (info.q) g.items.push({ q: info.q, sol: info.sol, w: r.w, lw: r.lw || 0 });
  }
  return Object.values(groups)
    .map((g) => ({
      ...g,
      tier: g.since > 0 ? 1 : 0,
      count: Math.max(1, g.items.length),
      items: g.items.sort((a, b) => b.w - a.w || b.lw - a.lw).slice(0, 2),
    }))
    .sort(byNeed);
}

/** The weakest part of a finale, null if every part is complete. */
const weakestPart = (parts) =>
  parts.filter((x) => x.n && x.ok < x.n).reduce((low, x) => (!low || x.ok / x.n < low.ok / low.n ? x : low), null);

function nextSteps({ weak, exams, fresh }) {
  const steps = [];
  const used = new Set();
  const add = (key, step) => {
    if (steps.length < 3 && !used.has(key)) {
      used.add(key);
      steps.push(step);
    }
  };
  for (const sid of uniq(weak.map((x) => x.sid)).slice(0, 2)) {
    add(sid, { k: "repeat", sid, labels: uniq(weak.filter((x) => x.sid === sid).map((x) => x.label)).slice(0, 3) });
  }
  const loose = uniq(weak.filter((x) => !x.sid).map((x) => x.label)).slice(0, 3);
  if (loose.length) add(MIX_ID, { k: "mix", labels: loose });
  const low = exams[0]?.worst;
  if (low && low.ok / low.n < 0.75) add(low.sid || "part", { k: "part", part: low });
  if (fresh.length) add(fresh[0].id, { k: "fresh", sid: fresh[0].id });
  else if (!exams.length) add("finale", { k: "finale" });
  return steps.length ? steps : [{ k: "none" }];
}

export function reportModel(cat, p, subj, today) {
  const { worlds } = subjectOf(cat, subj);
  const stations = worlds.flatMap((w) => w.stations);
  const states = worlds.map((w) => worldState(p, w));
  const ids = Object.keys(p.it).filter((id) => belongsTo(cat, subj, id));
  const log = p.log.filter((e) => e && e.s === subj);
  const exams = worlds
    .flatMap((w) => (p.exams[w.id] || []).map((e) => ({ ...e, world: w.id, worst: weakestPart(e.parts || []) })))
    .sort((a, b) => b.day - a.day);
  const weak = weakSpots(cat, p.it, ids.filter((id) => p.it[id].w > 0 && p.it[id].c < 3));
  const playedIds = new Set(log.map((e) => e.id));
  const startedWorlds = new Set(worlds.filter((w, i) => states[i].started || i === 0).map((w) => w.id));
  // Untouched islands are listed only for worlds in use, otherwise future worlds would flood the report.
  const fresh = stations.filter((st) => startedWorlds.has(st.world) && !p.st[st.id] && !playedIds.has(st.id));
  const lastDay = Math.max(
    0, p.days[subj] || 0,
    ...ids.map((id) => Math.max(p.it[id].d || 0, p.it[id].lw || 0)),
    ...exams.map((e) => e.day || 0),
    ...log.map((e) => dayOf(e.t)),
  );
  const rounds = log.slice(-10).reverse().map((e) => {
    const labels = uniq((e.miss || []).map((id) => describe(cat, id)?.label));
    return { ...e, labels: labels.slice(0, 3), more: Math.max(0, labels.length - 3) };
  });
  const enough = ids.length >= 8 || exams.length > 0 || log.length > 0 || states.some((s) => s.started);
  return {
    subj,
    stars: subjectStars(cat, p, subj),
    maxStars: states.reduce((n, s) => n + s.max, 0),
    gold: stations.filter((st) => p.st[st.id]?.perfect),
    islands: stations.length,
    worldsDone: states.filter((s) => s.done).length,
    worlds: worlds.length,
    lastDay: lastDay || null,
    date: p.dates[subj] || "",
    daysLeft: daysUntil(p.dates[subj], today),
    weak: weak.slice(0, 8),
    weakMore: Math.max(0, weak.length - 8),
    fixed: uniq(ids.filter((id) => p.it[id].w > 0 && p.it[id].c >= 3).map((id) => describe(cat, id).label)),
    fresh,
    exams: exams.slice(0, 4),
    rounds,
    enough,
    steps: enough ? nextSteps({ weak, exams, fresh }) : [],
  };
}
