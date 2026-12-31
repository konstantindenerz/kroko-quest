// Checks structure, ids, solvability and wording of the content. The maths generators are recalculated in content-
// math.test.mjs.
//   node --test test/content.test.mjs
//   node test/content.test.mjs --list s9      all tasks of an island (or mix, language, reading) as text for
// proofreading
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { subjects, extras } from "../src/content/index.js";
import { NAMES, saved } from "../src/content/en-w1.js";
import { NAMES as NAMES2 } from "../src/content/en-w2.js";
import { englishTexts, wordsIn } from "./known-words.mjs";
import { check, itemProblems } from "../src/content/check.js";
import * as template from "../src/content/_template.js";
import * as kit from "../src/content/kit.js";
import { buildCatalog } from "../src/core/catalog.js";
import { asTyped, checkTyped, phrase, rightOf, tilesOf } from "../src/core/english.js";
import { checkWord } from "../src/core/vocab.js";

const en = subjects.find((s) => s.id === "en").worlds[0],
  en2 = subjects.find((s) => s.id === "en").worlds[1],
  ma = subjects.find((s) => s.id === "ma").worlds[0],
  ex = extras["en-w1"];
const islands = (w) => w.levels.flatMap((l) => l.islands);
const itemsOf = (st) => st.groups.flatMap((g) => g.items || []);
const pools = [
  ...islands(en).map((st) => [st.id, itemsOf(st)]),
  ["mix", ex.mix],
  ["language", ex.language],
  ...ex.reading.map((r, i) => ["reading" + i, r.items]),
];
const pools2 = [
  ...islands(en2).map((st) => [st.id, itemsOf(st)]),
  ["mix2", extras["en-w2"].mix],
  ["language2", extras["en-w2"].language],
];
pools.push(...pools2);
const all = pools.flatMap(([pool, items]) => items.map((it) => ({ pool, it })));
const show = ({ pool, it }) => pool + " [" + it.t + "] " + it.hint + " | " + it.q;
const each = (list, fn) => {
  const bad = list.map((x) => [x, fn(x)]).filter((x) => x[1]);
  assert.equal(bad.length, 0, "\n" + bad.map(([x, m]) => show(x) + ": " + m).join("\n"));
};

if (process.argv.includes("--list")) {
  const want = process.argv[process.argv.indexOf("--list") + 1] || "";
  for (const x of all.filter((y) => y.pool.startsWith(want)))
    console.log(
      show(x) +
        "\n    = " +
        (x.it.t === "b" || x.it.t === "c" ? rightOf(x.it) : [].concat(x.it.ans || rightOf(x.it)).join(" | ")) +
        (x.it.opts ? "   options: " + x.it.opts.join(" | ") : "") +
        (x.it.x ? "   wrong: " + x.it.x : "") +
        (x.it.scene && x.it.scene.say ? "   say: " + x.it.scene.say : "") +
        "\n    " +
        (x.it.tip || x.it.rule || ""),
    );
  process.exit(0);
}

/* ================= Structure ================= */
test("check() accepts the content and the template", () => {
  assert.equal(check(subjects, { extras, samples: 5 }), true);
  assert.equal(
    check([{ id: "en", name: "Englisch", worlds: [template.world] }], {
      extras: { [template.world.id]: template.extras },
    }),
    true,
  );
});
test("island ids of world 2 stay en2s1 to en2s12", () => {
  assert.deepEqual(
    islands(en2).map((s) => s.id),
    Array.from({ length: 12 }, (_, i) => "en2s" + (i + 1)),
  );
  assert.equal(en2.finale.id, "en2fin");
});
test("island ids stay s1 to s12 and m1 to m12", () => {
  assert.deepEqual(
    islands(en).map((s) => s.id),
    Array.from({ length: 12 }, (_, i) => "s" + (i + 1)),
  );
  assert.deepEqual(
    islands(ma).map((s) => s.id),
    Array.from({ length: 12 }, (_, i) => "m" + (i + 1)),
  );
  assert.deepEqual([en.finale.id, ma.finale.id], ["fin", "mfin"]);
});
test("maths skill keys start with their island", () => {
  for (const st of islands(ma))
    for (const sk of st.groups.flatMap((g) => g.skills).concat(st.boss))
      assert.ok(sk.key.startsWith(st.id + "."), sk.key);
});
test("check() reports broken content in readable words", () => {
  const broken = (change) => {
    const w = structuredCloneWorld(template.world);
    change(w);
    return () => check([{ id: "en", name: "Englisch", worlds: [w] }]);
  };
  const first = (w) => w.levels[0].islands[0];
  assert.throws(
    broken((w) => {
      w.levels.pop();
    }),
    /exactly 3 levels/,
  );
  assert.throws(
    broken((w) => {
      w.levels[1].islands.pop();
    }),
    /exactly 4 islands/,
  );
  assert.throws(
    broken((w) => {
      w.levels[1].islands[0].id = "w2s1";
    }),
    /duplicate island id/,
  );
  assert.throws(
    broken((w) => {
      first(w).groups[0].items[0].ans = [""];
    }),
    /w2s1 › group 1 › task 1 .*empty answer/,
  );
  assert.throws(
    broken((w) => {
      first(w).groups[0].items[0].ans = [];
    }),
    /no answer/,
  );
  assert.throws(
    broken((w) => {
      first(w).groups[0].items[1].id = first(w).groups[0].items[0].id;
    }),
    /duplicate task id/,
  );
  assert.throws(
    broken((w) => {
      first(w).groups[0].n = 9;
    }),
    /only 3 tasks/,
  );
  assert.throws(
    broken((w) => {
      first(w).groups[1].items[0].x = "can";
    }),
    /both right and wrong/,
  );
  assert.throws(
    broken((w) => {
      first(w).groups[0].items[0].t = "z";
    }),
    /unknown task type/,
  );
  assert.throws(
    broken((w) => {
      delete w.finale;
    }),
    /finale is missing/,
  );
  const typed = (w) =>
    first(w)
      .groups.flatMap((g) => g.items || [])
      .find((it) => it.t === "v");
  assert.throws(
    broken((w) => {
      typed(w).card = { en: "something else", ex: ["No word is marked here."] };
    }),
    /cards need learn: true[^]*is not one of the answers[^]*marks the word once/,
  );
  assert.throws(
    broken((w) => {
      first(w).learn = true;
      typed(w).of = "a word without a card";
    }),
    /names no card of this island/,
  );
  assert.throws(() => check([]), /at least one subject/);
});
function structuredCloneWorld(w) {
  const copy = (x) =>
    Array.isArray(x)
      ? x.map(copy)
      : x && typeof x === "object"
        ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, copy(v)]))
        : x;
  return copy(w);
}

/* ================= Every English task is solvable ================= */
test("every solution is accepted by the checks of the app, wrong options are not", () =>
  each(all, ({ it }) => {
    const problems = itemProblems(it);
    if (problems.length) return problems.join(", ");
    if (it.t === "v") {
      const bad = it.ans.find((a) => !checkWord(it, a).ok);
      return bad && "not accepted: " + bad;
    }
    if (it.t === "t") {
      const bad = it.ans.find((a) => !checkTyped(it, a).ok);
      return bad && "not accepted: " + bad;
    }
    if (it.t === "k") return rightOf(it) === it.q ? "" : "clock and sentence differ";
    if (it.t === "b") {
      const tiles = tilesOf(it);
      for (const a of it.ans) {
        const rest = tiles.slice();
        for (const t of a.split("|")) {
          const i = rest.indexOf(t);
          if (i < 0) return "tile missing: " + t;
          rest.splice(i, 1);
        }
      }
      return tiles.length > it.ans[0].split("|").length ? "" : "no wrong tile";
    }
    const typed = asTyped({ ...it, sid: all.find((x) => x.it === it).pool });
    if (typed.t === "t") {
      if (!checkTyped(typed, rightOf(it)).ok) return "right option is not accepted when typed";
      const bad = it.opts.filter((o) => o !== rightOf(it)).find((o) => checkTyped(typed, o).ok);
      if (bad) return "wrong option is accepted when typed: " + bad;
    }
    return "";
  }));
/* Only the islands whose gaps come back as typed tasks: a choice shows the short form anyway. */
test("gaps that ask for a short form say so", () =>
  each(
    all.filter(
      (x) =>
        /^s[1678]$/.test(x.pool) &&
        x.it.t === "c" &&
        /^('|isn't$|aren't$)/.test(rightOf(x.it)) &&
        x.it.q.includes("___"),
    ),
    ({ it }) => (/Kurzform/.test(it.hint) ? "" : "hint does not mention the short form"),
  ));
test("the same task never appears twice within an island or list", () => {
  for (const [pool, items] of pools) {
    const seen = new Set();
    for (const it of items) {
      const k = [it.t, it.hint, it.q, rightOf(it), it.scene && it.scene.say].join("|");
      assert.ok(!seen.has(k), pool + ": " + k);
      seen.add(k);
    }
  }
});
test("every task has an explanation: rule, tip or rule of the group", () => {
  for (const st of islands(en).concat(islands(en2)))
    for (const g of st.groups)
      for (const it of g.items)
        assert.ok(
          it.tip || it.rule || g.rule || (it.scene && ["clock", "echo"].includes(it.scene.k)),
          show({ pool: st.id, it }),
        );
  each(
    all.filter((x) => /^(mix|language|reading)/.test(x.pool)),
    ({ it }) => (it.rule || it.tip ? "" : "no explanation"),
  );
});
test("a or an matches the first sound", () => {
  const soundsLikeVowel = (w) => /^(hour|MP3|IT)/.test(w) || (/^[aeiou]/i.test(w) && !/^uni/.test(w));
  const words = itemsOf(islands(en)[6]).map((it) => [it.scene.w, rightOf(it)]);
  const inText = all.flatMap(({ it }) =>
    [
      ...(
        it.q +
        " " +
        (it.t === "c" ? "" : rightOf(it)) +
        " " +
        ((it.scene && (it.scene.text || it.scene.say)) || "")
      ).matchAll(/\b([Aa]n?) ([A-Za-z0-9]+)/g),
    ]
      .filter((m) => !/[äöüß]/.test(it.q) && it.q[0] !== "“")
      .map((m) => [m[2], m[1].toLowerCase()]),
  );
  for (const [w, a] of words.concat(inText))
    if (w !== "and" && w !== "or") assert.equal(a, soundsLikeVowel(w) ? "an" : "a", a + " " + w);
});
test("clock helpers agree with the app and offer three different answers", () => {
  for (let h = 1; h <= 12; h++)
    for (let m = 0; m < 60; m += 5) {
      assert.equal(kit.phrase(h, m), phrase(h, m));
      assert.equal(new Set(kit.clockOpts(h, m)).size, 3, h + ":" + m);
      assert.equal(kit.clockOpts(h, m)[0], phrase(h, m));
      assert.equal(new Set(kit.clockHear(h, m).opts).size, m ? 3 : new Set(kit.clockHear(h, m).opts).size);
      assert.ok(kit.clockSteps(h, m).includes("→"));
    }
  assert.equal(kit.phrase(12, 55), "five to one");
});
test("listening tasks: what is read aloud matches the solution", () => {
  const num = {
    thirteen: 13,
    thirty: 30,
    fourteen: 14,
    forty: 40,
    fifteen: 15,
    fifty: 50,
    sixteen: 16,
    seventy: 70,
    eighteen: 18,
    ninety: 90,
  };
  each(
    all.filter((x) => x.it.scene && x.it.scene.k === "hear"),
    ({ it }) => {
      const say = it.scene.say,
        right = rightOf(it);
      if (num[say]) return String(num[say]) === right ? "" : "number";
      if (/^The letter/.test(say)) return say === "The letter " + right + "." ? "" : "letter";
      if (/Namen/.test(it.q)) return say.replace(/[, .]/g, "") === right.toUpperCase() ? "" : "spelling";
      if (/Wort/.test(it.q)) return say === right + "." ? "" : "word";
      if (/Nummer/.test(it.q)) return say.replace(/ /g, "") === right ? "" : "phone number";
      return "";
    },
  );
});

/* ================= Vocabulary ================= */
/* Whole sentences to say or to understand stay a choice. Single words are typed. */
const UNDERSTAND = new Set([
  "Was ist das auf Deutsch?",
  "Was sagst du?",
  "Was heißt das?",
  "Was sollst du tun?",
  "Was sollst du NICHT tun?",
]);
test("vocabulary is always typed on the keyboard", () => {
  each(
    itemsOf(islands(en)[8]).map((it) => ({ pool: "s9", it })),
    ({ it }) => (it.t === "v" || UNDERSTAND.has(it.hint) ? "" : "words in s9 have to be type v"),
  );
  each(all, ({ it }) =>
    it.letters
      ? "letter tiles"
      : /Schreibe es auf Englisch|Welches Wort fehlt|Schreibe das Fach|Schreibe den Namen|Ordnungszahl|Gegenteil\.|Schreibe es\./.test(
            it.hint + " " + it.q,
          ) && it.t !== "v"
        ? "has to be type v"
        : "",
  );
  each(
    all.filter((x) => x.it.t === "v"),
    ({ it }) => (!it.tip ? "no tip" : it.ans.some((a) => /[äöüß]/.test(a)) ? "German answer" : ""),
  );
});
/* docs/adr/0020: nobody is asked for a word the class has not met. Only invented names are free. */
const known = new Set(JSON.parse(readFileSync(new URL("./fixtures/en-w1-words.json", import.meta.url), "utf8")));
const names = Object.values(NAMES).sort((a, b) => b.length - a.length);
const unknownWords = (texts) => [...new Set(texts.flatMap((t) => wordsIn(t, names)))].filter((w) => !known.has(w));
/* World 2: the words of world 1 and those of its own material. */
const known2 = new Set([
  ...known,
  ...JSON.parse(readFileSync(new URL("./fixtures/en-w2-words.json", import.meta.url), "utf8")),
]);
const names2 = NAMES2.slice().sort((a, b) => b.length - a.length);
const inWorld2 = ({ pool }) => pools2.some(([p]) => p === pool);
const unknownWords2 = (texts) => [...new Set(texts.flatMap((t) => wordsIn(t, names2)))].filter((w) => !known2.has(w));
test("every English word of world 2 is known to the class", () =>
  each(all.filter(inWorld2), ({ it }) => unknownWords2(englishTexts(it)).join(", ")));
/* The printed vocabulary: every word is typed, every example sentence appears word for word. */
test("world 1 asks for the last words of its unit and their printed sentences", () => {
  const list = JSON.parse(readFileSync(new URL("./fixtures/en-w1-vocabulary.json", import.meta.url), "utf8"));
  const typed = itemsOf(islands(en)[8]).filter((it) => it.t === "v");
  const bare = (w) => w.replace(/^\(to\) | \(pl\)$/g, "").replace("happy/angry/…", "happy");
  const answers = new Set(typed.flatMap((it) => it.ans));
  assert.deepEqual(
    list.map((e) => bare(e.word)).filter((w) => !answers.has(w)),
    [],
  );
  const sentences = new Set(typed.flatMap((it) => it.ans.map((a) => it.q.replace("___", a))));
  assert.deepEqual(
    list.flatMap((e) => e.sentences).filter((s) => !sentences.has(s)),
    [],
  );
});
test("world 2 asks for every word and every printed sentence of the word list", () => {
  const list = JSON.parse(readFileSync(new URL("./fixtures/en-w2-vocabulary.json", import.meta.url), "utf8"));
  const typed = pools2.flatMap(([, items]) => items).filter((it) => it.t === "v" && !it.scene);
  const bare = (w) =>
    w
      .toLowerCase()
      .replace(/^\(to\) /, "")
      .replace(/ \((or: .*|about.*|no pl.*|£)\)/g, "")
      .replace(/ \(no pl\)/, "");
  const answers = new Set(typed.flatMap((it) => it.ans.map((a) => a.toLowerCase())));
  /* Words printed as a pattern are asked for with one example. */
  const pattern = {
    "from … to …": "from 3 to 4 pm",
    "get angry/cold/…": "get angry",
    "very funny/wet/…": "very funny",
    "have to go/work/…": "have to go",
    "which clubs/jokes/…?": "which clubs?",
    "want to do": "want to dance",
    "find someone who …": "find someone who",
    "what programmes …?": "what programmes?",
    "too late/cold/big/…": "too late",
    "out of …": "out of the house",
    "along the street/the river/…": "along the street",
  };
  assert.deepEqual(
    list.map((e) => bare(e.word)).filter((w) => !answers.has(pattern[w] || w)),
    [],
  );
  const sentences = new Set(typed.flatMap((it) => it.ans.map((a) => it.q.replace("___", a))));
  assert.deepEqual(
    list.flatMap((e) => e.sentences).filter((s) => !sentences.has(s.replace("someone/somebody", "someone"))),
    [],
  );
});
test("world 2 shows every word of the list on a card, with its printed sentences, before it is asked", () => {
  const list = JSON.parse(readFileSync(new URL("./fixtures/en-w2-vocabulary.json", import.meta.url), "utf8"));
  const cards = islands(en2)
    .flatMap(itemsOf)
    .filter((it) => it.card);
  assert.equal(cards.length, list.length, "one card per word of the printed list");
  /* The card shows the word as the list prints it: a verb with to, a noun without its article. */
  each(
    cards.map((it) => ({ pool: "card", it })),
    ({ it }) =>
      /^an? /.test(it.card.en)
        ? "the list prints the noun without an article"
        : checkWord(it, it.card.en).ok
          ? ""
          : "the word on the card is not accepted",
  );
  const shown = new Set(cards.flatMap((it) => it.card.ex.map((s) => s.replace(/[[\]]/g, ""))));
  assert.deepEqual(
    list.flatMap((e) => e.sentences).filter((s) => !shown.has(s.replace("someone/somebody", "someone"))),
    [],
  );
  /* A sentence is asked as a gap only on the island whose card shows it. */
  for (const st of islands(en2)) {
    const own = new Set(
      itemsOf(st)
        .filter((it) => it.card)
        .flatMap((it) => it.card.ex.map((s) => s.replace(/[[\]]/g, ""))),
    );
    for (const it of itemsOf(st).filter((x) => x.printed)) assert.ok(own.has(it.q.replace("___", it.ans[0])), it.q);
  }
});
test("every English word is known to the class", () => {
  each(
    all.filter((x) => !inWorld2(x)),
    ({ it }) => unknownWords(englishTexts(it)).join(", "),
  );
  assert.deepEqual(
    unknownWords([ex.writing, en.finale.write].flatMap((w) => [w.template, w.placeholder]).filter(Boolean)),
    [],
  );
});
test("the word check finds unknown words", () => {
  assert.deepEqual(
    unknownWords(englishTexts(kit.V("Schreibe es auf Englisch.", "Leuchtturm", "lighthouse", "light + house"))),
    ["lighthouse"],
  );
  assert.deepEqual(
    unknownWords(englishTexts(kit.C("Was fehlt?", NAMES.girl + "'s headphones ___ new.", ["are", "is"]))),
    ["headphones"],
  );
});
test("Who is who: the answer is always written in the task", () =>
  each(
    itemsOf(islands(en)[9])
      .filter((it) => it.hint === "Quiz")
      .map((it) => ({ pool: "s10", it })),
    ({ it }) => {
      const text = it.scene && it.scene.k === "read" ? it.scene.text : "",
        asked = names
          .filter((n) => (it.q + " " + it.opts.join(" ")).includes(n))
          .find((n) => !text.includes(n) && rightOf(it).includes(n));
      if (asked) return "not introduced: " + asked;
      return text.includes(it.rule) || text.includes(it.rule.replace(/[.”]+$/, ""))
        ? ""
        : "explanation is not a sentence of the text: " + it.rule;
    },
  ));
test("words split into syllables in a tip are spelled like the solution", () =>
  each(
    all.filter((x) => x.it.t === "v"),
    ({ it }) => {
      const spelled = (it.tip.match(/[A-Za-z]+(?:-[A-Za-z]+)+/g) || []).map((x) => x.replace(/-/g, "").toLowerCase());
      const ok = it.ans.map((a) => a.replace(/[^A-Za-z]/g, "").toLowerCase());
      const bad = spelled.find((x) => !ok.some((a) => a.includes(x) || x.includes(a)) && x !== "doubleu");
      return bad && "tip spells „" + bad + "“";
    },
  ));

/* ================= Finale and extras ================= */
test("English finale: sections, sizes and no repeated task", () => {
  for (let i = 0; i < 200; i++) {
    const parts = en.finale.build();
    assert.deepEqual(
      parts.map((p) => [p.name, p.items.length]),
      [
        ["A Reading", 6],
        ["A Listening", 4],
        ["B Words", 8],
        ["C Language", 16],
      ],
    );
    const ids = parts.flatMap((p) => p.items.map((it) => it.id));
    assert.equal(new Set(ids).size, ids.length);
    assert.ok(parts[2].items.every((it) => it.t === "v" || UNDERSTAND.has(it.hint)));
  }
  assert.ok(!en.finale.build({ listening: false }).some((p) => p.name === "A Listening"));
});
test("finale of world 2: sections, sizes and no repeated task", () => {
  for (let i = 0; i < 200; i++) {
    const parts = en2.finale.build();
    assert.deepEqual(
      parts.map((p) => [p.name, p.items.length]),
      [
        ["A Reading", 5],
        ["A Listening", 6],
        ["B Words", 8],
        ["B Sentences", 10],
        ["C Language", 14],
      ],
    );
    const ids = parts.flatMap((p) => p.items.map((it) => it.id));
    assert.equal(new Set(ids).size, ids.length);
    assert.ok(ids.every(Boolean));
  }
  assert.ok(!en2.finale.build({ listening: false }).some((p) => p.name === "A Listening"));
});
test("sections of the finale lead to existing islands", () => {
  for (const w of [en, en2, ma]) {
    const names = w.finale.build().map((p) => p.name),
      more = extras[w.id];
    for (const n of names)
      assert.ok(
        more.sections.some((s) => s.name === n),
        w.id + ": " + n,
      );
  }
});
test("grade scale", () =>
  assert.deepEqual([1, 0.87, 0.86, 0.74, 0.62, 0.5, 0.3, 0.29, 0].map(en.finale.grade), [1, 1, 2, 2, 3, 4, 5, 6, 6]));
test("every mix, language and reading task has a topic, all ids survive the catalogue", () => {
  each(
    all.filter((x) => /^(mix|language|reading)/.test(x.pool)),
    ({ it }) => (it.topic ? "" : "no topic"),
  );
  const cat = buildCatalog(subjects, extras);
  for (const { pool, it } of all) if (!/^(language|reading)/.test(pool)) assert.ok(cat.items[it.id], it.id);
  assert.equal(new Set(all.map((x) => x.it.id)).size, all.length);
});
test("every id of saved progress belongs to exactly one task", () => {
  const ids = new Set(all.map((x) => x.it.id)),
    wanted = Object.values(saved);
  assert.deepEqual(
    wanted.filter((id) => !ids.has(id)),
    [],
  );
  assert.equal(new Set(wanted).size, wanted.length);
});
test("writing: s12 and the finale have a hint and a check", () => {
  for (const w of [islands(en)[11].write, en.finale.write]) {
    assert.ok(w.hint);
    assert.equal(typeof w.check, "function");
  }
  const ok =
    "My name is Alex. I'm eleven years old. I'm from Germany. I like music. My favourite day is Friday. I have a cat.";
  assert.deepEqual(ex.checkText(ok, 6), []);
  const topics = (t) => ex.checkText(t, 5).map((x) => x.k);
  assert.deepEqual(topics(ok.replace("I like", "i like")).includes("Das Wort I"), true);
  assert.ok(topics(ok.replace("Friday", "friday")).includes("Großschreibung"));
  assert.ok(topics(ok.replace("favourite", "favorit")).includes("Schreibweise"));
  assert.ok(topics("my name is Alex").includes("Satzanfang"));
  assert.ok(topics("my name is Alex").includes("Länge"));
  assert.ok(topics("").includes("Länge"));
  assert.deepEqual(
    ex.checkText("I’m Alex. I’m ten years old. I’m from Leeds. I love art. My favourite month is May.", 5),
    [],
  );
});

test("writing in world 2: a good text passes, slips are named", () => {
  const check = islands(en2)[11].write.check;
  const good =
    "Amira is eleven years old. She's a student at Coombe Dean. She likes maths. She plays tennis. Her hobbies are reading and music. She has a rabbit.";
  assert.deepEqual(check(good, 6), []);
  const topics = (t, min = 6) => check(t, min).map((x) => x.k);
  assert.ok(topics(good.replace("Coombe", "coombe")).includes("Großschreibung"));
  assert.ok(topics("She likes maths.").includes("Inhalt"));
  const poster =
    "Is lunchtime sometimes boring? Do you like music? Can you sing? Come and join our Samba Club! You can learn a cool dance. We meet in the Music area. When? Monday lunchtime.";
  assert.deepEqual(en2.finale.write.check(poster, 6), []);
});

/* ================= Wording ================= */
/* The list stays on the machine of the maintainer: naming the words here would publish them. */
const wordFile = new URL("../forbidden-words.local.json", import.meta.url);
/* Ordinary words of the class material that the tasks need */
const ALLOWED = new Set(["navy", "Skype", "first day at school"]);
test("no forbidden words", { skip: !existsSync(wordFile) && "no local word list" }, () => {
  const forbidden = JSON.parse(readFileSync(wordFile, "utf8")).filter((w) => !ALLOWED.has(w));
  const re = new RegExp("(?<![A-Za-zÄÖÜäöüß])(" + forbidden.join("|") + ")(?![A-Za-zÄÖÜäöüß0-9])", "g");
  const dir = new URL("../src/content/", import.meta.url),
    files = readdirSync(dir).filter((f) => f.endsWith(".js"));
  const texts = files.map((f) => [f, readFileSync(new URL(f, dir), "utf8")]);
  for (const [f, s] of texts)
    assert.deepEqual(
      [...s.matchAll(re)].map((m) => m[0] + ": " + s.slice(Math.max(0, m.index - 30), m.index + 30)),
      [],
      f,
    );
  // Generated texts as well: names may be put together at run time
  const made =
    JSON.stringify(
      Array.from({ length: 60 }, () =>
        islands(ma).map((st) =>
          st.groups
            .flatMap((g) => g.skills)
            .concat(st.boss)
            .map((sk) => sk.gen()),
        ),
      ),
    ) + JSON.stringify(Array.from({ length: 60 }, () => ma.finale.build()));
  assert.deepEqual(
    [...new Set([...made.matchAll(re)].map((m) => m[0]))].filter((x) => !/^\d+$/.test(x)),
    [] /* plain numbers are results of calculations */,
  );
});
test("names are set in one place only", () => {
  const source = readFileSync(new URL("../src/content/en-w1.js", import.meta.url), "utf8"),
    rest = source
      .replace(/export const NAMES = \{[\s\S]*?\n\};/, "")
      .replace(/const SAVED = \{[\s\S]*?\n\};/, "")
      .replace(/\/\*[\s\S]*?\*\//g, "");
  assert.deepEqual(
    names.filter((n) => new RegExp("(?<![A-Za-z{.])" + n + "(?![A-Za-z:])").test(rest)),
    [],
  );
});
test("typography: no double spaces, no placeholder left, German quotation marks closed", () =>
  each(all, ({ it }) => {
    for (const s of [it.hint, it.q, it.rule, it.tip].filter(Boolean)) {
      if (/ {2}|undefined|TODO|\bNaN\b/.test(s)) return "text: " + s;
      if ((s.match(/„/g) || []).length > (s.match(/“/g) || []).length) return "quotation marks: " + s;
    }
    return "";
  }));
