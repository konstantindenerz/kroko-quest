/** First start: the player chooses a name. */
import { h } from "../dom.js";
import { app, go, save, useProfile } from "../app.js";
import { board, button, legal, storageNotice } from "../parts.js";
import { arrive, setBoard, show } from "../world.js";
import { isWide } from "../fit.js";
import { sound } from "../sound.js";
import { wordmark } from "../wordmark.js";
import { addProfile, NAME_MAX } from "../../core/storage.js";
import { importButton, rescueButtons } from "./profiles.js";
import { bayOf } from "./map.js";
import { T } from "../text.de.js";

/** Roughly what the controls of the map leave free, so that the islands do not move when the ride begins. */
const MAP_INSET = { top: 118, bottom: 86 };

export function welcome(root, { opening = false } = {}) {
  const note = h("p", { class: "form-note", role: "alert" });
  const input = h("input", {
    id: "name",
    class: "field",
    maxlength: NAME_MAX,
    autocomplete: "off",
    spellcheck: "false",
    enterkeyhint: "go",
    "aria-describedby": "name-note",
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
    go("map", { voyage: true });
  };
  const figure = h("div", { class: "figure" });
  const sign = board({
    exit: null,
    card: h(
      "article",
      { class: "card" },
      app.blocked === "broken"
        ? h("div", { class: "notice", role: "alert" }, h("p", null, T.storageBroken), rescueButtons())
        : storageNotice(),
      h(
        "form",
        { class: "name-form", onsubmit: start },
        h("label", { for: "name" }, T.askName),
        input,
        h("div", { class: "note-place" }, h("small", { id: "name-note" }, T.nameHint), note), // both share one place
        button("primary big", T.letsGo, null, { type: "submit", id: "begin", "data-start": true }),
      ),
      importButton(() => go("map", { voyage: true })),
      legal(),
    ),
  });
  root.append(
    h("h1", { class: "brand" }, wordmark({ size: "large", flicker: true })),
    figure,
    h("main", { class: "desk" }, sign),
  );
  // The first time the camera takes the long way over the water.
  // The bay in the background is already the one he rides to
  const world = app.cat.subjects[0].worlds[0],
    place = bayOf(world, 0, world.levels[0].islands[0].id);
  arrive(
    sign,
    show("title", {
      figure,
      face: () => (isWide() ? "right" : "down"),
      quick: !opening,
      theme: place.theme,
      subject: place.subject,
      map: { ...place, inset: MAP_INSET },
    }),
  );
  return () => setBoard(null);
}
