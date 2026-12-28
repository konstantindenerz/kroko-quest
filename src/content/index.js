/* All learning content. New world: create a file (template: _template.js), import it here and add it to both lists. Guide: docs/adding-content.md */
import * as enW1 from "./en-w1.js";
import * as enW2 from "./en-w2.js";
import * as maW1 from "./ma-w1.js";

export const subjects = [
  { id: "en", name: "Englisch", worlds: [enW1.world, enW2.world] },
  { id: "ma", name: "Mathe", worlds: [maW1.world] },
];
/* Additional building blocks per world: reading texts, daily mix, writing task, clock helpers, exam sections */
export const extras = Object.fromEntries([enW1, enW2, maW1].map((m) => [m.world.id, m.extras]));
