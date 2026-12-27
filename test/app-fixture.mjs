/** Small stand-in content per contract, so that core tests do not depend on the real tasks. */
import { buildCatalog } from "../src/core/catalog.js";

const item = (id) => ({ id, t: "t", hint: "?", q: `${id} ___`, ans: ["yes"], rule: "r" });
const island = (id, items = 4) => ({
  id,
  ico: "abc",
  name: `Island ${id}`,
  sub: "Sub",
  groups: [{ n: 3, rule: "r", items: Array.from({ length: items }, (_, i) => item(`${id}-${i}`)) }],
});
const level = (name, prefix, from) => ({ name, islands: [0, 1, 2, 3].map((i) => island(`${prefix}${from + i}`)) });

/** A world with the given number of levels. */
export const world = (id, levels = 2) => ({
  id,
  name: `World ${id}`,
  sub: "Sub",
  levels: Array.from({ length: levels }, (_, i) => level(`Level ${i}`, `${id}s`, i * 4)),
  finale: {
    id: `${id}-fin`,
    ico: "crown",
    name: "Finale",
    sub: "",
    minutes: 45,
    grade: () => 2,
    build: () => [{ name: "A", items: [item(`${id}s0-0`), { ...item("x"), id: undefined }] }],
  },
});

export const subjects = [
  { id: "en", name: "Englisch", worlds: [world("e1"), world("e2", 3)] },
  { id: "ma", name: "Mathe", worlds: [world("m1", 1)] },
];
export const extras = {
  e1: { mix: Array.from({ length: 20 }, (_, i) => item(`mix-${i}`)), sections: [{ name: "A", sid: "e1s0" }] },
};
export const catalog = () => buildCatalog(subjects, extras);
export const DAY0 = 20000;
