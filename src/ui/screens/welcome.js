/** First start: the player chooses a name. */
import { h } from "../dom.js";
import { app, go, save, useProfile } from "../app.js";
import { button, footer, storageNotice } from "../parts.js";
import { sound } from "../sound.js";
import { wordmark } from "../wordmark.js";
import { addProfile, NAME_MAX } from "../../core/storage.js";
import { importButton, rescueButtons } from "./profiles.js";
import { T } from "../text.de.js";

export function welcome(root) {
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
  root.append(
    h("div", { class: "horizon", "aria-hidden": "true" }),
    h("main", { class: "welcome" },
      h("h1", { class: "brand" }, wordmark({ size: "large", flicker: true })),
      h("p", { class: "lead" }, T.welcomeLead),
      app.blocked === "broken" ? h("div", { class: "notice", role: "alert" }, h("p", null, T.storageBroken), rescueButtons()) : storageNotice(),
      h("form", { class: "name-form", onsubmit: start },
        h("label", { for: "name" }, T.askName),
        input,
        h("small", { id: "name-note" }, T.nameHint),
        note,
        button("primary big", T.letsGo, null, { type: "submit", id: "begin" })),
      h("div", { class: "row centre" }, importButton(() => go("map")))),
    footer());
}
