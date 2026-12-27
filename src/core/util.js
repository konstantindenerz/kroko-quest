/** Small helpers without DOM. */

export function shuffle(list) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Short stable hash. Item ids of the previous app depend on it, so do not change it. */
export function hash(text) {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

export const asList = (x) => [].concat(x == null ? [] : x);

export const DAY = 864e5;

/** Day number in local time. */
export const dayOf = (ms) => Math.floor((ms - new Date(ms).getTimezoneOffset() * 60000) / DAY);

export function isoToDay(iso) {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(iso || "");
  return m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / DAY) : null;
}

/** Days until the entered date; null without a date or when it has passed. */
export function daysUntil(iso, today) {
  const day = isoToDay(iso);
  return day == null || day < today ? null : day - today;
}
