/* Checks a free text for length, punctuation, capital letters, common misspellings and content. No DOM.
   caps: words in lower case that need a capital. fix: { misspelling: right spelling }. wanted: [[pattern, German label]], what the text should contain.
   The result is a function (text, min) that returns a list of { k: topic, msg: hint } in German; empty means nothing was found. Grammar is not checked. */
export function textCheck({ caps = [], fix = {}, wanted = [] }) {
  return (text, min) => {
    min = min || 5;
    const out = [],
      add = (k, msg) => out.push({ k, msg }),
      known = (w) => Object.hasOwn(fix, w.toLowerCase());
    const txt = String(text)
        .replace(/[‘’´`]/g, "'")
        .trim(),
      words = txt.match(/[A-Za-zÀ-ÿ']+/g) || [];
    const sentences = (txt.match(/[^.!?]+[.!?]*/g) || []).map((x) => x.trim()).filter((x) => /[A-Za-z]/.test(x));
    if (sentences.length < min)
      add(
        "Länge",
        "Du hast " +
          sentences.length +
          (sentences.length === 1 ? " Satz" : " Sätze") +
          ". Schreibe mindestens " +
          min +
          " und setze nach jedem Satz einen Punkt.",
      );
    if (txt && !/[.!?]$/.test(txt)) add("Satzzeichen", "Am Ende fehlt ein Punkt.");
    const low = sentences.filter((x) => /^[a-zäöü]/.test(x)).map((x) => x.split(/\s+/)[0]);
    if (low.length) add("Satzanfang", "Satzanfang groß: " + [...new Set(low)].join(", "));
    if (/(^|[^A-Za-z'])i('m|'ve|'ll|'d)?(?=[^A-Za-z']|$)/.test(txt))
      add("Das Wort I", "I schreibt man immer groß: I, I'm");
    const small = [...new Set(words.filter((w) => caps.includes(w.toLowerCase()) && /^[a-z]/.test(w)))];
    if (small.length)
      add(
        "Großschreibung",
        "Groß schreiben: " + small.map((w) => w + " → " + w[0].toUpperCase() + w.slice(1)).join(", "),
      );
    const slips = [...new Set(words.filter((w) => known(w)).map((w) => w + " → " + fix[w.toLowerCase()]))];
    if (slips.length) add("Schreibweise", "Schreibweise: " + slips.join(", "));
    const missing = wanted.filter((n) => !n[0].test(txt)).map((n) => n[1]);
    if (missing.length > 1) add("Inhalt", "Es fehlt noch: " + missing.join(" · "));
    return out;
  };
}
