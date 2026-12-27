/** Profiles, exam dates, export and import. */
import { h } from "../dom.js";
import { app, discardBroken, go, save, useProfile } from "../app.js";
import { ask, backButton, board, button, hud, legal, withIcon } from "../parts.js";
import { arrive, setBoard } from "../world.js";
import { backdrop } from "./map.js";
import { icon } from "../icons.js";
import { installed } from "../fullscreen.js";
import { sound } from "../sound.js";
import { subjectStars } from "../../core/progress.js";
import { addProfile, exportText, importInto, NAME_MAX, parseImport, removeProfile, renameProfile } from "../../core/storage.js";
import { T } from "../text.de.js";

function download(text, name) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  h("a", { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

const fileDate = () => new Date().toISOString().slice(0, 10);

export function importButton(done) {
  const note = h("p", { class: "form-note", role: "status", id: "import-note" });
  const file = h("input", { type: "file", id: "import-file", accept: ".json,application/json", class: "hidden-file", "aria-label": T.importFile, onchange: async () => {
    const picked = file.files[0];
    if (!picked) return;
    try {
      const first = Object.fromEntries(app.cat.subjects.map((s) => [s.id, s.worlds[0]]));
      const legacy = Object.assign({}, ...Object.values(app.cat.worlds).map((w) => w.extras.legacy));
      const result = importInto(app.db, parseImport(await picked.text(), first, legacy));
      useProfile(app.db.cur);
      save();
      sound.ok();
      done(result);
    } catch (err) {
      note.textContent = T.importErrors[err.message] || T.importErrors.unreadable;
    }
    file.value = "";
  } });
  return h("div", { class: "import" }, button("quiet", withIcon("load", T.importFile), () => file.click(), { id: "import" }), file, note);
}

/** Ways out of an unreadable state: keep a copy, then start over on purpose. */
export function rescueButtons() {
  return h("div", { class: "row" },
    button("small", T.rescueSave, () => download(app.raw || "", `kroko-quest-${fileDate()}-unlesbar.txt`), { id: "rescue" }),
    button("small danger", T.rescueReset, async () => {
      if (!(await ask({ title: T.rescueTitle, text: T.rescueText, yes: T.rescueYes, danger: true }))) return;
      discardBroken();
      go("welcome");
    }, { id: "reset" }));
}

function profileRow(id, p, redraw) {
  const current = id === app.db.cur;
  const stars = app.cat.subjects.reduce((n, s) => n + subjectStars(app.cat, p, s.id), 0);
  const row = h("li", { class: `profile${current ? " on" : ""}`, data: { id } });
  const show = () => row.replaceChildren(
    h("button", { type: "button", class: "profile-pick", "aria-current": current ? "true" : null, onclick: () => {
      useProfile(id);
      save();
      sound.tap();
      go("map");
    } }, h("b", null, p.name), h("span", null, current ? T.playingNow(stars) : T.starCount(stars))),
    button("quiet small rename", h("span", { html: icon("pen") }), edit, { "aria-label": T.renameOf(p.name), title: T.rename }),
    button("quiet small remove", h("span", { html: icon("bin") }), async () => {
      if (!(await ask({ title: T.removeTitle(p.name), text: T.removeText, yes: T.removeYes, danger: true }))) return;
      removeProfile(app.db, id);
      useProfile(app.db.cur);
      save();
      if (app.p) redraw();
      else go("welcome");
    }, { "aria-label": T.removeOf(p.name), title: T.remove }));
  const edit = () => {
    const input = h("input", { class: "field", value: p.name, maxlength: NAME_MAX, "aria-label": T.newName, autocomplete: "off", spellcheck: "false" });
    row.replaceChildren(h("form", { class: "row grow", onsubmit: (e) => {
      e.preventDefault();
      if (!renameProfile(app.db, id, input.value)) return input.focus();
      save();
      redraw();
    } }, input, button("primary small", T.saveName, null, { type: "submit" }), button("quiet small", T.cancel, show)));
    input.select();
  };
  show();
  return row;
}

function dateField(subject) {
  const id = `date-${subject.id}`;
  return h("div", { class: "date" },
    h("label", { for: id }, T.dateOf(subject.name)),
    h("input", { type: "date", id, class: "field", value: app.p.dates[subject.id] || "", onchange: (e) => {
      if (e.target.value) app.p.dates[subject.id] = e.target.value;
      else delete app.p.dates[subject.id];
      save();
    } }));
}

export function profiles(root, { note = "" } = {}) {
  const redraw = (text) => go("profiles", { note: text });
  const name = h("input", { class: "field", id: "new-name", maxlength: NAME_MAX, "aria-label": T.newProfileName, placeholder: T.newProfileName, autocomplete: "off", spellcheck: "false" });
  const sign = board({ card: h("article", { class: "card" },
      h("h2", { class: "title", "data-focus": true }, T.screen.profiles),
      note ? h("p", { class: "good-note", role: "status" }, note) : null,
      app.blocked === "broken" ? h("div", { class: "notice" }, h("p", null, T.storageBroken), rescueButtons()) : null,
      h("ul", { class: "profiles" }, Object.entries(app.db.profiles).map(([id, p]) => profileRow(id, p, redraw))),
      h("form", { class: "row", onsubmit: (e) => {
        e.preventDefault();
        const id = addProfile(app.db, name.value);
        if (!id) return name.focus();
        useProfile(id);
        save();
        go("map");
      } }, name, button("primary small", T.addProfile, null, { type: "submit", id: "add" })),
      h("section", { class: "block" },
        h("h3", null, T.datesTitle(app.p.name)),
        h("p", { class: "soft" }, T.datesHint),
        h("div", { class: "dates" }, app.cat.subjects.map(dateField))),
      h("section", { class: "block" },
        h("h3", null, T.gearTitle),
        button("", withIcon("gear", T.changeGear), () => go("gear", { from: "map" }), { id: "to-gear" })),
      h("section", { class: "block" },
        h("h3", null, T.report),
        h("p", { class: "soft" }, T.reportHint),
        button("", withIcon("report", T.openReport), () => go("report"), { id: "report" })),
      h("section", { class: "block" },
        h("h3", null, T.dataTitle),
        h("p", { class: "soft" }, T.dataHint),
        h("div", { class: "row" },
          button("quiet", withIcon("down", T.exportFile), () => download(exportText(app.db), `kroko-quest-${fileDate()}.json`), { id: "export" }),
          importButton((result) => redraw(T.imported(result))))),
      installed() ? null : h("section", { class: "block", id: "homescreen" }, h("h3", null, T.homescreenTitle), h("p", { class: "soft" }, T.homescreenHint)),
      h("section", { class: "block" }, h("p", { class: "soft" }, T.privacyLine), legal())) });
  root.append(hud({ back: backButton() }), h("main", { class: "desk" }, sign));
  arrive(sign, backdrop());
  return () => setBoard(null);
}
