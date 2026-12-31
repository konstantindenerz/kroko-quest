/** Runs a round: shows tasks, judges answers, gives feedback and saves after every answer. */
import { $, announce, calm, esc, focusSoon, h, replay } from "./dom.js";
import { flag, icon } from "./icons.js";
import { app, endRun, go, home, save, today, useSubject, useWorld } from "./app.js";
import { movesOn, watchRelease } from "./keys.js";
import { ask, button, morph, say, setTitle } from "./parts.js";
import { canSpeak, sound, speak, stopSpeech } from "./sound.js";
import { shout } from "./effects.js";
import { world as scenery } from "./world.js";
import { maths as mx, rule, sentences, steps, withGap } from "./markup.js";
import { scene, column } from "./tasks/scenes.js";
import { english, solution } from "./tasks/english.js";
import { maths } from "./tasks/maths.js";
import { vocab } from "./tasks/vocab.js";
import { cardFacts, learnCard } from "./tasks/card.js";
import { writingTask } from "./tasks/writing.js";
import { finishBoss, finishExam, finishMix, finishRound, finishText, mixAgain } from "./screens/result.js";
import { fit, isWide } from "./fit.js";
import { mountPlay, roundTone, setProgress, setStreak } from "./screens/play-view.js";
import { T } from "./text.de.js";
import { asList } from "../core/util.js";
import { MIX_ID } from "../core/catalog.js";
import { cardWords, DAY_NEW, hasNewWords, learnedToday, learnState, PACK, ROLE } from "../core/learn.js";
import { asTyped, givesAway, rightOf } from "../core/english.js";
import { solutionText } from "../core/maths.js";
import {
  bossRound,
  finaleRound,
  markRecord,
  mixRound,
  packRun,
  retryOf,
  stationRound,
  unpackRun,
  wordState,
} from "../core/progress.js";

let roundNo = 0;

function newRound(st, mode, queue = []) {
  app.G = {
    no: ++roundNo,
    st,
    world: app.cat.worlds[st.world] || app.world,
    mode,
    queue,
    i: 0,
    total: queue.length,
    miss: 0,
    streak: 0,
    wrong: [],
    byTopic: {},
    gain: [],
    second: false,
    struck: null,
    stage: 0,
    busy: false,
    end: 0,
    text: "",
    keys: null,
  };
  return app.G;
}

/** Runs fn later unless the round has changed by then. */
export function later(fn, ms) {
  const { no } = app.G;
  return setTimeout(() => {
    if (app.G?.no === no) fn();
  }, ms);
}

/* Start, resume, leave */

export const openRun = () => {
  const run = unpackRun(app.p.run, (id) => app.cat.items[id]);
  return run && app.cat.worlds[run.world] && (run.sid === MIX_ID || app.cat.stations[run.sid]) ? run : null;
};

const mixStation = () => ({ id: MIX_ID, name: T.mix, world: app.world.id });
const writingOf = (st) =>
  st.write || (!st.finale && !st.groups.length ? app.cat.worlds[st.world].extras.writing : null);

export function startStation(st) {
  if (st.finale) return startExam(st);
  if (writingOf(st) && !st.groups.length) return startWriting(st);
  newRound(st, "intro");
  mountPlay();
  // Islands with a boss offer the choice first, all others start at once.
  if ((st.boss || []).length || st.intro || st.write) islandIntro(st);
  else startRound(st, "isl");
}

function startWriting(st) {
  newRound(st, "text");
  mountPlay();
  writingTask(writingOf(st), { done: finishText });
}

function startRound(st, mode) {
  newRound(st, mode, mode === "boss" ? bossRound(st) : stationRound(st, app.p, today(), { listening: canSpeak() }));
  if (!app.G.queue.length) return go("map");
  mountPlay();
  say(mode === "boss" ? T.play.boss : T.play.start);
  show();
}

export function startMix() {
  const done = app.p.days[app.subj] === today();
  newRound(mixStation(), "mix", done ? [] : mixRound(app.cat, app.p, app.world, today(), { listening: canSpeak() }));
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
    tag: T.finale,
    symbol: "trophy",
    title: finale.name,
    text: T.examIntro(world.math),
    facts: [
      ["tasks", app.G.total, T.facts.tasks],
      ["tiles", parts, T.facts.parts],
      ["time", finale.minutes, T.facts.minutes],
    ],
    go: T.start,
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
  for (const key of ["i", "total", "miss", "streak", "wrong", "byTopic", "gain", "end", "text"])
    G[key] = run[key] ?? G[key];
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
  const kept = !!G?.cur && !G.done;
  const ended = !!G?.done;
  dispose();
  if (ended) home();
  else go("map", { kept });
}

export function dispose() {
  if (!app.G) return;
  clearInterval(app.G.tick);
  clearTimeout(app.G.timer);
  app.G = null;
}

/* Showing tasks */

export { say, setTitle };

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

/** What has to be done: always the first line of a card, with a symbol. Further sentences are quieter. */
export const askLine = (symbol, text, { lead = "" } = {}) => {
  const [first, ...more] = sentences(text);
  return h(
    "p",
    { class: "ask-line" },
    h("span", { class: "ico", html: icon(symbol) }),
    h(
      "span",
      { class: "ask-text hint" },
      lead ? h("em", null, lead) : null,
      h("b", { html: mx(first || "") }),
      more.map((x) => h("span", { html: ` ${mx(x)}` })),
    ),
  );
};

export const mineLabel = () =>
  h(
    "p",
    { class: "mine-label", "aria-hidden": "true" },
    h("i", { html: icon("arrow") }),
    h("span", null, T.yourAnswer),
  );

const ASK = {
  c: "tap",
  m: "tap",
  b: "tiles",
  t: "pen",
  v: "pen",
  k: "time",
  n: "calc",
  f: "search",
  r: "tree",
  w: "calc",
};

/** Whether the picture and the sentence fit side by side. */
const SMALL = new Set(["sign", "card", "box", "clock"]);

/** The picture already shows the calculation the question would repeat. */
const repeats = ({ scene: sc, q, t }) =>
  (sc?.k === "calc" && sc.lines?.[0] === q) || (sc?.k === "col" && !sc.text && t !== "n");

function introCard({ tag, symbol, title, text, go: label, run, facts = null }) {
  const { G } = app;
  G.busy = true;
  G.cur = null;
  G.keys = null;
  setProgress();
  const start = button(
    "primary big",
    label,
    () => {
      sound.tap();
      run();
    },
    { id: "begin" },
  );
  setTitle(title, tag);
  freshCard("menu").append(
    h(
      "div",
      { class: "lead" },
      h("span", { class: "big-icon", html: icon(symbol) }),
      h("div", null, facts ? h("p", { class: "choice-facts" }, factRow(facts)) : null, lines(text)),
    ),
    start,
  );
  focusSoon(start);
}

/**
 * Replaces the card so that every task slides in once. Menus keep the lettering on the frame, tasks show the progress
 * there.
 */
export function freshCard(cls = "", animate = true) {
  const card = h("article", { class: `card ${cls}${animate ? " enter" : ""}`, id: "card" });
  const before = $("#board").offsetHeight;
  $("#card").replaceWith(card);
  $("#sheet").hidden = true;
  $(".view-play").classList.remove("cheering");
  card.parentElement.scrollTop = 0;
  if (/task|writing/.test(cls)) setTitle("");
  tone(roundTone());
  // The caller fills the card in the same step; then the board takes its new height.
  queueMicrotask(() => {
    if (card.isConnected) settle(before);
  });
  return card;
}

/** Fits the board to its new content and lets it grow or shrink instead of jumping. */
function settle(before) {
  const el = $("#board");
  fit();
  const after = el.offsetHeight;
  if (calm() || el.classList.contains("arriving") || Math.abs(after - before) < 3) return;
  el.animate([{ height: `${before}px` }, { height: `${after}px` }], {
    duration: 260,
    easing: "cubic-bezier(.2,.8,.2,1)",
  });
}

/** Calm text: one thought per line. Lines that warn carry a sign. */
export function lines(text) {
  return h(
    "ul",
    { class: "lines-list" },
    sentences(text).map((x) => {
      const warn = /^(Achte|Pass auf|Lass dich nicht|Nicht jede|Minus vor)/.test(x) || /denke an/.test(x);
      return h(
        "li",
        { class: warn ? "warn" : null },
        warn ? h("span", { class: "ico", html: icon("alert") }) : null,
        h("span", { html: mx(x) }),
      );
    }),
  );
}

const factRow = (facts) =>
  facts.map(([sign, n, text]) =>
    h("span", null, h("i", { html: icon(sign) }), h("strong", null, String(n)), ` ${text}`),
  );

/** One way to play: symbol, name and what counts as symbol and number. */
const choiceCard = (cls, id, symbol, name, facts, run) => {
  const label = `${name}: ${facts.map(([, n, text]) => `${n} ${text}`).join(", ")}`;
  return h(
    "button",
    {
      type: "button",
      class: `choice ${cls}`,
      id,
      "aria-label": label,
      onclick: () => {
        sound.tap();
        run();
      },
    },
    h("span", { class: "choice-icon", html: icon(symbol) }),
    h("b", null, name),
    h("span", { class: "choice-facts" }, factRow(facts)),
  );
};

/** The words of a vocabulary island as one bar: sure, learned, new. */
function wordMeter({ sure, learned, fresh }) {
  const parts = [
    ["sure", sure, T.learn.sure],
    ["learned", learned, T.learn.learned],
    ["fresh", fresh, T.learn.fresh],
  ];
  return h(
    "div",
    { class: "word-meter", id: "words", role: "img", "aria-label": T.learn.meter(sure, learned, fresh) },
    h(
      "div",
      { class: "word-bar" },
      parts.map(([cls, k]) => (k ? h("i", { class: cls, style: `flex-grow:${k}` }) : null)),
    ),
    h(
      "p",
      { class: "word-key", "aria-hidden": "true" },
      parts.map(([cls, k, name]) => h("span", { class: cls }, h("i"), h("strong", null, String(k)), ` ${name}`)),
    ),
  );
}

function islandIntro(st) {
  const { G } = app;
  const gold = !!app.p.st[st.id]?.perfect;
  const count = st.groups.reduce((n, g) => n + g.n, 0);
  const boss = (st.boss || []).length;
  G.busy = true;
  setProgress();
  say(gold ? T.play.alreadyGold : boss ? T.play.dare : T.play.start);
  setTitle(st.name, T.level(st.level + 1));
  const words = st.learn ? wordState(app.p, st) : null;
  // A vocabulary island shows how far its words are. While some are new, the round introduces the next ones.
  const state = cardWords(st).length ? learnState(app.p, st) : null;
  const fresh = hasNewWords(app.p, st);
  const text = [st.intro || st.sub, words?.known && !fresh ? T.wordsKnown(words.known, words.all) : ""]
    .filter(Boolean)
    .join(" ");
  const card = freshCard("menu");
  card.append(text ? lines(text) : "", state ? wordMeter(state) : "");
  const learned = fresh ? learnedToday(app.p, app.cat.worlds[st.world], today()) : 0;
  if (learned >= DAY_NEW) {
    // Enough new words for one day: they hold better with a night in between. Nothing is locked.
    say(T.learn.rest);
    card.append(
      lines(T.learn.enough(learned)),
      button("primary big", T.learn.tomorrow, () => leave(), { id: "begin" }),
      button("quiet small", T.learn.more, () => startRound(st, "isl"), { id: "more" }),
    );
    return focusSoon($("#begin"));
  }
  card.append(
    h(
      "div",
      { class: `choices${boss || st.write ? "" : " one"}` },
      choiceCard(
        "main",
        "normal",
        "play",
        T.normalRound,
        fresh
          ? [
              ["book", Math.min(PACK, state.fresh), T.facts.newWords(Math.min(PACK, state.fresh))],
              ["time", "7", T.facts.minutes],
              ["star", "3", T.facts.stars],
            ]
          : [
              ["tasks", count, T.facts.tasks],
              ["time", "5", T.facts.minutes],
              ["star", "3", T.facts.stars],
            ],
        () => startRound(st, "isl"),
      ),
      boss
        ? choiceCard(
            "boss",
            "boss",
            "crown",
            T.bossRound,
            [
              ["tasks", boss, T.facts.hard],
              ["heart", "0", T.facts.mistakes],
              ["island", T.facts.gold, T.facts.island],
            ],
            () => startRound(st, "boss"),
          )
        : null,
      st.write
        ? choiceCard("text", "write", "pen", T.ownText, [["pen", st.write.min || 5, T.facts.sentences]], () =>
            startWriting(st),
          )
        : null,
    ),
  );
  focusSoon($("#normal"));
}

const ctxFor = (it) => {
  const { G } = app;
  const shownAt = Date.now();
  return {
    exam: G.mode === "exam",
    second: G.second,
    struck: G.struck,
    stage: G.stage,
    busy: () => app.G !== G || G.busy,
    /** Guards against the Enter key that opened the task. */
    settled: () => Date.now() - shownAt > 350,
    answer: (ok, info = {}) => judge(it, ok, info),
    next,
    miss: (info) => vocabMiss(it, info),
    solved: (info) => vocabSolved(it, info),
    passed: () => vocabPassed(),
    learned: () => cardDone(),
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
  // The card of a new word: the word itself is what is given, the meaning stands below it.
  const isCard = raw.role === ROLE.CARD && !!raw.card;
  const it = isCard
    ? { ...raw, hint: T.card.hint, de: raw.q, q: raw.card.en }
    : raw.ma || G.mode === "isl"
      ? raw
      : asTyped(raw);
  const show1 = isCard ? learnCard : it.t === "v" ? vocab : (it.ma ? maths : english)[it.t];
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

  const card = freshCard(`task type-${isCard ? "l" : it.t}${G.mode === "boss" ? " boss" : ""}`, !G.second && !same);
  const inTokens = it.t === "f" && !it.rows && it.q?.replace(/\s/g, "") === asList(it.toks).join("").replace(/\s/g, "");
  const lang = isCard ? "en" : it.ma || it.t === "v" || /[äöüß]/i.test(it.q || "") ? null : "en";
  // Beside a tree the question says what to do and the hint helps.
  const swap = it.scene?.k === "tree" && it.t === "b";
  const [task, given] = swap ? [`${it.q} ${it.hint}`, ""] : [it.hint, inTokens || repeats(it) ? "" : it.q || ""];
  const long = given.length > 90;
  const words =
    long && it.ma
      ? sentences(given)
          .map((x) => `<span class="line">${mx(x)}</span>`)
          .join("")
      : it.ma
        ? mx(given)
        : withGap(given);
  const pic = it.scene?.k === "log" && given.includes(it.scene.w) ? "" : scene(it.scene, it);
  // Vocabulary says which language is given: the English word or sentence, or the German meaning to translate.
  const tongue = isCard || (it.t === "v" && given.includes("___")) ? "en" : it.t === "v" && !it.scene ? "de" : "";
  // Always the same three places: what to do, what is given, my answer.
  const ctx = ctxFor(it);
  const ask = askLine(it.scene?.k === "hear" ? "sound" : isCard ? "book" : ASK[it.t], task, {
    lead: G.second ? T.secondTry : "",
  });
  if (!isCard) ask.append(revealButton(it, ctx));
  card.append(
    ask,
    pic || given
      ? h("section", {
          class: `given${SMALL.has(it.scene?.k) && !(it.scene.n > 2) ? " beside" : ""}${pic ? " with-scene" : ""}`,
          html:
            pic +
            (given
              ? `<h2 class="question${long ? " text" : given.length > 34 ? " long" : ""}"${lang ? ' lang="en"' : ""}>${tongue ? flag(tongue) : ""}${words}</h2>`
              : ""),
        })
      : "",
    (pic ? it.scene.k !== "read" : long || (given && (it.opts || []).join("").length > 200)) && "cbmrw".includes(it.t)
      ? peekButton()
      : "",
    h("section", { class: "mine", id: "mine", "aria-label": T.yourAnswer }, mineLabel()),
  );
  if (scrolled) card.querySelector(".paper").scrollTop = scrolled;
  if (isCard) {
    card.querySelector(".given").append(...cardFacts(it, { meaning: true }));
    say(T.card.look);
    speak(it.card.en);
  }
  if (raw.role === ROLE.FIRST) say(T.card.first);
  announce(card.innerText);
  G.keys = show1(it, card.querySelector("#mine"), ctx) || null;

  // Where the picture above the pad is long, the place to fill comes into view.
  requestAnimationFrame(() => card.querySelector(".cur")?.scrollIntoView({ block: "nearest" }));
  if (it.scene?.k === "log") speak(it.scene.w);
  if (it.scene?.k === "hear") {
    const hear = $("#hear");
    if (canSpeak()) {
      hear.onclick = () => {
        speak(it.scene.say, { always: true });
        focusSoon($("#word") || $("#typed"));
      };
      if (!G.second) speak(it.scene.say, { always: true });
    } else hear.replaceWith(h("p", { class: "soft" }, T.noVoice(it.scene.say)));
  }
}

/**
 * The way on from every task, at the same place from the first moment. It shows the solution and counts as not known;
 * in the finale the task is passed without points and without the solution.
 */
function revealButton(it, ctx) {
  const { G } = app;
  return button(
    "quiet small",
    [h("i", { html: icon(ctx.exam ? "right" : "eye") }), h("span", null, ctx.exam ? T.skipTask : T.reveal)],
    () => {
      if (ctx.busy()) return;
      if (ctx.reveal && !ctx.exam) return ctx.reveal();
      judge(it, false, it.ma ? { shown: true } : { ...solutionOf(it), shown: true });
    },
    { id: "reveal", "aria-label": ctx.exam ? T.skipTask : T.reveal },
  );
}
const solutionOf = (it) => (it.t === "v" ? { text: asList(it.ans)[0] } : solution(it));

/** On a very small board: changes between what is given and the answers. Hidden wherever both fit. */
function peekButton() {
  const btn = h(
    "button",
    {
      type: "button",
      class: "btn small",
      id: "peek",
      onclick: () => {
        btn.textContent = btn.closest(".card").classList.toggle("answers") ? T.toGiven : T.toAnswers;
        fit();
      },
    },
    T.toAnswers,
  );
  return btn;
}

/** For the browser test: puts a task on the board of the running round. */
export function showTask(it) {
  const { G } = app;
  if (!G.queue.length) startRound(G.st, "isl");
  Object.assign(app.G, { second: false, struck: null, stage: 0, sceneKey: "" });
  app.G.queue[app.G.i] = it;
  show();
}

/* Judging */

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
  const btn = button("primary", label, action, { id: "next", "data-key": "↵" });
  morph($("#board"), () => {
    el.replaceChildren(h("div", { class: "sheet-text", html }), btn);
    el.hidden = false;
    // Where both do not fit together, a tap changes between the reason and the way of calculating.
    $("#way")?.addEventListener("click", (e) => {
      e.target.textContent = el.classList.toggle("show-way") === !el.querySelector(".column") ? T.showWhy : T.showWay;
      fit();
    });
    // Everything that was needed to answer makes room for the explanation.
    $("#card").classList.add("judged");
    fit();
    // No room for Kroko's stunt: it comes first, the explanation unfolds afterwards. The button works all the time.
    const root = $(".view-play");
    if (kind !== "good" || calm() || isWide() || $("#figure").offsetHeight >= 190) return;
    root.classList.add("cheering");
    fit();
    later(() => {
      if (el.isConnected)
        morph($("#board"), () => {
          root.classList.remove("cheering");
          fit();
        });
    }, 1450);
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
  say(
    !first
      ? T.play.fixed
      : G.streak >= 3
        ? T.play.streak(G.streak)
        : T.praise[Math.floor(Math.random() * T.praise.length)],
  );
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

/** Looking at the solution is no mistake to be punished: no shaking, no sound of a miss. */
function reveal() {
  const { G } = app;
  G.streak = 0;
  setStreak();
  sound.tap();
  $("#card").classList.add("shown");
  say(T.play.revealed);
}

const mathSolution = (it) => {
  if (it.t === "w") return column(it.op, it.a, it.b);
  const right = asList(it.right);
  if (it.t === "f" && !it.rows)
    return `<p class="solution">${it.toks.map((t, i) => (right.includes(i) ? `<mark>${mx(t)}</mark>` : mx(t))).join(" ")}</p>`;
  if (it.t === "f") return `<p>${T.wrongLine(right[0] + 1)}</p>${steps([it.toks[right[0]]])}`;
  if (it.t === "m") return `<p class="solution">${right.map((i) => mx(it.opts[i])).join("<br>")}</p>`;
  return `<p class="solution">${it.keep ? T.answerIs : ""}${mx(solutionText(it))}</p>`;
};

function judge(it, ok, info) {
  const { G } = app;
  const raw = G.queue[G.i];
  G.busy = true;
  G.keys = null;
  G.judgedAt = Date.now();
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
    ? (it.why
        ? `<div class="why">${sentences(it.why)
            .map((x) => `<p>${mx(x)}</p>`)
            .join("")}</div>`
        : "") +
      (it.steps?.length ? `<div class="way">${steps(it.steps)}</div>` : "") +
      (it.why && it.steps?.length
        ? `<button type="button" class="btn quiet small" id="way">${it.t === "w" ? T.showWhy : T.showWay}</button>`
        : "")
    : it.rule
      ? `<div class="rule"><span class="rule-name">${icon("book")}${T.rule}</span>${rule(it.rule)}</div>`
      : "";

  // The answer moves into the gap, so the sentence is read where it was asked.
  const gap = $("#card .given .gap");
  if (gap && !it.ma && (ok || info.shown || !(it.rule && !G.second && !raw.retry))) {
    const word = info.fill || rightOf(it);
    gap.textContent = word;
    gap.classList.add("filled");
  }

  if (ok) {
    G.second = false;
    G.struck = null;
    remember(G.i + 1);
    cheer(first);
    if (!it.ma) speak(it.scene?.k === "hear" ? it.scene.say : info.text);
    sheet(
      "good",
      `<h3>${esc(info.near || (first ? T.right : T.play.fixed))}</h3>${it.ma && !info.near ? `<div class="if-dense">${solved}</div>` : solved}${why}`,
      next,
    );
    // Whatever there is to read stays until the player moves on.
    if (!why && !info.near) G.timer = later(next, 1800);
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
  const again = !info.shown && !it.ma && !G.second && !raw.retry && it.rule && !(it.t === "c" && it.opts.length < 3);
  if (again) {
    G.second = true;
    G.struck = info.struck || null;
    remember(G.i, { second: true, struck: G.struck });
    stumble(T.play.oneMore);
    sheet(
      "bad",
      `<h3>${esc(info.near || T.notQuite)}</h3><p>${T.lookAtRule}</p>${why}`,
      () => {
        mood("idle");
        show();
      },
      T.tryAgain,
    );
    return;
  }

  G.second = false;
  G.struck = null;
  if (!raw.retry) G.queue.push(retryOf(app.cat, raw));
  remember(G.i + 1);
  if (info.shown) reveal();
  else stumble(T.play.close);
  if (!it.ma) speak(info.text);
  sheet("bad", `<h3>${esc(info.near || T.solutionIs)}</h3>${solved}${why}`, next);
}

/* Vocabulary explains itself inside the card, see tasks/vocab.js. */

function vocabMiss(it, { first, stage, shown }) {
  const { G } = app;
  const raw = G.queue[G.i];
  if (first && !raw.retry && raw.role !== ROLE.FIRST) book(it, false, asList(it.ans)[0]);
  G.stage = stage;
  remember(G.i, { stage });
  if (shown) return reveal();
  stumble(T.play.oneMore);
  later(() => {
    if (!G.busy) tone(roundTone());
    fit();
  }, 900);
}

function vocabSolved(it, { clean, copied }) {
  const { G } = app;
  const raw = G.queue[G.i];
  const first = clean && !raw.retry;
  G.busy = true;
  G.judgedAt = Date.now();
  // The first question after a card comes with the first letters: it is practice, the second one counts.
  const counts = raw.role !== ROLE.FIRST;
  if (first && counts) book(it, true);
  // Copied from the solution is not known yet: the word returns at the end of the round.
  if (copied && !raw.retry && counts) G.queue.push(retryOf(app.cat, raw));
  G.stage = 0;
  remember(G.i + 1);
  cheer(first);
  if (!copied) G.timer = later(next, first ? 1700 : 2600);
}

/** Goes on without typing the word. Like a copied word it returns once at the end of the round. */
function vocabPassed() {
  const { G } = app;
  if (G.busy) return;
  const raw = G.queue[G.i];
  if (!raw.retry && raw.role !== ROLE.FIRST) G.queue.push(retryOf(app.cat, raw));
  remember(G.i + 1);
  next();
}

/** The word of a card is copied: on to the next one. Nothing is booked. */
function cardDone() {
  const { G } = app;
  G.busy = true;
  G.judgedAt = Date.now();
  remember(G.i + 1);
  sound.ok(0);
  tone("good");
  mood("correct", { streak: G.streak, first: false });
  say(T.card.done);
  G.timer = later(next, 1500);
}

/* Moving on */

function next() {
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
  introCard({
    tag: T.repeatRound,
    symbol: "bolt",
    title: T.repeatTitle(G.queue.length - G.i),
    text: G.world.math ? T.repeatMaths : T.repeatEnglish,
    go: T.letsGo,
    run: show,
  });
}

function examWriting() {
  const { G } = app;
  G.writing = true;
  writingTask(G.world.finale.write, { exam: true, change: () => remember(G.i), done: () => finishExam() });
  remember(G.i);
}

function bossLost() {
  const { st } = app.G;
  introCard({
    tag: st.name,
    symbol: "crown",
    title: T.bossLostTitle,
    text: T.bossLostText,
    go: T.normalRound,
    run: () => startRound(st, "isl"),
  });
}

/* Keyboard */

export function watchKeys() {
  addEventListener("keydown", (e) => {
    const { G } = app;
    if (!G || app.view !== "play" || e.metaKey || e.ctrlKey || e.altKey || document.querySelector("dialog[open]"))
      return;
    const forward = $("#sheet")?.hidden === false ? $("#next") : $(".word-form.solved #check");
    if (forward && G.busy && movesOn(e, G.judgedAt, () => forward.click())) return;
    if (e.repeat || forward || e.target.matches?.("input, textarea, select")) return;
    const onButton = e.target.matches?.("button, a, summary");
    // Enter and space on a focused button belong to that button.
    if (onButton && (e.key === "Enter" || e.key === " ") && !e.target.matches(".key, .tile, .digit")) return;
    if (!G.busy && G.keys?.(e)) return e.preventDefault();
    if (e.key === "Enter" && G.busy && !onButton) $("#card #begin, #card #normal")?.click();
  });
  watchRelease();
  // Touching the feedback stops the automatic move to the next task.
  addEventListener("pointerdown", (e) => {
    if (app.G?.timer && e.target.closest?.("#sheet, .word-help") && !e.target.closest("#next"))
      clearTimeout(app.G.timer);
  });
}
