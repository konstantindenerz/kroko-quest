/** Runs a round: shows tasks, judges answers, gives feedback and saves after every answer. */
import { $, announce, calm, esc, focusSoon, h, replay } from "./dom.js";
import { icon } from "./icons.js";
import { app, daysLeft, endRun, go, save, today, useSubject, useWorld } from "./app.js";
import { ask, button, morph, say } from "./parts.js";
import { canSpeak, sound, speak, stopSpeech } from "./sound.js";
import { shout } from "./effects.js";
import { world as scenery } from "./world.js";
import { maths as mx, rule, steps, withGap } from "./markup.js";
import { scene, column } from "./tasks/scenes.js";
import { english } from "./tasks/english.js";
import { maths } from "./tasks/maths.js";
import { vocab } from "./tasks/vocab.js";
import { writingTask } from "./tasks/writing.js";
import { finishBoss, finishExam, finishMix, finishRound, finishText, mixAgain } from "./screens/result.js";
import { fit, isWide, mountPlay, roundTone, setProgress, setStreak } from "./screens/play-view.js";
import { T } from "./text.de.js";
import { asList } from "../core/util.js";
import { MIX_ID } from "../core/catalog.js";
import { asTyped, givesAway } from "../core/english.js";
import { solutionText } from "../core/maths.js";
import { bossRound, finaleRound, markRecord, mixRound, packRun, retryOf, stationRound, unpackRun } from "../core/progress.js";

let roundNo = 0;

function newRound(st, mode, queue = []) {
  app.G = {
    no: ++roundNo, st, world: app.cat.worlds[st.world] || app.world, mode, queue, i: 0, total: queue.length, miss: 0, streak: 0,
    wrong: [], byTopic: {}, gain: [], second: false, struck: null, stage: 0, busy: false, end: 0, text: "", keys: null,
  };
  return app.G;
}

/** Runs fn later unless the round has changed by then. */
export function later(fn, ms) {
  const { no } = app.G;
  return setTimeout(() => { if (app.G?.no === no) fn(); }, ms);
}

/* ---------- Start, resume, leave ---------- */

export const openRun = () => {
  const run = unpackRun(app.p.run, (id) => app.cat.items[id]);
  return run && app.cat.worlds[run.world] && (run.sid === MIX_ID || app.cat.stations[run.sid]) ? run : null;
};

const mixStation = () => ({ id: MIX_ID, name: T.mix, world: app.world.id });
export const writingOf = (st) => st.write || (!st.finale && !st.groups.length ? app.cat.worlds[st.world].extras.writing : null);

export function startStation(st) {
  if (st.finale) return startExam(st);
  if (writingOf(st)) {
    newRound(st, "text");
    mountPlay();
    return writingTask(writingOf(st), { done: finishText });
  }
  newRound(st, "intro");
  mountPlay();
  // Islands with a boss offer the choice first, all others start at once.
  if ((st.boss || []).length || st.intro) islandIntro(st);
  else startRound(st, "isl");
}

function startRound(st, mode) {
  newRound(st, mode, mode === "boss" ? bossRound(st) : stationRound(st, app.p, today(), { listening: canSpeak() }));
  if (!app.G.queue.length) return go("map");
  mountPlay();
  say(mode === "boss" ? T.play.boss : T.play.start);
  show();
}

export function startMix() {
  const last = daysLeft() != null && daysLeft() <= 1;
  const done = app.p.days[app.subj] === today();
  newRound(mixStation(), "mix", done ? [] : mixRound(app.cat, app.p, app.world, today(), last, { listening: canSpeak() }));
  mountPlay();
  if (!app.G.queue.length) return mixAgain(done);
  say(T.play.start);
  show();
}

function startExam(finale) {
  const world = app.cat.worlds[finale.world];
  newRound(finale, "exam", finaleRound(app.cat, world, { listening: canSpeak() }));
  mountPlay();
  const parts = new Set(app.G.queue.map((it) => it.sec)).size;
  introCard({
    tag: T.finale, symbol: "trophy", title: finale.name, text: T.examIntro(app.G.total, finale.minutes, parts, world.math), go: T.start,
    run: () => {
      app.G.end = Date.now() + finale.minutes * 60000;
      examClock();
      show();
    },
  });
}

export function resume() {
  const run = openRun();
  if (!run) {
    endRun();
    save();
    return go("map");
  }
  const world = app.cat.worlds[run.world];
  if (app.subj !== world.subj) useSubject(world.subj);
  if (app.world !== world) useWorld(world);
  const st = run.sid === MIX_ID ? mixStation() : app.cat.stations[run.sid];
  const G = newRound(st, run.mode, run.queue);
  for (const key of ["i", "total", "miss", "streak", "wrong", "byTopic", "gain", "end", "text"]) G[key] = run[key] ?? G[key];
  Object.assign(G, { second: !!run.second, struck: run.struck || null, stage: run.stage | 0, revShown: !!run.rev });
  mountPlay();
  say(T.play.resume);
  if (G.mode === "exam") {
    if (Date.now() >= G.end) return finishExam({ timeUp: true });
    examClock();
    if (run.writing) return examWriting();
  }
  advance();
}

/** Leaving keeps the round, so the map can offer to continue. */
export async function leave() {
  const { G } = app;
  if (G?.mode === "exam" && G.end && !G.done) {
    if (!(await ask({ title: T.leaveExamTitle, text: T.leaveExamText, yes: T.leaveExamYes }))) return;
  }
  dispose();
  go("map");
}

export function dispose() {
  if (!app.G) return;
  clearInterval(app.G.tick);
  clearTimeout(app.G.timer);
  app.G = null;
}

/* ---------- Showing tasks ---------- */

export { say };

const { mood, tone } = scenery;

/** Remembers the round. i: the task to continue with. */
function remember(i, extra = {}) {
  const { G } = app;
  if (G.done || !G.queue.length || (G.mode === "exam" && !G.end)) return;
  app.p.run = packRun(G, i, extra);
  save();
}

/** Counter text: position in the round or remaining time in the finale. */
export function counter() {
  const { G } = app;
  const at = Math.min(G.i + 1, G.total);
  if (G.mode !== "exam" || !G.end) return G.i >= G.total ? T.repeatRound : `${at}/${G.total}`;
  const left = Math.max(0, G.end - Date.now());
  return `${Math.floor(left / 60000)}:${String(Math.floor((left % 60000) / 1000)).padStart(2, "0")} · ${at}/${G.total}`;
}

function examClock() {
  const { G } = app;
  clearInterval(G.tick);
  G.tick = setInterval(() => {
    if (app.G !== G || G.done) return clearInterval(G.tick);
    if ($("#count")) $("#count").textContent = counter();
    if (Date.now() >= G.end) {
      G.text = $("#text")?.value ?? G.text;
      finishExam({ timeUp: true });
    }
  }, 500);
}

function introCard({ tag, symbol, title, text, go: label, run, extra = null }) {
  const { G } = app;
  G.busy = true;
  G.cur = null;
  G.keys = null;
  setProgress();
  const start = button("primary big", label, () => { sound.tap(); run(); }, { id: "begin" });
  freshCard("centred").append(
    h("span", { class: "tag-line" }, tag),
    h("span", { class: "big-icon", html: icon(symbol) }),
    h("h2", { class: "question", tabindex: "-1" }, title),
    h("p", { class: "hint" }, text), extra ?? "", start);
  focusSoon(start);
}

/** Replaces the card so that every task slides in once. */
export function freshCard(cls = "", animate = true) {
  const card = h("article", { class: `card ${cls}${animate ? " enter" : ""}`, id: "card" });
  const before = $("#board").offsetHeight;
  $("#card").replaceWith(card);
  $("#sheet").hidden = true;
  $(".view-play").classList.remove("cheering");
  card.parentElement.scrollTop = 0;
  tone(roundTone());
  // The caller fills the card in the same step; then the board takes its new height.
  queueMicrotask(() => { if (card.isConnected) settle(before); });
  return card;
}

/** Fits the board to its new content and lets it grow or shrink instead of jumping. */
function settle(before) {
  const el = $("#board");
  fit();
  const after = el.offsetHeight;
  if (calm() || el.classList.contains("arriving") || Math.abs(after - before) < 3) return;
  el.animate([{ height: `${before}px` }, { height: `${after}px` }], { duration: 260, easing: "cubic-bezier(.2,.8,.2,1)" });
}

function islandIntro(st) {
  const { G } = app;
  const gold = !!app.p.st[st.id]?.perfect;
  const count = st.groups.reduce((n, g) => n + g.n, 0);
  G.busy = true;
  setProgress();
  const boss = (st.boss || []).length;
  say(gold ? T.play.alreadyGold : boss ? T.play.dare : T.play.start);
  freshCard("centred").append(
    h("span", { class: "tag-line" }, T.level(st.level + 1)),
    h("h2", { class: "question" }, st.name),
    h("p", { class: "hint" }, st.intro || st.sub || ""),
    button("primary big two", [h("b", null, T.normalRound), h("small", null, T.normalRoundInfo(count))], () => { sound.tap(); startRound(st, "isl"); }, { id: "normal" }),
    boss ? button("boss big two", [h("b", null, h("span", { html: icon("crown") }), T.bossRound), h("small", null, T.bossRoundInfo(boss))], () => { sound.tap(); startRound(st, "boss"); }, { id: "boss" }) : "");
  focusSoon($("#normal"));
}

const ctxFor = (it) => {
  const { G } = app;
  const shownAt = Date.now();
  return {
    exam: G.mode === "exam", second: G.second, struck: G.struck, stage: G.stage,
    busy: () => app.G !== G || G.busy,
    /** Guards against the Enter key that opened the task. */
    settled: () => Date.now() - shownAt > 350,
    answer: (ok, info = {}) => judge(it, ok, info),
    next,
    miss: ({ first, stage }) => vocabMiss(it, first, stage),
    solved: (info) => vocabSolved(it, info),
  };
};

function show() {
  const { G } = app;
  const raw = G.queue[G.i];
  // A round started on a device with a voice may continue on one without: the transcript must not reveal the solution.
  if (!canSpeak() && !raw.ma && givesAway(raw)) {
    G.queue.splice(G.i, 1);
    if (G.i < G.total) G.total--;
    if (G.queue.length) return advance();
    endRun();
    save();
    return go("map");
  }
  const it = raw.ma || G.mode === "isl" ? raw : asTyped(raw);
  const show1 = it.t === "v" ? vocab : (it.ma ? maths : english)[it.t];
  if (!show1) {
    console.warn("Unknown task type", it.t, it.id);
    return next();
  }
  G.busy = false;
  G.cur = it;
  remember(G.i, G.second || G.stage ? { second: G.second, struck: G.struck, stage: G.stage } : {});
  setProgress();
  setStreak();

  // Several tasks about the same text: keep the reading position and do not slide in again.
  const sceneKey = it.scene ? JSON.stringify(it.scene) : "";
  const same = sceneKey && sceneKey === G.sceneKey;
  const scrolled = same ? $("#card .paper")?.scrollTop || 0 : 0;
  G.sceneKey = sceneKey;

  const card = freshCard(`task type-${it.t}${G.mode === "boss" ? " boss" : ""}`, !G.second && !same);
  const inTokens = it.t === "f" && !it.rows && it.q?.replace(/\s/g, "") === asList(it.toks).join("").replace(/\s/g, "");
  const tag = [G.mode === "boss" ? T.boss : "", it.part || it.topic || T.mixed].filter(Boolean).join(" · ");
  const lang = it.ma || it.t === "v" || /[äöüß]/i.test(it.q || "") ? null : "en";
  card.append(...h("div", { html:
    `<span class="tag-line">${esc(tag)}</span>${scene(it.scene, it)}<p class="hint">${G.second ? `${T.secondTry} ` : ""}${mx(it.hint)}</p>`
    + (it.q && !inTokens ? `<h2 class="question${it.q.length > 34 ? " long" : ""}"${lang ? ' lang="en"' : ""}>${it.ma ? mx(it.q) : withGap(it.q)}</h2>` : "") }).childNodes);
  if (scrolled) card.querySelector(".paper").scrollTop = scrolled;
  announce(card.innerText);
  G.keys = show1(it, card, ctxFor(it)) || null;

  if (it.scene?.k === "log") speak(it.scene.w);
  if (it.scene?.k === "hear") {
    const hear = $("#hear");
    if (canSpeak()) {
      hear.onclick = () => { speak(it.scene.say, { always: true }); focusSoon($("#word") || $("#typed")); };
      if (!G.second) speak(it.scene.say, { always: true });
    } else hear.replaceWith(h("p", { class: "hint" }, T.noVoice(it.scene.say)));
  }
}

/* ---------- Judging ---------- */

const topicOf = (it) => {
  const { G } = app;
  const key = it.topic || it.part || "";
  return G.byTopic[key] || (G.byTopic[key] = { ok: 0, bad: 0 });
};
const isKnown = (id) => !!(app.cat.skills[id] || app.cat.items[id]);

/** Books the first attempt at a task. */
function book(it, ok, solution) {
  const { G } = app;
  const topic = topicOf(it);
  if (ok) topic.ok++;
  else {
    topic.bad++;
    G.miss++;
    G.wrong.push({ id: it.id, q: it.q || it.hint || "", sol: solution, ma: !!it.ma, part: it.part });
  }
  if (!isKnown(it.id) || (G.mode === "exam" && ok)) return;
  const before = app.p.it[it.id]?.c || 0;
  const rec = markRecord(app.p.it, it.id, ok, today());
  if (ok && before < 3 && rec.c >= 3 && rec.w > 0) G.gain.push(it.id);
}

function sheet(kind, html, action, label = T.next) {
  const el = $("#sheet");
  el.className = `sheet ${kind}`;
  const btn = button("primary", label, action, { id: "next" });
  morph($("#board"), () => {
    el.replaceChildren(h("div", { class: "sheet-text", html }), btn);
    el.hidden = false;
    // Everything that was needed to answer makes room for the explanation.
    $("#card").classList.add("judged");
    fit();
    // No room for Kroko's stunt: it comes first, the explanation unfolds afterwards. The button works all the time.
    const root = $(".view-play");
    if (kind !== "good" || calm() || isWide() || $("#figure").offsetHeight >= 190) return;
    root.classList.add("cheering");
    fit();
    later(() => { if (el.isConnected) morph($("#board"), () => { root.classList.remove("cheering"); fit(); }); }, 1450);
  });
  el.scrollIntoView({ block: "nearest" });
  // Typed tasks keep the focus so that the on-screen keyboard does not jump; Enter continues there too.
  if (!document.activeElement?.matches("#typed, #word")) focusSoon(btn);
}

/** Streak and points jump up in the scene, everything around the board answers. */
function cheer(first) {
  const { G } = app;
  if (first) G.streak++;
  // Frame, wave, island, Kroko and sound answer in the same beat.
  sound.ok(first ? G.streak : 0);
  tone("good");
  if (first) {
    shout($("#board"), T.shout(G.streak), G.streak >= 3 ? "var(--heat)" : "var(--act)");
    setStreak();
    replay($("#streak"), "bump");
  }
  mood("correct", { streak: G.streak, first });
  say(!first ? T.play.fixed : G.streak >= 3 ? T.play.streak(G.streak) : T.praise[Math.floor(Math.random() * T.praise.length)]);
}

function stumble(text) {
  const { G } = app;
  G.streak = 0;
  setStreak();
  sound.bad();
  mood("wrong");
  tone("bad");
  if (!calm()) replay($("#card"), "shake");
  say(text);
}

const mathSolution = (it) => {
  if (it.t === "w") return column(it.op, it.a, it.b);
  const right = asList(it.right);
  if (it.t === "f" && !it.rows) return `<p class="solution">${it.toks.map((t, i) => (right.includes(i) ? `<mark>${mx(t)}</mark>` : mx(t))).join(" ")}</p>`;
  if (it.t === "f") return `<p>${T.wrongLine(right[0] + 1)}</p>${steps([it.toks[right[0]]])}`;
  if (it.t === "m") return `<p class="solution">${right.map((i) => mx(it.opts[i])).join("<br>")}</p>`;
  return `<p class="solution">${it.keep ? T.answerIs : ""}${mx(solutionText(it))}</p>`;
};

function judge(it, ok, info) {
  const { G } = app;
  const raw = G.queue[G.i];
  G.busy = true;
  G.keys = null;
  const solution = it.ma ? solutionText(it) : info.text;

  if (G.mode === "exam") {
    raw.got = ok;
    book(it, ok, solution);
    remember(G.i + 1);
    sound.tap();
    G.timer = later(next, 280);
    return;
  }

  const first = !raw.retry && !G.second;
  if (first) book(it, ok, solution);
  const solved = it.ma ? mathSolution(it) : `<p class="solution" lang="en">${info.html || esc(info.text)}</p>`;
  const why = it.ma
    ? (it.why ? `<p class="why">${mx(it.why)}</p>` : "") + (it.steps?.length ? steps(it.steps) : "")
    : it.rule ? `<div class="rule">${rule(it.rule)}</div>` : "";

  if (ok) {
    G.second = false;
    G.struck = null;
    remember(G.i + 1);
    cheer(first);
    if (!it.ma) speak(it.scene?.k === "hear" ? it.scene.say : info.text);
    sheet("good", `<h3>${esc(info.near || (first ? T.right : T.play.fixed))}</h3>${it.ma && !info.near ? "" : solved}${why}`, next);
    G.timer = later(next, info.near ? 5200 : why ? 3000 + ($(".view-play.cheering") ? 1300 : 0) : 1800);
    return;
  }

  if (G.mode === "boss") {
    stumble(T.play.bossLost);
    G.done = true;
    endRun();
    finishBoss(false);
    sheet("bad", `<h3>${T.solutionIs}</h3>${solved}${why}`, bossLost);
    return;
  }

  // English tasks with a rule: explain the rule, then the player tries again before the solution appears.
  const again = !it.ma && !G.second && !raw.retry && it.rule && !(it.t === "c" && it.opts.length < 3);
  if (again) {
    G.second = true;
    G.struck = info.struck || null;
    remember(G.i, { second: true, struck: G.struck });
    stumble(T.play.oneMore);
    sheet("bad", `<h3>${esc(info.near || T.notQuite)}</h3><p>${T.lookAtRule}</p>${why}`, () => { mood("idle"); show(); }, T.tryAgain);
    return;
  }

  G.second = false;
  G.struck = null;
  if (!raw.retry) G.queue.push(retryOf(app.cat, raw));
  remember(G.i + 1);
  stumble(T.play.close);
  if (!it.ma) speak(info.text);
  sheet("bad", `<h3>${esc(info.near || T.solutionIs)}</h3>${solved}${why}`, next);
}

/* Vocabulary explains itself inside the card, see tasks/vocab.js. */

function vocabMiss(it, first, stage) {
  const { G } = app;
  const raw = G.queue[G.i];
  if (first && !raw.retry) book(it, false, asList(it.ans)[0]);
  G.stage = stage;
  remember(G.i, { stage });
  stumble(T.play.oneMore);
  later(() => { if (!G.busy) tone(roundTone()); fit(); }, 900);
}

function vocabSolved(it, { clean, copied }) {
  const { G } = app;
  const raw = G.queue[G.i];
  const first = clean && !raw.retry;
  G.busy = true;
  if (first) book(it, true);
  // Copied from the solution is not known yet: the word returns at the end of the round.
  if (copied && !raw.retry) G.queue.push(retryOf(app.cat, raw));
  G.stage = 0;
  remember(G.i + 1);
  cheer(first);
  G.timer = later(next, first ? 1700 : 2600);
}

/* ---------- Moving on ---------- */

export function next() {
  const { G } = app;
  if (!G || G.done) return;
  clearTimeout(G.timer);
  stopSpeech();
  mood("idle");
  tone(roundTone());
  Object.assign(G, { second: false, struck: null, stage: 0 });
  G.i++;
  advance();
}

function advance() {
  const { G } = app;
  if (G.i < G.queue.length) {
    if (G.i === G.total && !G.revShown) return repeatIntro();
    return show();
  }
  if (G.mode === "exam") return G.world.finale.write ? examWriting() : finishExam();
  if (G.mode === "boss") return finishBoss(true);
  if (G.mode === "mix") return finishMix();
  finishRound();
}

function repeatIntro() {
  const { G } = app;
  G.revShown = true;
  remember(G.i);
  say(T.play.nowRight);
  introCard({ tag: T.repeatRound, symbol: "bolt", title: T.repeatTitle(G.queue.length - G.i), text: G.world.math ? T.repeatMaths : T.repeatEnglish, go: T.letsGo, run: show });
}

function examWriting() {
  const { G } = app;
  G.writing = true;
  writingTask(G.world.finale.write, { exam: true, change: () => remember(G.i), done: () => finishExam() });
  remember(G.i);
}

function bossLost() {
  const { st } = app.G;
  introCard({ tag: st.name, symbol: "crown", title: T.bossLostTitle, text: T.bossLostText, go: T.normalRound, run: () => startRound(st, "isl") });
}

/* ---------- Keyboard ---------- */

export function watchKeys() {
  addEventListener("keydown", (e) => {
    const { G } = app;
    if (!G || app.view !== "play" || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
    if (document.querySelector("dialog[open]") || e.target.matches?.("input, textarea, select")) return;
    const onButton = e.target.matches?.("button, a, summary");
    if (!$("#sheet")?.hidden) {
      if ((e.key === "Enter" || e.key === " ") && !onButton) {
        e.preventDefault();
        $("#next")?.click();
      }
      return;
    }
    // Enter and space on a focused button belong to that button.
    if (onButton && (e.key === "Enter" || e.key === " ") && !e.target.matches(".key, .tile, .digit")) return;
    if (!G.busy && G.keys?.(e)) e.preventDefault();
  });
  // Touching the feedback stops the automatic move to the next task.
  addEventListener("pointerdown", (e) => {
    if (app.G?.timer && e.target.closest?.("#sheet, .word-help") && !e.target.closest("#next")) clearTimeout(app.G.timer);
  });
}
