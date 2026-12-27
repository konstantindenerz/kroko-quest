/** Learning report. It only reads: no change of profile, subject or progress. */
import { h } from "../dom.js";
import { app, go, today } from "../app.js";
import { board, hud, mapButton } from "../parts.js";
import { arrive, setBoard } from "../world.js";
import { backdrop } from "./map.js";
import { reportModel } from "../../core/report.js";
import { DAY, dayOf } from "../../core/util.js";
import { T } from "../text.de.js";

const day = (n) => {
  const d = new Date(n * DAY);
  return `${T.weekdays[d.getUTCDay()]} ${d.getUTCDate()}.${d.getUTCMonth() + 1}.`;
};
const time = (ms) => {
  const d = new Date(ms);
  return `${day(dayOf(ms))}, ${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
};
const ago = (n) => T.ago(today() - n);
const place = (sid) => {
  const st = app.cat.stations[sid];
  return !st ? "" : st.finale ? T.finale : T.placeOf(st.name, st.level + 1);
};

const block = (title, ...content) => h("section", { class: "report-block" }, h("h3", null, title), content);
const line = (text) => h("p", { class: "soft" }, text);

function weakItem(x) {
  return h(
    "li",
    null,
    h(
      "div",
      null,
      h("b", null, x.label),
      x.sid && app.cat.stations[x.sid]?.name !== x.label ? h("small", null, place(x.sid)) : null,
      x.items.map((i) =>
        h("small", null, `${i.q.replace("___", "…")} · ${T.solutionShort} `, h("b", { lang: "en" }, i.sol)),
      ),
    ),
    h(
      "div",
      { class: "right" },
      h("span", null, T.mistakes(x.mistakes)),
      h("small", null, T.lastMistake(ago(x.last))),
      h("small", null, T.sinceThen(x.since)),
    ),
  );
}

function step(s) {
  switch (s.k) {
    case "repeat":
      return T.steps.repeat(place(s.sid), s.labels);
    case "mix":
      return T.steps.mix(s.labels);
    case "part":
      return T.steps.part(s.part.name, s.part.ok, s.part.n, place(s.part.sid));
    case "fresh":
      return T.steps.fresh(place(s.sid));
    case "finale":
      return T.steps.finale;
    default:
      return T.steps.none;
  }
}

function roundText(e) {
  const where =
    e.id === "mix" ? T.mix : e.k === "exam" ? T.finale : (e.k === "boss" ? `${T.boss}, ` : "") + (place(e.id) || e.id);
  const result = e.k === "text" ? T.textStars(e.ok) : e.k === "exam" ? T.points(e.ok, e.n) : T.outOf(e.ok, e.n);
  const missed = e.labels.length ? ` · ${T.missed(e.labels, e.more)}` : "";
  return `${time(e.t)} · ${where} · ${result}${missed}`;
}

function subjectReport(p, subject) {
  const m = reportModel(app.cat, p, subject.id, today());
  return h(
    "article",
    { class: "report-card", data: { subject: subject.id } },
    h("h2", null, subject.name),
    h(
      "ul",
      { class: "report-stats" },
      h("li", null, h("b", null, `${m.stars}/${m.maxStars}`), T.stars),
      h("li", null, h("b", null, `${m.gold.length}/${m.islands}`), T.goldenIslands),
      h(
        "li",
        null,
        h("b", null, m.lastDay ? day(m.lastDay) : "–"),
        m.lastDay ? T.lastPlayed(ago(m.lastDay)) : T.neverPlayed,
      ),
    ),
    block(
      T.whatHelps,
      m.steps.length
        ? h(
            "ol",
            null,
            m.steps.map((s) => h("li", null, step(s))),
          )
        : line(T.tooLittle),
    ),
    block(
      T.weakTitle,
      m.weak.length
        ? h("ul", { class: "report-rows" }, m.weak.map(weakItem))
        : line(m.enough ? T.nothingWeak : T.tooLittle),
      m.weakMore ? line(T.andMore(m.weakMore)) : null,
    ),
    block(
      T.strongTitle,
      line(m.gold.length ? T.goldList(m.gold.map((s) => s.name)) : T.noGold),
      m.fixed.length ? line(T.fixedList(m.fixed)) : null,
    ),
    m.fresh.length ? block(T.freshTitle, line(m.fresh.map((s) => s.name).join(", "))) : null,
    m.exams.length
      ? block(
          T.finales,
          h(
            "ul",
            { class: "report-rows" },
            m.exams.map((e) =>
              h(
                "li",
                null,
                h(
                  "div",
                  null,
                  h("b", null, day(e.day)),
                  h("small", null, `${T.points(e.pts, e.total)} · ${T.gradeShort(e.grade)}`),
                ),
                h(
                  "div",
                  { class: "right" },
                  (e.parts || []).map((x) =>
                    h("small", { class: x === e.worst ? "weak" : "" }, `${x.name}: ${x.ok}/${x.n}`),
                  ),
                ),
              ),
            ),
          ),
        )
      : null,
    m.rounds.length
      ? block(
          T.lastRounds,
          h(
            "ul",
            { class: "report-log" },
            m.rounds.map((e) => h("li", null, roundText(e))),
          ),
        )
      : null,
  );
}

export function report(root, { id = app.db.cur } = {}) {
  const p = app.db.profiles[id];
  const all = Object.entries(app.db.profiles);
  const sign = board({
    title: T.report,
    card: h(
      "article",
      { class: "card" },
      h("p", { class: "soft" }, T.reportLead(p.name)),
      all.length > 1
        ? h(
            "div",
            { class: "row", role: "group", "aria-label": T.screen.profiles },
            all.map(([key, x]) =>
              h(
                "button",
                {
                  type: "button",
                  class: "btn small quiet",
                  "aria-pressed": String(key === id),
                  data: { profile: key },
                  onclick: () => go("report", { id: key }),
                },
                x.name,
              ),
            ),
          )
        : null,
      app.cat.subjects.map((s) => subjectReport(p, s)),
      h("p", { class: "soft" }, T.reportFoot),
      h("div", { class: "row centre" }, mapButton()),
    ),
  });
  root.append(hud(), h("main", { class: "desk" }, sign));
  arrive(sign, backdrop());
  return () => setBoard(null);
}
