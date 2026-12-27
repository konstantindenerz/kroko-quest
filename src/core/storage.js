/** Saved state: load, save, merge, export and import. */
import { freshRewards } from "./rewards.js";
import { LOG_MAX } from "./progress.js";

export const KEY = "kroko-quest-v1";
export const APP = "kroko-quest";
export const NAME_MAX = 20;

export const freshDB = () => ({ app: APP, v: 1, ts: 0, cur: null, profiles: {} });

const isObject = (x) => !!x && typeof x === "object" && !Array.isArray(x);

export const cleanName = (name) => String(name == null ? "" : name).replace(/\s+/g, " ").trim().slice(0, NAME_MAX);

/** The sunglasses used to be an item. Kroko always wears them now, so nothing else is put on. */
const wearing = (id) => (id && id !== "shades" ? id : null);

/** Fills in missing fields so that older or incomplete states stay playable. */
export function complete(p) {
  const src = isObject(p) ? p : {};
  const part = (key) => (isObject(src[key]) ? { ...src[key] } : {});
  return {
    ...src,
    name: cleanName(src.name) || "?",
    st: part("st"), it: part("it"), seen: part("seen"), world: part("world"), days: part("days"),
    dates: part("dates"), exams: part("exams"), drafts: part("drafts"),
    log: Array.isArray(src.log) ? src.log : [],
    subj: src.subj || "", gear: wearing(src.gear), mute: !!src.mute,
    rw: { ...freshRewards(), ...part("rw"), chests: isObject(src.rw?.chests) ? { ...src.rw.chests } : {} },
  };
}

const readable = (d) => isObject(d) && d.v === 1 && isObject(d.profiles);

export function adopt(d) {
  const db = { ...freshDB(), ...d, profiles: {} };
  for (const [id, p] of Object.entries(d.profiles)) db.profiles[id] = complete(p);
  if (!db.profiles[db.cur]) db.cur = Object.keys(db.profiles)[0] || null;
  return db;
}

/**
 * Reads the state. blocked: storage is unavailable ("off") or holds something unreadable ("broken").
 * In that case nothing is written over it; raw keeps the text that was found.
 */
export function loadDB(store) {
  let raw = null;
  try {
    raw = store.getItem(KEY);
  } catch {
    return { db: freshDB(), blocked: "off", raw: null };
  }
  if (raw == null) return { db: freshDB(), blocked: "", raw: null };
  try {
    const d = JSON.parse(raw);
    if (readable(d)) return { db: adopt(d), blocked: "", raw };
  } catch { /* reported as broken below */ }
  return { db: freshDB(), blocked: "broken", raw };
}

/** false if the state could not be saved. */
export function saveDB(store, db, blocked) {
  if (blocked) return false;
  try {
    db.ts = Date.now();
    store.setItem(KEY, JSON.stringify(db));
    return true;
  } catch {
    return false;
  }
}

/* ---------- Profiles ---------- */

export function addProfile(db, name) {
  const clean = cleanName(name);
  if (!clean) return null;
  const id = `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  db.profiles[id] = complete({ name: clean });
  db.cur = id;
  return id;
}

export function renameProfile(db, id, name) {
  const clean = cleanName(name);
  if (!clean || !db.profiles[id]) return false;
  db.profiles[id].name = clean;
  return true;
}

export function removeProfile(db, id) {
  delete db.profiles[id];
  if (db.cur === id) db.cur = Object.keys(db.profiles)[0] || null;
}

/* ---------- Merging ---------- */

const byKey = (a, b, pick) => {
  const keys = new Set([...Object.keys(a || {}), ...Object.keys(b || {})]);
  return Object.fromEntries([...keys].map((k) => [k, pick(a?.[k], b?.[k])]));
};
const lastTouch = (r) => Math.max(r.d || 0, r.lw || 0);
const laterRecord = (p, q) => (lastTouch(p) >= lastTouch(q) ? p : q);
const betterStars = (p, q) => ({
  stars: Math.max(p?.stars | 0, q?.stars | 0),
  perfect: !!(p?.perfect || q?.perfect),
});

export const mergeExams = (a = [], b = []) =>
  Object.values(Object.fromEntries([...a, ...b].map((e) => [`${e.day}|${e.pts}|${e.total}`, e])))
    .sort((x, y) => x.day - y.day).slice(-6);

export const mergeLog = (a = [], b = []) =>
  Object.values(Object.fromEntries([...a, ...b].filter((e) => e && e.t).map((e) => [`${e.t}|${e.id}`, e])))
    .sort((x, y) => x.t - y.t).slice(-LOG_MAX);

/** Merges two states of the same profile. No progress is lost; a keeps its name and settings. */
export function mergeProfile(a, b) {
  const x = complete(a);
  const y = complete(b);
  const newerRun = (x.run?.ts || 0) >= (y.run?.ts || 0) ? x.run : y.run;
  return {
    ...y, ...x,
    st: byKey(x.st, y.st, betterStars),
    it: byKey(x.it, y.it, (p, q) => (!p ? q : !q ? p : laterRecord(p, q))),
    seen: byKey(x.seen, y.seen, (p, q) => [...new Set([...(p || []), ...(q || [])])]),
    days: byKey(x.days, y.days, (p, q) => Math.max(p || 0, q || 0)),
    dates: byKey(x.dates, y.dates, (p, q) => p || q),
    world: { ...y.world, ...x.world },
    exams: byKey(x.exams, y.exams, mergeExams),
    drafts: byKey(x.drafts, y.drafts, (p, q) => p || q),
    log: mergeLog(x.log, y.log),
    subj: x.subj || y.subj, gear: x.gear || y.gear,
    rw: {
      // Maximum instead of sum, so importing twice does not multiply plays.
      games: Math.max(x.rw.games, y.rw.games),
      chests: { ...y.rw.chests, ...x.rw.chests },
      mixDay: Math.max(x.rw.mixDay, y.rw.mixDay),
      best: Math.max(x.rw.best, y.rw.best),
      plays: Math.max(x.rw.plays, y.rw.plays),
      coins: Math.max(x.rw.coins, y.rw.coins),
    },
    ...(newerRun ? { run: newerRun } : {}),
  };
}

/* ---------- Export and import ---------- */

export const exportText = (db) => JSON.stringify({ ...db, exported: new Date().toISOString() }, null, 1);

/** Gear of the previous app (numbers) in the new one. */
const OLD_GEAR = [null, "shades", "headphones", "cap", "chain", "crown", "jacket2"];
const OLD_PARTS = {
  en: { A: ["Reading und Listening", "s11"], B: ["Words", "s13"], C: ["Language", ""], D: ["Writing", "s12"] },
  ma: {
    1: ["Rechnen mit der Zeitung", "m12"], 2: ["Fehlersuche", "m6"], 3: ["Reihenfolge beim Rechnen", "m4"],
    4: ["Terme, Rechenbäume und Fachbegriffe", "m1"], 5: ["Geschickt rechnen", "m7"], 6: ["Potenzen", "m5"],
  },
};
const OLD_FINALE = { en: "fin", ma: "mfin" };

const oldExams = (subj, exams, home) => (Array.isArray(exams) ? exams : []).map((e) => ({
  day: e.day, pts: e.pts, total: e.total, grade: e.grade,
  parts: Object.entries(e.parts || {}).map(([k, v]) => {
    const [name, sid] = OLD_PARTS[subj][k] || [String(k), ""];
    return { name, sid: home(sid), ok: v[0] | 0, n: v[1] | 0 };
  }),
}));

const played = (p) => !!p && [p.st, p.it].some((x) => isObject(x) && Object.keys(x).length > 0);

/**
 * Converts an old state (v: 3). first: first world per subject, { en: World, ma: World }.
 * legacy: islands that no longer exist → where their topics live now, { s13: "s9" }. Empty profiles are dropped.
 */
export function fromV3(d, first, legacy = {}) {
  const home = (sid) => legacy[sid] || sid;
  const moved = (map, pick) => {
    const out = {};
    for (const [key, value] of Object.entries(isObject(map) ? map : {})) {
      const [sid, ...rest] = key.split(".");
      const now = [home(sid), ...rest].join(".");
      out[now] = now in out ? pick(out[now], value) : value;
    }
    return out;
  };
  const db = freshDB();
  for (const [id, p] of Object.entries(d.profiles)) {
    if (!played(p)) continue;
    const ma = isObject(p.ma) ? p.ma : {};
    const st = moved(p.st, betterStars);
    const exams = {};
    for (const subj of ["en", "ma"]) {
      const world = first[subj];
      if (!world) continue;
      const old = OLD_FINALE[subj];
      if (st[old] && world.finale.id !== old) {
        st[world.finale.id] = st[old];
        delete st[old];
      }
      exams[world.id] = oldExams(subj, subj === "ma" ? ma.exams : p.exams, home);
    }
    const log = (Array.isArray(p.log) ? p.log : []).map((e) => {
      const subj = Object.keys(OLD_FINALE).find((s) => OLD_FINALE[s] === e?.id);
      return subj && first[subj] ? { ...e, id: first[subj].finale.id } : e?.id ? { ...e, id: home(e.id) } : e;
    });
    db.profiles[`v3-${id}`] = complete({
      name: p.name, st, it: moved(p.it, laterRecord), seen: moved(p.seen, (a, b) => a.concat(b)), exams, log, mute: p.mute, subj: p.subj,
      gear: OLD_GEAR[p.hat | 0] || null,
      days: { en: p.day?.n || 0, ma: ma.day?.n || 0 },
      dates: { ...(p.examDate ? { en: p.examDate } : {}), ...(ma.examDate ? { ma: ma.examDate } : {}) },
      drafts: p.draft ? { s12: String(p.draft) } : {},
    });
  }
  db.cur = Object.keys(db.profiles)[0] || null;
  return db;
}

/** Reads an export file of the new or the previous app. Throws an Error whose message is a reason code. */
export function parseImport(text, first, legacy) {
  let d;
  try {
    d = JSON.parse(text);
    if (typeof d?.json === "string") d = JSON.parse(d.json);
  } catch {
    throw new Error("unreadable");
  }
  if (!isObject(d) || !isObject(d.profiles)) throw new Error("foreign");
  let db;
  if (d.v === 1) db = adopt(d);
  else if (d.v === 3) db = fromV3(d, first, legacy);
  else throw new Error("version");
  if (!Object.keys(db.profiles).length) throw new Error("empty");
  return db;
}

/**
 * Merges imported profiles: by id first, then by name, otherwise as a new profile.
 * Returns the names, split into added and merged.
 */
export function importInto(db, incoming) {
  const result = { added: [], merged: [] };
  const fold = (s) => s.toLocaleLowerCase("de");
  for (const [id, p] of Object.entries(incoming.profiles)) {
    const twin = db.profiles[id] ? id : Object.keys(db.profiles).find((k) => fold(db.profiles[k].name) === fold(p.name));
    if (twin) {
      db.profiles[twin] = mergeProfile(db.profiles[twin], p);
      result.merged.push(db.profiles[twin].name);
    } else {
      db.profiles[id] = complete(p);
      result.added.push(p.name);
    }
  }
  if (!db.profiles[db.cur]) db.cur = db.profiles[incoming.cur] ? incoming.cur : Object.keys(db.profiles)[0] || null;
  return result;
}
