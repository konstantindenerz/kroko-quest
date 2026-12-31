/** Results: island, boss, daily mix, writing task and finale. */
import { $, calm, esc, focusSoon, h } from "../dom.js";
import { icon } from "../icons.js";
import { app, endRun, go, home, logRound, save, today } from "../app.js";
import { button, starRow, withIcon } from "../parts.js";
import { fit } from "../fit.js";
import { sparks } from "../effects.js";
import { sound } from "../sound.js";
import { world as scene } from "../world.js";
import { maths as mx } from "../markup.js";
import { freshCard, later, lines as textLines, say, setTitle } from "../play.js";
import { wordCount } from "../tasks/writing.js";
import { setProgress } from "./play-view.js";
import { T } from "../text.de.js";
import { awardStars, isGoldRound, openIds, starsFor, wordState, worldState } from "../../core/progress.js";
import { cardWords, learnState } from "../../core/learn.js";
import { rewardMix, rewardRound, waitingChests } from "../../core/rewards.js";
import { earnedLine } from "../surf-progress.js";

const wrongList = (G) =>
  G.wrong.length
    ? h(
        "section",
        { class: "wrong-list" },
        h("h3", null, T.solutionsFor),
        h(
          "ul",
          null,
          G.wrong.map((w) =>
            h("li", {
              html: w.ma
                ? `<span>${mx(w.q)}</span><b>${mx(w.sol)}</b>`
                : `<span>${esc(w.q).replace("___", "…")}</span><b lang="en">${esc(w.sol)}</b>`,
            }),
          ),
        ),
      )
    : null;

/**
 * Where the board is too low for everything, a button leads to the lists, page by page, as many entries as fit
 * (see .if-folded in the styles). Where there is room they simply stand below the result.
 */
function folded(card, sections) {
  const rows = sections.flatMap((s) =>
    [...s.querySelectorAll("li")].map((li) => ({
      li,
      title: s.querySelector("h3")?.textContent || T.details,
      parts: s.className.includes("parts"),
    })),
  );
  const more = h("div", { class: "result-page", hidden: true });
  const open = button("", withIcon("report", T.showDetails), () => turn(0), { id: "details", class: "btn if-folded" });
  const close = () => {
    more.hidden = true;
    card.classList.remove("paging");
    fit();
    open.focus();
  };
  let first = 0;
  const put = (from, count) => {
    const to = from + count,
      last = to >= rows.length;
    const next = last ? null : button("primary", T.nextPage(rows.length - to), () => turn(to), { id: "details-next" });
    const back = button(last ? "primary" : "", T.backToResult, close, { id: "details-back" });
    more.replaceChildren(
      h(
        "section",
        { class: "wrong-list" },
        h("h3", null, rows[from].title),
        h(
          "ul",
          { class: rows[from].parts ? "parts" : null },
          rows.slice(from, to).map((r) => r.li.cloneNode(true)),
        ),
      ),
      h("div", { class: "result-turn" }, next, back),
    );
    fit();
    return next || back;
  };
  const turn = (from, focus = true) => {
    first = from;
    more.hidden = false;
    card.classList.add("paging");
    // One page never mixes two lists
    let count = rows.slice(from).findIndex((r) => r.title !== rows[from].title);
    if (count < 0) count = rows.length - from;
    let main = put(from, count);
    while (count > 1 && $(".view").classList.contains("scrolls")) main = put(from, --count);
    if (focus) main.focus({ preventScroll: true });
  };
  // Another window size: other pages, starting with the same entry
  card.addEventListener("sized", () => {
    if (!more.hidden) turn(first, more.contains(document.activeElement));
  });
  return [
    open,
    more,
    ...sections.map((s) => {
      s.classList.add("unfolded");
      return s;
    }),
  ];
}

/** The stars drop into their places one after the other. */
function bigStars(n) {
  const row = starRow(n);
  row.classList.add("big");
  if (!calm()) {
    for (let i = 0; i < n; i++)
      later(
        () => {
          sound.coin();
          sparks(row.children[i], 7, ["var(--gold)"]);
        },
        260 + i * 220,
      );
  }
  return row;
}

/** Closes the round and shows the result card with the way on. */
function showResult({
  tag,
  title,
  lines = [],
  stars = null,
  extra = [],
  symbol = null,
  cheerful = true,
  earned = null,
}) {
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
  setTitle(tag);
  const card = freshCard("centred result"),
    sections = extra.filter(Boolean);
  card.append(
    symbol ? h("span", { class: "big-icon", html: icon(symbol) }) : "",
    stars == null ? "" : bigStars(stars),
    h("h2", { class: "question" }, title),
    lines.some(Boolean) ? textLines(lines.filter(Boolean).join(" ")) : "",
    chest ? h("p", { class: "hint strong" }, T.levelCleared(chest.no)) : "",
    earnedLine(earned) || "",
    main,
    ...(sections.length ? folded(card, sections) : []),
  );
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
  const gold = isGoldRound(app.p, G.st, G.miss);
  const had = !!app.p.st[G.st.id]?.perfect;
  awardStars(app.p, G.st.id, stars, gold);
  const words = G.st.learn ? wordState(app.p, G.st) : null;
  // While words are still new, the result says how many are known. Cards and first questions are not judged.
  const state = cardWords(G.st).length ? learnState(app.p, G.st) : null;
  const n = G.queue.slice(0, G.total).filter((it) => !it.role).length;
  logRound(G, "isl", n - G.miss, n);
  worldJustDone(before);
  say(gold ? T.play.gold : T.play.finished);
  showResult({
    tag: G.st.name,
    stars,
    title: T.firstTry(n - G.miss, n),
    lines: [
      G.miss ? T.mistakesReturn(G.miss) : gold ? T.flawless : T.flawlessRound,
      state?.fresh
        ? T.learn.result(state.all - state.fresh, state.all, state.sure)
        : words
          ? T.wordsKnown(words.known, words.all)
          : "",
      state?.fresh ? T.learn.left(state.fresh) : words && !gold && !had ? T.wordsGold : "",
    ],
    extra: [wrongList(G)],
    earned: rewardRound(app.p, { ok: n - G.miss, n }),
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
  showResult({
    tag: G.st.name,
    symbol: "crown",
    stars: 3,
    title: T.bossWonTitle,
    lines: [T.bossWonText(G.total)],
    earned: rewardRound(app.p, { ok: G.total, n: G.total }),
  });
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
    tag: T.mix,
    symbol: "bolt",
    title: T.mixFinished,
    lines: [
      T.firstTrySentence(G.total - G.miss, G.total),
      won ? T.mixReward : "",
      G.gain.length ? T.fixedNow(G.gain.length) : "",
      laterLine(),
    ],
    extra: [wrongList(G)],
    earned: rewardRound(app.p, { ok: G.total - G.miss, n: G.total }),
  });
}

/** Mix already done today, or nothing left to repeat. */
export function mixAgain(done) {
  showResult({
    tag: T.mix,
    symbol: "bolt",
    title: T.mixFinished,
    lines: [done ? T.mixAlready : T.mixNothing, laterLine()],
    cheerful: false,
  });
}

export function finishText(open) {
  const { G } = app;
  const before = worldState(app.p, G.world);
  const stars = open === 0 ? 3 : open <= 2 ? 2 : 1;
  awardStars(app.p, G.st.id, stars, open === 0);
  logRound(G, "text", stars, 3);
  worldJustDone(before);
  showResult({
    tag: G.st.name,
    stars,
    title: open ? T.textOpen(open) : T.textClean,
    lines: [open ? T.textOpenHint : T.textCleanHint],
    earned: rewardRound(app.p, { ok: 10 - Math.min(10, 2 * open), n: 10, day: today() }),
  });
}

/* Finale */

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
    const part =
      parts[it.sec] ||
      (parts[it.sec] = { name: it.part, sid: homes.find((s) => s.name === it.part)?.sid || "", ok: 0, n: 0 });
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
  app.p.exams[world.id] = (app.p.exams[world.id] || [])
    .concat([{ day: today(), pts, total, grade, parts: list }])
    .slice(-6);
  logRound(G, "exam", pts, total);
  worldJustDone(before);
  const untouched = G.queue.filter((it) => it.got == null).length;
  const weak = Object.entries(G.byTopic)
    .filter(([, v]) => v.bad)
    .sort((a, b) => b[1].bad - a[1].bad)
    .slice(0, 6);
  say(T.play.finished);
  showResult({
    tag: T.finale,
    stars,
    title: T.points(pts, total),
    // more than half of it has to be tried
    earned: rewardRound(app.p, { ok: pts, n: total, complete: untouched * 2 <= G.queue.length }),
    lines: [timeUp ? T.timeUp : "", untouched ? T.untouched(untouched) : "", T.gradeGuess(grade)],
    extra: [
      h(
        "ul",
        { class: "parts" },
        list.map((x) =>
          h("li", { class: x.ok < x.n * 0.62 ? "weak" : "" }, h("span", null, x.name), h("b", null, `${x.ok}/${x.n}`)),
        ),
      ),
      weak.length
        ? h(
            "section",
            { class: "wrong-list" },
            h("h3", null, T.worthPractising),
            h(
              "ul",
              null,
              weak.map(([name, v]) => h("li", null, h("span", null, name), h("b", null, T.mistakes(v.bad)))),
            ),
          )
        : null,
      text
        ? h(
            "section",
            { class: "wrong-list" },
            h("h3", null, T.writing),
            h(
              "ul",
              null,
              !text.findings
                ? h("li", null, T.textTooShort)
                : text.findings.length
                  ? text.findings.map((x) => h("li", null, x.msg))
                  : h("li", null, T.textFine),
            ),
          )
        : null,
      wrongList(G),
    ],
  });
}
