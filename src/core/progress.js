/** Learning state, task selection, running round and round log. */
import { shuffle } from "./util.js";
import { givesAway } from "./english.js";
import { belongsTo, subjectOf } from "./catalog.js";
import { hasNewWords, learnRound, otherGroups, reviewWords, shownIn } from "./learn.js";

/* Learning state per item or skill */

/** c = correct days, d = last correct day, w = mistakes, lw = day of the last mistake. */
export function markRecord(its, id, ok, today) {
  const r = its[id] || (its[id] = { c: 0, d: 0, w: 0 });
  if (!ok) {
    r.w++;
    r.lw = today;
    r.c = 0;
    r.d = 0;
  } else if (r.d !== today && r.lw !== today) {
    r.c++;
    r.d = today;
  }
  return r;
}

const isOpen = (r) => !!r && r.w > 0 && r.c < 3;
const restedToday = (r, today) => !r || (r.d !== today && r.lw !== today);

/** Open mistakes of a subject. */
export const openIds = (cat, p, subj) => Object.keys(p.it).filter((id) => isOpen(p.it[id]) && belongsTo(cat, subj, id));

/** Open mistakes that have not come up today, oldest first. */
export const dueIds = (cat, p, subj, today) =>
  openIds(cat, p, subj)
    .filter((id) => restedToday(p.it[id], today))
    .sort((a, b) => (p.it[a].lw || 0) - (p.it[b].lw || 0));

/* Selecting tasks */

let chainNo = 0;

/** Calls a maths generator. Several tasks from one call stay together as a chain and share the scene. */
export function expand(skill, st) {
  const made = skill.gen();
  const list = (Array.isArray(made) ? made : [made]).slice(0, 5);
  const chain = list.length > 1 ? ++chainNo : 0;
  let scene = null;
  return list.map((raw, ci) => {
    const it = { ...raw };
    if (it.scene) scene = it.scene;
    else if (scene) it.scene = scene;
    return { ...it, ma: true, key: skill.key, id: skill.key, topic: skill.tag || st.name, sid: st.id, chain, ci };
  });
}

/** Skills with an open mistake first, then new ones, then shaky ones; known on three days comes last. */
function skillRank(r, today) {
  if (!r) return 1;
  if (r.w > 0 && r.c < 3) return 0;
  if (r.c >= 3) return 4;
  return r.d === today ? 3 : 2;
}

function skillRound(st, its, today) {
  const out = [];
  for (const g of st.groups) {
    const order = shuffle(g.skills).sort((a, b) => skillRank(its[a.key], today) - skillRank(its[b.key], today));
    let count = 0;
    const add = (skill, force) => {
      const items = expand(skill, st);
      if (!force && count && items.length > g.n - count) return;
      out.push(...items);
      count += items.length;
    };
    for (const skill of order) if (count < g.n) add(skill, false);
    for (let k = 0; count < g.n && order.length && k < g.n * 2; k++) add(order[k % order.length], true);
  }
  return out;
}

export const bossRound = (st) => (st.boss || []).flatMap((skill) => expand(skill, st));

/**
 * Groups without tasks that need a voice. Their places go to other tasks of the island, so the round keeps its
 * length.
 */
function readableGroups(st) {
  const groups = st.groups.map((g) => ({ ...g, items: g.items.filter((it) => !givesAway(it)) }));
  let missing = 0;
  for (const g of groups) {
    missing += Math.max(0, g.n - g.items.length);
    g.n = Math.min(g.n, g.items.length);
  }
  for (const g of groups) {
    const more = Math.min(missing, g.items.length - g.n);
    g.n += more;
    missing -= more;
  }
  return groups.filter((g) => g.n);
}

/** How many typed tasks of a vocabulary island were right at the first try and not wrong since. */
export function wordState(p, st) {
  const typed = st.groups.flatMap((g) => g.items || []).filter((it) => it.t === "v");
  return { known: typed.filter((it) => p.it[it.id]?.c > 0).length, all: typed.length };
}

/** Vocabulary islands (learn: true) turn gold only when every word is known. */
export const isGoldRound = (p, st, miss) => {
  if (miss) return false;
  if (!st.learn) return true;
  const { known, all } = wordState(p, st);
  return known === all;
};

/** Order on a vocabulary island: what is not known yet first, today's mistakes after that, then the least practised. */
const learnRank = (r, today) => (!r ? 0 : r.c > 0 ? 1 + r.c : r.lw === today ? 1 : 0);

/** n tasks of a group. Recently seen ones return only when the pool is used up. */
function draw(g, seen, n) {
  let fresh = shuffle(g.items.filter((it) => !seen.has(it.id)));
  if (fresh.length < n) {
    g.items.forEach((it) => seen.delete(it.id));
    fresh = fresh.concat(shuffle(g.items.filter((it) => !fresh.includes(it))));
  }
  return fresh.slice(0, n);
}

/**
 * Round of fixed items. While a vocabulary island has words that were never shown, the round introduces the next ones
 * and asks only for words that have had their card, see learn.js.
 */
function itemRound(st, p, today, { listening = true } = {}) {
  const seen = new Set(p.seen[st.id] || []);
  const groups = listening ? st.groups : readableGroups(st);
  const keep = (out) => {
    p.seen[st.id] = [...seen, ...out.filter((it) => !it.card && !it.of).map((it) => it.id)];
    return out.map((it) => ({ ...it }));
  };
  if (hasNewWords(p, st)) {
    const others = otherGroups(groups).flatMap((g) => draw(g, seen, 1));
    return keep(learnRound(st, p, today, others));
  }
  const out = [];
  for (const g of groups) {
    if (st.learn && g.items.some((it) => it.t === "v")) {
      const rank = (it) => learnRank(p.it[it.id], today);
      out.push(
        ...shuffle(g.items)
          .sort((a, b) => rank(a) - rank(b))
          .slice(0, g.n),
      );
      continue;
    }
    out.push(...draw(g, seen, g.n));
  }
  return keep(st.groups.length > 1 ? out : shuffle(out));
}

/** listening: false when the device has no voice. */
export const stationRound = (st, p, today, options) =>
  st.groups.some((g) => g.skills) ? skillRound(st, p.it, today) : itemRound(st, p, today, options);

/**
 * Daily mix of fixed items: old mistakes first, then learned words until they are sure, then at most two new ones per
 * topic. A word that never had its card is not asked here either.
 */
function itemMix(cat, p, world, today, { listening = true } = {}) {
  const mistakes = dueIds(cat, p, world.subj, today)
    .filter((id) => cat.items[id] && (listening || !givesAway(cat.items[id])))
    .slice(0, 8)
    .map((id) => cat.items[id]);
  const due = mistakes.concat(reviewWords(p, world, today).filter((it) => !mistakes.includes(it)));
  const rec = (it) => p.it[it.id] || {};
  const played = world.stations
    .filter((st) => p.st[st.id])
    .flatMap((st) => st.groups.flatMap((g) => g.items || []).filter(shownIn(p, st)));
  // Vocabulary already played joins the mix so that it returns even without a mistake.
  const pool = shuffle(world.mix.concat(played.filter((it) => it.t === "v" && (listening || !givesAway(it)))));
  const perTag = {};
  const fill = [];
  for (const it of pool) {
    if (due.includes(it) || rec(it).c >= 3 || rec(it).d === today) continue;
    const tag = it.tag || it.topic;
    perTag[tag] = (perTag[tag] || 0) + 1;
    if (perTag[tag] <= 2) fill.push(it);
  }
  const want = Math.max(0, 12 - due.length);
  return shuffle(due.concat(fill.slice(0, want))).map((it) => ({ ...it }));
}

/** Daily mix of skills: old mistakes, then skills of islands without gold, otherwise boss tasks to stay warm. */
function skillMixKeys(cat, p, world, today) {
  const its = p.it;
  const rec = (k) => its[k] || {};
  const rested = (k) => rec(k).d !== today && rec(k).lw !== today;
  const isGold = (st) => !!p.st[st.id]?.perfect;
  const due = dueIds(cat, p, world.subj, today)
    .filter((id) => cat.skills[id])
    .slice(0, 6);
  const want = 10 - due.length;
  const perIsland = {};
  const fill = [];
  const open = shuffle(
    Object.keys(cat.skills).filter((k) => {
      const { st } = cat.skills[k];
      return st.world === world.id && !due.includes(k) && !isGold(st) && !(rec(k).c >= 3) && rested(k);
    }),
  ).sort((a, b) => skillRank(its[a], today) - skillRank(its[b], today));
  for (const k of open) {
    const sid = cat.skills[k].st.id;
    perIsland[sid] = (perIsland[sid] || 0) + 1;
    if (perIsland[sid] <= 2 && fill.length < want) fill.push(k);
  }
  const floor = Math.min(want, 6);
  if (fill.length < floor) {
    const warm = shuffle(
      world.stations.filter((st) => isGold(st) && (st.boss || []).length).map((st) => shuffle(st.boss)[0].key),
    ).filter((k) => !due.includes(k) && !fill.includes(k) && rested(k));
    fill.push(...warm.slice(0, floor - fill.length));
  }
  return shuffle(due.concat(fill));
}

export function mixRound(cat, p, world, today, options) {
  if (!world.math) return itemMix(cat, p, world, today, options);
  return skillMixKeys(cat, p, world, today).flatMap((k) => expand(cat.skills[k].skill, cat.skills[k].st));
}

/** The finale: sections of the content as one task list with section numbers. */
export function finaleRound(cat, world, { listening = true } = {}) {
  const out = [];
  world.finale.build({ listening }).forEach((section, sec) => {
    let scene = null;
    for (const raw of section.items || []) {
      const it = { ...raw, part: section.name, sec };
      if (world.math) {
        if (it.scene?.k === "read") scene = it.scene;
        else if (!it.scene && scene) it.scene = scene;
        const known = cat.skills[it.key];
        Object.assign(it, {
          ma: true,
          id: it.key || "",
          topic: known ? known.skill.tag : it.tag || section.name,
          sid: known?.st.id,
        });
      } else {
        const known = cat.items[it.id];
        Object.assign(it, {
          id: it.id || "",
          topic: it.topic || section.name,
          sid: it.sid || known?.sid,
          rule: it.rule || "",
        });
      }
      out.push(it);
    }
  });
  return out;
}

/** After a mistake: same kind, new numbers. Chains return unchanged. */
export function retryOf(cat, raw) {
  const known = raw.ma && cat.skills[raw.key];
  let fresh = null;
  if (known && !raw.chain) fresh = expand(known.skill, known.st)[0];
  return { ...(fresh || raw), retry: true };
}

/* Running round */

/**
 * Saved after every answer so that a reload costs nothing. i is the task to continue with.
 * Fixed items are stored by id only, generated ones completely.
 */
export function packRun(G, i, extra = {}) {
  return {
    ts: Date.now(),
    world: G.world.id,
    sid: G.st.id,
    mode: G.mode,
    i,
    total: G.total,
    miss: G.miss,
    streak: G.streak,
    wrong: G.wrong,
    byTopic: G.byTopic,
    gain: G.gain,
    rev: !!G.revShown,
    end: G.end || 0,
    writing: !!G.writing,
    text: G.text || "",
    ...extra,
    q: G.queue.map((it) =>
      it.ma || G.mode === "exam" ? it : { id: it.id, retry: it.retry ? 1 : 0, ...(it.role ? { role: it.role } : {}) },
    ),
  };
}

export function unpackRun(run, findItem) {
  if (!run || run.off || !Array.isArray(run.q)) return null;
  let i = run.i | 0;
  let total = run.total | 0;
  const queue = [];
  run.q.forEach((x, k) => {
    const whole = x && x.t;
    const base = whole ? x : x && findItem(x.id);
    if (!base) {
      if (k < (run.i | 0)) i--;
      if (k < (run.total | 0)) total--;
      return;
    }
    queue.push({ ...base, ...(x.retry ? { retry: true } : {}), ...(!whole && x.role ? { role: x.role } : {}) });
  });
  return queue.length ? { ...run, queue, i: Math.max(0, i), total: Math.max(1, total) } : null;
}

export const closedRun = () => ({ off: true, ts: Date.now() });

/* Log */

export const LOG_MAX = 60;

/**
 * One entry per finished round: t time, s subject, id island or "mix", k kind (isl, boss, mix, exam, text),
 * ok of n at the first try, miss missed items or skills.
 */
export function addLog(p, entry) {
  const miss = [...new Set((entry.miss || []).filter(Boolean))].slice(0, 12);
  p.log = (p.log || []).concat([{ t: Date.now(), ...entry, miss }]).slice(-LOG_MAX);
}

/* Stars and worlds */

export const starsFor = (miss) => (miss === 0 ? 3 : miss <= 2 ? 2 : 1);

export function awardStars(p, id, stars, perfect) {
  const old = p.st[id] || { stars: 0 };
  p.st[id] = { stars: Math.max(old.stars | 0, stars), perfect: !!(old.perfect || perfect) };
}

const starsOf = (p, st) => Math.max(0, Math.min(3, p.st[st.id]?.stars | 0));
const sum = (list) => list.reduce((a, b) => a + b, 0);

export function levelState(p, level) {
  const stars = level.islands.map((st) => starsOf(p, st));
  return {
    done: stars.every((n) => n > 0),
    gold: level.islands.every((st) => p.st[st.id]?.perfect),
    stars: sum(stars),
    max: level.islands.length * 3,
  };
}

export function worldState(p, world) {
  const levels = world.levels.map((l) => levelState(p, l));
  const finaleDone = starsOf(p, world.finale) > 0;
  const current = levels.findIndex((l) => !l.done);
  return {
    levels,
    finaleDone,
    done: finaleDone && levels.every((l) => l.done),
    gold: levels.every((l) => l.gold),
    started: levels.some((l) => l.stars > 0) || finaleDone,
    stars: sum(levels.map((l) => l.stars)) + starsOf(p, world.finale),
    max: sum(levels.map((l) => l.max)) + 3,
    current: current < 0 ? world.levels.length - 1 : current,
  };
}

export const subjectStars = (cat, p, subj) => sum(subjectOf(cat, subj).worlds.map((w) => worldState(p, w).stars));

/** The world to continue in: last chosen, otherwise the first unfinished one. */
export function currentWorld(cat, p, subj) {
  const { worlds } = subjectOf(cat, subj);
  return worlds.find((w) => w.id === p.world?.[subj]) || worlds.find((w) => !worldState(p, w).done) || worlds.at(-1);
}

/** The next sensible island of a level: new ones, then the finale, then those without gold. */
export function nextStation(p, world, levelIndex) {
  const { islands } = world.levels[levelIndex];
  const isLast = levelIndex === world.levels.length - 1;
  return (
    islands.find((st) => !p.st[st.id]) ||
    (isLast && !p.st[world.finale.id] ? world.finale : null) ||
    islands.find((st) => !p.st[st.id]?.perfect) ||
    (isLast ? world.finale : islands[0])
  );
}
