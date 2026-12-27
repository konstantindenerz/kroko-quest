/** First start: the player chooses a name. */
import { h } from "../dom.js";
import { app, go, save, useProfile } from "../app.js";
import { board, button, legal, storageNotice } from "../parts.js";
import { arrive, setBoard, show } from "../world.js";
import { isWide } from "./play-view.js";
import { themeOf } from "../../core/themes.js";
import { sound } from "../sound.js";
import { wordmark } from "../wordmark.js";
import { addProfile, NAME_MAX } from "../../core/storage.js";
import { importButton, rescueButtons } from "./profiles.js";
import { T } from "../text.de.js";

export function welcome(root, { opening = false } = {}) {
  const note = h("p", { class: "form-note", role: "alert" });
  const input = h("input", {
    id: "name", class: "field", maxlength: NAME_MAX, autocomplete: "off", spellcheck: "false", enterkeyhint: "go", "aria-describedby": "name-note",
  });
  const start = (e) => {
    e.preventDefault();
    const id = addProfile(app.db, input.value);
    if (!id) {
      note.textContent = T.nameMissing;
      input.focus();
      return;
    }
    useProfile(id);
    save();
    sound.win();
    go("map");
  };
  const figure = h("div", { class: "figure" });
  const sign = board({ card: h("article", { class: "card" },
    app.blocked === "broken" ? h("div", { class: "notice", role: "alert" }, h("p", null, T.storageBroken), rescueButtons()) : storageNotice(),
    h("form", { class: "name-form", onsubmit: start },
      h("label", { for: "name" }, T.askName),
      input,
      h("small", { id: "name-note" }, T.nameHint),
      note,
      button("primary big", T.letsGo, null, { type: "submit", id: "begin", "data-start": true })),
    importButton(() => go("map")), legal()) });
  root.append(h("h1", { class: "brand" }, wordmark({ size: "large", flicker: true })), figure, h("main", { class: "desk" }, sign));
  // The first time the camera takes the long way over the water.
  const theme = themeOf(app.cat.subjects[0].worlds[0]);
  arrive(sign, show("title", { figure, face: isWide() ? "right" : "down", quick: !opening, theme }));
  return () => setBoard(null);
}
