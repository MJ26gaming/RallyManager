import type { RallyEvent } from '../data/events';

/** Day 0 is Friday, January 1, 2027. All game dates are integer days from there. */
const EPOCH = Date.UTC(2027, 0, 1);
const DAY = 86400000;
export const toDay = (iso: string) => Math.round((Date.parse(iso + 'T00:00:00Z') - EPOCH) / DAY);
export const dateOf = (day: number) => new Date(EPOCH + day * DAY);
export const ymd = (day: number) => {
  const d = dateOf(day);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), w: d.getUTCDay() };
};
export const dayFrom = (y: number, m: number, d: number) => Math.round((Date.UTC(y, m, d) - EPOCH) / DAY);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
export const fmtDay = (day: number) => {
  const x = ymd(day);
  return `${WD[x.w]} ${MON[x.m]} ${x.d}`;
};
export const fmtShort = (day: number) => {
  const x = ymd(day);
  return `${MON[x.m]} ${x.d}`;
};
export const fmtFull = (day: number) => {
  const x = ymd(day);
  return `${WD[x.w]}, ${MON[x.m]} ${x.d}, ${x.y}`;
};
export const fmtSpan = (a: number, b: number) => {
  if (a === b) return fmtShort(a);
  const p = ymd(a),
    q = ymd(b);
  return p.m === q.m ? `${MON[p.m]} ${p.d}–${q.d}` : `${fmtShort(a)} – ${fmtShort(b)}`;
};
export const yearOf = (day: number) => ymd(day).y;
export const isWeekend = (day: number) => {
  const w = ymd(day).w;
  return w === 0 || w === 6;
};

const nth = (y: number, m: number, w: number, n: number) => {
  const first = ymd(dayFrom(y, m, 1)).w;
  return dayFrom(y, m, 1 + ((w - first + 7) % 7) + (n - 1) * 7);
};
const cache = new Map<string, Map<number, string>>();
export function holidays(y: number, country: 'US' | 'CA'): Map<number, string> {
  const key = `${y}${country}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const observe = (d: number) => {
    const w = ymd(d).w;
    return w === 6 ? d - 1 : w === 0 ? d + 1 : d;
  };
  const m = new Map<number, string>();
  m.set(observe(dayFrom(y, 0, 1)), "New Year's Day");
  m.set(observe(dayFrom(y, 11, 25)), 'Christmas');
  if (country === 'US') {
    const memorial = nth(y, 5, 1, 1) - 7;
    m.set(memorial, 'Memorial Day');
    m.set(observe(dayFrom(y, 6, 4)), 'Independence Day');
    m.set(nth(y, 8, 1, 1), 'Labor Day');
    m.set(nth(y, 10, 4, 4), 'Thanksgiving');
    m.set(nth(y, 10, 4, 4) + 1, 'Day after Thanksgiving');
  } else {
    const may25 = dayFrom(y, 4, 24);
    m.set(may25 - ((ymd(may25).w + 6) % 7), 'Victoria Day');
    m.set(observe(dayFrom(y, 6, 1)), 'Canada Day');
    m.set(nth(y, 7, 1, 1), 'Civic Holiday');
    m.set(nth(y, 8, 1, 1), 'Labour Day');
    m.set(nth(y, 9, 1, 2), 'Thanksgiving');
    m.set(observe(dayFrom(y, 11, 26)), 'Boxing Day');
  }
  cache.set(key, m);
  return m;
}
export const holidayOn = (day: number, country: 'US' | 'CA') => holidays(yearOf(day), country).get(day);
export const isWorkday = (day: number, country: 'US' | 'CA') => !isWeekend(day) && !holidayOn(day, country);

/** Published 2027 dates, or the same weekend of the year in later seasons, unless that season's version moved. */
export function eventDates(e: RallyEvent, season: number): { start: number; end: number } {
  if (e.at && yearOf(e.at.start) === season) return e.at;
  const s = toDay(e.start),
    len = toDay(e.end) - s;
  if (season === 2027) return { start: s, end: s + len };
  const b = ymd(s);
  const same = dayFrom(season, b.m, b.d);
  const shift = Math.round((same - s) / 7) * 7;
  return { start: s + shift, end: s + shift + len };
}
