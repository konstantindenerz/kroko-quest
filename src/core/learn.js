/**
 * Words are shown before they are asked. A vocabulary island (learn: true) introduces its words in packs: a card shows
 * the word, a first question follows after another word, a second one at the end of the round. Whether a word is new,
 * learned or sure follows from the record every task has anyway, so nothing else is saved.
 */
import { shuffle } from "./util.js";

/** New words per round. */
export const PACK = 5;
/** Words of earlier days at the start of a round. */
export const WARM = 3;
/** Printed sentences of learned words per round. */
export const SENTENCES = 3;
/** Right at the first try on so many days: the word is sure. */
export const SURE = 3;
/** So many new words on one day, then the island suggests to go on tomorrow. */
export const DAY_NEW = 3 * PACK;
/** Learned words the daily mix brings back at most. */
export const MIX_WORDS = 15;

/** card: shows the word, nothing is judged. first: the first question, with the first letters, not booked. */
export const ROLE = { CARD: "card", FIRST: "first" };
const inRole = (it, role) => ({ ...it, role });

const itemsOf = (st) => st.groups.flatMap((g) => g.items || []);
const count = (r) => r?.c || 0;
const rested = (r, today) => !r || (r.d !== today && r.lw !== today);

/** The words of an island that have a card, in the order of the printed list. */
export const cardWords = (st) => (st.learn ? itemsOf(st).filter((it) => it.card) : []);
/** A group of words and their sentences, as opposed to tiles, dictation and reading. */
export const isWordGroup = (g) => (g.items || []).some((it) => it.card || it.of);
const isListening = (g) => (g.items || []).every((it) => it.scene?.k === "hear");

/** Words without a right answer so far, or wrong since: they get their card (again). */
export const newWords = (p, st) => cardWords(st).filter((it) => !count(p.it[it.id]));

/** How many words of an island are new, learned and sure. */
export function learnState(p, st) {
  const words = cardWords(st);
  const sure = words.filter((it) => count(p.it[it.id]) >= SURE).length;
  const fresh = words.filter((it) => !count(p.it[it.id])).length;
  return { all: words.length, fresh, sure, learned: words.length - fresh - sure };
}

/** Words of a world that were learned today. */
export const learnedToday = (p, world, today) =>
  world.stations.flatMap(cardWords).filter((it) => p.it[it.id]?.c === 1 && p.it[it.id].d === today).length;

/** Learned words that have rested: the least practised first, then the ones not seen for the longest time. */
function warmUp(p, st, today, n) {
  const r = (it) => p.it[it.id];
  return shuffle(cardWords(st).filter((it) => count(r(it)) && rested(r(it), today)))
    .sort((a, b) => r(a).c - r(b).c || r(a).d - r(b).d)
    .slice(0, n);
}

/** Printed sentences whose word has had its card: the ones never right first, older words before today's. */
function gapSentences(p, st, today, fresh) {
  const isFresh = new Set(fresh.map((it) => it.card.en));
  const learned = new Set(
    cardWords(st)
      .filter((it) => count(p.it[it.id]))
      .map((it) => it.card.en),
  );
  const rank = (it) => (p.it[it.id]?.lw === today ? 2 : 0) + (isFresh.has(it.of) ? 1 : 0);
  const open = shuffle(
    itemsOf(st).filter((it) => it.of && !count(p.it[it.id]) && (isFresh.has(it.of) || learned.has(it.of))),
  ).sort((a, b) => rank(a) - rank(b));
  // One sentence per word first, so that a round does not ask twice for the same word.
  const words = new Set();
  const single = open.filter((it) => !words.has(it.of) && words.add(it.of));
  return single.concat(open.filter((it) => !single.includes(it))).slice(0, SENTENCES);
}

/**
 * A round that introduces up to PACK new words. others: the tasks of the island that are no vocabulary, one per group.
 * A question never follows its card directly: another card, a word of an earlier day or another task lies between.
 */
export function learnRound(st, p, today, others = []) {
  const fresh = newWords(p, st).slice(0, PACK);
  // Where fewer words are new, more of the learned ones take their place.
  const warm = warmUp(p, st, today, WARM + PACK - fresh.length);
  const gaps = gapSentences(p, st, today, fresh);
  if (fresh.length === 1) {
    // A single word has no other card to wait behind: the rest of the round lies between its three steps.
    const [word] = fresh;
    const rest = [...warm, ...others, ...gaps];
    const half = Math.ceil(rest.length / 2);
    return [inRole(word, ROLE.CARD), ...rest.slice(0, half), inRole(word, ROLE.FIRST), ...rest.slice(half), word];
  }
  const intro = [];
  fresh.forEach((it, i) => {
    intro.push(inRole(it, ROLE.CARD));
    if (i) intro.push(inRole(fresh[i - 1], ROLE.FIRST));
  });
  intro.push(inRole(fresh[fresh.length - 1], ROLE.FIRST));
  // The words asked last come last again.
  const half = Math.ceil(fresh.length / 2);
  const second = shuffle(fresh.slice(0, half)).concat(shuffle(fresh.slice(half)));
  return [...warm, ...intro, ...second, ...gaps, ...others];
}

/** Does the island still have words to introduce? */
export const hasNewWords = (p, st) => !!st.learn && newWords(p, st).length > 0;

/** The other tasks of a round with new words: one per group, without vocabulary and without dictation. */
export const otherGroups = (groups) => groups.filter((g) => g.items && !isWordGroup(g) && !isListening(g));

/**
 * Vocabulary the daily mix may ask: a word after its card, a sentence after the card of its word, anything else of a
 * vocabulary island once every word has had its card.
 */
export function shownIn(p, st) {
  if (!st.learn || !cardWords(st).length) return () => true;
  const learned = new Set(
    cardWords(st)
      .filter((it) => p.it[it.id])
      .map((it) => it.card.en),
  );
  const complete = !newWords(p, st).length;
  return (it) => (it.card ? !!p.it[it.id] : it.of ? learned.has(it.of) : complete);
}

/** Learned words and sentences that are not sure yet and have rested, the oldest first. */
export function reviewWords(p, world, today) {
  const r = (it) => p.it[it.id];
  return shuffle(
    world.stations
      .filter((st) => st.learn)
      .flatMap(itemsOf)
      .filter((it) => (it.card || it.of) && count(r(it)) && r(it).c < SURE && rested(r(it), today)),
  )
    .sort((a, b) => r(a).d - r(b).d)
    .slice(0, MIX_WORDS);
}
