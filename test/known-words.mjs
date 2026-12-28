// Collects the English words a player of an English world meets. Used by content.test.mjs, see docs/adr/0020.
/* Hints whose question is German, and hints whose options are German. Everything else is English. */
const GERMAN_QUESTION = new Set([
  "Stelle die Frage auf Englisch:",
  "Was sagt das Schild?",
  "Sag es auf Englisch:",
  "Bringe die Wörter in die richtige Reihenfolge.",
  "Schreibe es auf Englisch.",
  "Schreibe das Fach auf Englisch.",
  "Was sagst du?",
  "Groß oder klein?",
  "Beantworte die Frage auf Deutsch.",
]);
const GERMAN_OPTIONS = new Set([
  "Beantworte die Frage auf Deutsch.",
  "Was ist das auf Deutsch?",
  "Was heißt das?",
  "Was sollst du tun?",
  "Was sollst du NICHT tun?",
]);
const GERMAN_LISTENING = new Set([
  "Was hörst du?",
  "Schreibe den Namen.",
  "Welche Nummer ist es?",
  "Wo sind sie?",
  "Wie spät ist es?",
  "Schreibe das Wort, das du hörst.",
  "Schreibe den Satz, den du hörst.",
  "Welcher Satz ist richtig?",
]);

/* English texts of a task. Of the typed answers only the first counts: the others are tolerated, never shown or asked for. */
export function englishTexts(it) {
  const scene = it.scene || {},
    texts = [it.x, scene.say, scene.text, scene.w];
  if (!GERMAN_QUESTION.has(it.hint) && !GERMAN_LISTENING.has(it.q))
    texts.push(it.q.replace(/\(wie auf dem Handy:/g, "("));
  if (it.opts && !GERMAN_OPTIONS.has(it.hint)) texts.push(...it.opts);
  if (it.ans) texts.push([].concat(it.ans)[0]);
  // a German word somebody asks about in English
  const quoted = GERMAN_QUESTION.has(it.hint) ? [...it.q.matchAll(/„([^“]+)“/g)].map((m) => m[1]) : [];
  return texts.filter(Boolean).map((t) => quoted.reduce((s, w) => s.split("“" + w + "”").join(" "), t));
}

/* Words in lower case. Names are taken out first, single letters and word parts such as 's or n't are no vocabulary. */
export function wordsIn(text, names) {
  let t = text.replace(/[’‘]/g, "'");
  for (const name of names) t = t.replace(new RegExp("(?<![A-Za-z])" + name + "(?:'s)?(?![A-Za-z])", "g"), " ");
  t = t.replace(/\b(?:[A-Z][-, ]+)+[A-Z]\b/g, " "); // spelled aloud: "R, E, E, D"
  return (t.match(/(?<![A-Za-z'0-9])[A-Za-z]+(?:'[a-z]+)?(?!['0-9])/g) || [])
    .map((w) => w.toLowerCase())
    .filter((w) => (w.length > 1 && w !== "n't") || w === "a" || w === "i");
}
