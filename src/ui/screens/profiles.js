/** Who is playing? Below that, quietly: gear, report, backup and legal notes. */
import { h } from "../dom.js";
import { app, discardBroken, go, save, useProfile } from "../app.js";
import { ask, board, button, hud, legal, mapButton, withIcon } from "../parts.js";
import { arrive, setBoard } from "../world.js";
import { backdrop } from "./map.js";
import { icon } from "../icons.js";
import { installed } from "../fullscreen.js";
import { sound } from "../sound.js";
import { subjectStars } from "../../core/progress.js";
import {
  addProfile,
  exportText,
  importInto,
  NAME_MAX,
  parseImport,
  removeProfile,
  renameProfile,
} from "../../core/storage.js";
import { T } from "../text.de.js";

function download(text, name) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  h("a", { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

const fileDate = () => new Date().toISOString().slice(0, 10);

export function importButton(done) {
  const note = h("p", { class: "form-note", role: "status", id: "import-note" });
  const file = h("input", {
    type: "file",
    id: "import-file",
    accept: ".json,application/json",
    class: "hidden-file",
    "aria-label": T.importFile,
    onchange: async () => {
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
    },
  });
  return h(
    "div",
    { class: "import" },
    button("quiet", withIcon("load", T.importFile), () => file.click(), { id: "import" }),
    file,
    note,
  );
}

/** Ways out of an unreadable state: keep a copy, then start over on purpose. */
export function rescueButtons() {
  return h(
    "div",
    { class: "row" },
    button("small", T.rescueSave, () => download(app.raw || "", `kroko-quest-${fileDate()}-unlesbar.txt`), {
      id: "rescue",
    }),
    button(
      "small danger",
      T.rescueReset,
      async () => {
        if (!(await ask({ title: T.rescueTitle, text: T.rescueText, yes: T.rescueYes, danger: true }))) return;
        discardBroken();
        go("welcome");
      },
      { id: "reset" },
    ),
  );
}

function profileRow(id, p, redraw) {
  const current = id === app.db.cur;
  const stars = app.cat.subjects.reduce((n, s) => n + subjectStars(app.cat, p, s.id), 0);
  const row = h("li", { class: `profile${current ? " on" : ""}`, data: { id } });
  const show = () =>
    row.replaceChildren(
      h(
        "button",
        {
          type: "button",
          class: "profile-pick",
          "aria-current": current ? "true" : null,
          onclick: () => {
            useProfile(id);
            save();
            sound.tap();
            go("map");
          },
        },
        h("b", null, p.name),
        h("span", null, current ? T.playingNow(stars) : T.starCount(stars)),
      ),
      button("quiet small rename", h("span", { html: icon("pen") }), edit, {
        "aria-label": T.renameOf(p.name),
        title: T.rename,
      }),
      button(
        "quiet small remove",
        h("span", { html: icon("bin") }),
        async () => {
          if (!(await ask({ title: T.removeTitle(p.name), text: T.removeText, yes: T.removeYes, danger: true })))
            return;
          removeProfile(app.db, id);
          useProfile(app.db.cur);
          save();
          if (app.p) redraw();
          else go("welcome");
        },
        { "aria-label": T.removeOf(p.name), title: T.remove },
      ),
    );
  const edit = () => {
    const input = h("input", {
      class: "field",
      value: p.name,
      maxlength: NAME_MAX,
      "aria-label": T.newName,
      autocomplete: "off",
      spellcheck: "false",
      onkeydown: (e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          show();
        }
      },
    });
    row.replaceChildren(
      h(
        "form",
        {
          class: "row grow",
          onsubmit: (e) => {
            e.preventDefault();
            if (!renameProfile(app.db, id, input.value)) return input.focus();
            save();
            redraw();
          },
        },
        input,
        button("primary small", T.saveName, null, { type: "submit" }),
        button("quiet small", T.cancel, show),
      ),
    );
    input.select();
  };
  show();
  return row;
}

const entry = (name, title, hint, onclick, id) =>
  h(
    "button",
    { type: "button", class: "entry", id, onclick },
    h("span", { class: "ico", html: icon(name) }),
    h("span", null, h("b", null, title), hint ? h("small", null, hint) : null),
    h("span", { class: "ico", html: icon("right") }),
  );

/** Second page: what is rarely needed. */
function more(redraw) {
  return h(
    "article",
    { class: "card" },
    h(
      "section",
      { class: "more" },
      h("h3", null, T.dataTitle),
      h("p", { class: "soft data-hint" }, T.dataHint),
      h(
        "div",
        { class: "row" },
        button(
          "quiet small",
          withIcon("down", T.exportFile),
          () => download(exportText(app.db), `kroko-quest-${fileDate()}.json`),
          { id: "export" },
        ),
        importButton((result) => redraw(T.imported(result))),
      ),
      installed()
        ? null
        : entry("full", T.homescreenTitle, "", () => go("profiles", { page: "homescreen" }), "homescreen"),
    ),
    h("p", { class: "soft privacy" }, T.privacyLine),
    h("div", { class: "row centre" }, mapButton()),
  );
}

const PAGE = 3; // players per page

export function profiles(root, { note = "", page = 0 } = {}) {
  const redraw = (text) => go("profiles", { note: text });
  const all = Object.entries(app.db.profiles).sort(([a], [b]) => (b === app.db.cur) - (a === app.db.cur));
  const pages = Math.ceil(all.length / PAGE);
  const name = h("input", {
    class: "field",
    id: "new-name",
    maxlength: NAME_MAX,
    "aria-label": T.newProfileName,
    placeholder: T.newProfileName,
    autocomplete: "off",
    spellcheck: "false",
  });
  const who = () =>
    h(
      "article",
      { class: "card" },
      note ? h("p", { class: "good-note", role: "status" }, note) : null,
      app.blocked === "broken" ? h("div", { class: "notice" }, h("p", null, T.storageBroken), rescueButtons()) : null,
      h(
        "ul",
        { class: "profiles" },
        all.slice(page * PAGE, (page + 1) * PAGE).map(([id, p]) => profileRow(id, p, redraw)),
      ),
      pages > 1
        ? button("quiet small", T.otherPlayers(page + 1, pages), () => go("profiles", { page: (page + 1) % pages }), {
            id: "others",
          })
        : null,
      h(
        "form",
        {
          class: "row",
          onsubmit: (e) => {
            e.preventDefault();
            const id = addProfile(app.db, name.value);
            if (!id) return name.focus();
            useProfile(id);
            save();
            go("map");
          },
        },
        name,
        button("primary small", T.addProfile, null, { type: "submit", id: "add" }),
      ),
      h(
        "section",
        { class: "more" },
        entry("gear", T.gearTitle, T.gearHint, () => go("gear", { from: "map" }), "to-gear"),
        entry("report", T.report, T.reportHint, () => go("report"), "report"),
        entry("load", T.more, T.moreHint, () => go("profiles", { page: "more" }), "more"),
      ),
      legal(),
    );
  const second = page === "more" || page === "homescreen";
  const homescreen = () =>
    h("article", { class: "card" }, h("p", null, T.homescreenHint), h("div", { class: "row centre" }, mapButton()));
  const sign = board({
    title: page === "homescreen" ? T.homescreenTitle : second ? T.more : T.screen.profiles,
    exit: second ? { label: T.back, to: () => go("profiles", page === "more" ? {} : { page: "more" }) } : {},
    card: page === "homescreen" ? homescreen() : second ? more(redraw) : who(),
  });
  root.append(hud(), h("main", { class: "desk" }, sign));
  arrive(sign, backdrop());
  return () => setBoard(null);
}
