/** Results: island, boss, daily mix, writing task and finale. */
import { $, calm, esc, focusSoon, h } from "../dom.js";
import { icon } from "../icons.js";
import { app, endRun, go, home, logRound, save, today } from "../app.js";
import { button, starRow, withIcon } from "../parts.js";
import { sparks } from "../effects.js";
import { sound } from "../sound.js";
import { world as scene } from "../world.js";
import { maths as mx } from "../markup.js";
import { freshCard, later, say } from "../play.js";
import { wordCount } from "../tasks/writing.js";
import { setProgress } from "./play-view.js";
import { T } from "../text.de.js";
import { awardStars, openIds, starsFor, worldState } from "../../core/progress.js";
import { rewardMix, waitingChests } from "../../core/rewards.js";

const wrongList = (G) => (G.wrong.length
  ? h("section", { class: "wrong-list" }, h("h3", null, T.solutionsFor),
    h("ul", null, G.wrong.map((w) => h("li", { html: w.ma
      ? `<span>${mx(w.q)}</span><b>${mx(w.sol)}</b>`
      : `<span>${esc(w.q).replace("___", "…")}</span><b lang="en">${esc(w.sol)}</b>` }))))
  : null);

/** The stars drop into their places one after the other. */
function bigStars(n) {
  const row = starRow(n);
  row.classList.add("big");
  if (!calm()) {
    for (let i = 0; i < n; i++) later(() => { sound.coin(); sparks(row.children[i], 7, ["var(--gold)"]); }, 260 + i * 220);
  }
  return row;
}

/** Closes the round and shows the result card with the way on. */
function showResult({ tag, title, lines = [], stars = null, extra = [], symbol = null, cheerful = true }) {
  const { G } = app;
  G.done = true;
  G.busy = true;
  G.cur = null;
  G.keys = null;
  clearTimeout(G.timer);
  clearInterval(G.tick);
  endRun();
  save();
  G.i = G.total;
  setProgress();
  $("#count").textContent = "";
  if (cheerful) {
    sound.win();
    scene.mood("cheer", { streak: G.streak });
  }
  const chest = waitingChests(app.p, G.world)[0];
  const main = chest
    ? button("primary big gold", withIcon("chest", T.openChest), () => go("chest", { level: chest }), { id: "home" })
    : button("primary big", T.toMap, home, { id: "home" });
  freshCard("centred result").append(
    h("span", { class: "tag-line" }, tag),
    symbol ? h("span", { class: "big-icon", html: icon(symbol) }) : "",
    stars == null ? "" : bigStars(stars),
    h("h2", { class: "question" }, title),
    ...lines.filter(Boolean).map((text) => h("p", { class: "hint" }, text)),
    chest ? h("p", { class: "hint strong" }, T.levelCleared(chest.no)) : "",
    main,
    ...extra.filter(Boolean));
  if (cheerful) scene.tone(stars === 3 ? "gold" : "good");
  focusSoon(main);
}

/** The world is complete with this round: celebrate once on the map. */
const worldJustDone = (before) => {
  const now = worldState(app.p, app.G.world);
  if (!before.done && now.done) app.celebrateWorld = app.G.world;
};

export function finishRound() {
  const { G } = app;
  const before = worldState(app.p, G.world);
  const stars = starsFor(G.miss);
  awardStars(app.p, G.st.id, stars, G.miss === 0);
  logRound(G, "isl", G.total - G.miss, G.total);
  worldJustDone(before);
  say(G.miss ? T.play.finished : T.play.gold);
  showResult({
    tag: G.st.name, stars, title: T.firstTry(G.total - G.miss, G.total),
    lines: [G.miss ? T.mistakesReturn(G.miss) : T.flawless], extra: [wrongList(G)],
  });
}

export function finishBoss(won) {
  const { G } = app;
  if (!won) {
    logRound(G, "boss", G.i, G.total);
    save();
    return;
  }
  const before = worldState(app.p, G.world);
  awardStars(app.p, G.st.id, 3, true);
  logRound(G, "boss", G.total, G.total);
  worldJustDone(before);
  sound.gold();
  say(T.play.bossWon);
  showResult({ tag: G.st.name, symbol: "crown", stars: 3, title: T.bossWonTitle, lines: [T.bossWonText(G.total)] });
}

const laterLine = () => {
  const open = openIds(app.cat, app.p, app.subj).length;
  return open ? T.comesBack(open) : T.nothingOpen;
};

export function finishMix() {
  const { G } = app;
  app.p.days[app.subj] = today();
  logRound(G, "mix", G.total - G.miss, G.total);
  const won = rewardMix(app.p, today());
  say(T.play.mixDone);
  showResult({
    tag: T.mix, symbol: "bolt", title: T.mixFinished,
    lines: [T.firstTrySentence(G.total - G.miss, G.total), won ? T.mixReward : "", G.gain.length ? T.fixedNow(G.gain.length) : "", laterLine()],
    extra: [wrongList(G)],
  });
}

/** Mix already done today, or nothing left to repeat. */
export function mixAgain(done) {
  showResult({ tag: T.mix, symbol: "bolt", title: T.mixFinished, lines: [done ? T.mixAlready : T.mixNothing, laterLine()], cheerful: false });
}

export function finishText(open) {
  const { G } = app;
  const before = worldState(app.p, G.world);
  const stars = open === 0 ? 3 : open <= 2 ? 2 : 1;
  awardStars(app.p, G.st.id, stars, open === 0);
  logRound(G, "text", stars, 3);
  worldJustDone(before);
  showResult({ tag: G.st.name, stars, title: open ? T.textOpen(open) : T.textClean, lines: [open ? T.textOpenHint : T.textCleanHint] });
}

/* ---------- Finale ---------- */

/** Points for the free text: ten, minus two per kind of slip; too short counts zero. */
function gradeText(spec, text) {
  if (!spec) return null;
  const findings = wordCount(text) < 15 ? null : spec.check(text, spec.min || 6);
  return { findings, points: findings ? Math.max(0, 10 - 2 * findings.length) : 0, max: 10 };
}

export function finishExam({ timeUp = false } = {}) {
  const { G } = app;
  if (!G || G.done) return;
  const { world } = G;
  const before = worldState(app.p, world);
  const homes = world.extras.sections || [];
  const parts = [];
  for (const it of G.queue) {
    const part = parts[it.sec] || (parts[it.sec] = { name: it.part, sid: homes.find((s) => s.name === it.part)?.sid || "", ok: 0, n: 0 });
    part.n++;
    if (it.got) part.ok++;
  }
  const list = parts.filter(Boolean);
  const text = gradeText(world.finale.write, G.text || "");
  if (text) list.push({ name: T.writing, sid: "", ok: text.points, n: text.max });
  const pts = list.reduce((n, x) => n + x.ok, 0);
  const total = list.reduce((n, x) => n + x.n, 0);
  const grade = world.finale.grade(total ? pts / total : 0);
  const stars = grade <= 1 ? 3 : grade <= 3 ? 2 : grade <= 5 ? 1 : 0;
  if (stars || app.p.st[world.finale.id]) awardStars(app.p, world.finale.id, stars, grade === 1);
  app.p.exams[world.id] = (app.p.exams[world.id] || []).concat([{ day: today(), pts, total, grade, parts: list }]).slice(-6);
  logRound(G, "exam", pts, total);
  worldJustDone(before);
  const untouched = G.queue.filter((it) => it.got == null).length;
  const weak = Object.entries(G.byTopic).filter(([, v]) => v.bad).sort((a, b) => b[1].bad - a[1].bad).slice(0, 6);
  say(T.play.finished);
  showResult({
    tag: T.finale, stars, title: T.points(pts, total),
    lines: [timeUp ? T.timeUp : "", untouched ? T.untouched(untouched) : "", T.gradeGuess(grade)],
    extra: [
      h("ul", { class: "parts" }, list.map((x) => h("li", { class: x.ok < x.n * 0.62 ? "weak" : "" }, h("span", null, x.name), h("b", null, `${x.ok}/${x.n}`)))),
      weak.length ? h("section", { class: "wrong-list" }, h("h3", null, T.worthPractising), h("ul", null, weak.map(([name, v]) => h("li", null, h("span", null, name), h("b", null, T.mistakes(v.bad)))))) : null,
      text ? h("section", { class: "wrong-list" }, h("h3", null, T.writing), h("ul", null, !text.findings
        ? h("li", null, T.textTooShort) : text.findings.length ? text.findings.map((x) => h("li", null, x.msg)) : h("li", null, T.textFine))) : null,
      wrongList(G),
    ],
  });
}
