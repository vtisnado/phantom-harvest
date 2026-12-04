// Small date helpers on ISO strings ("2026-07-15"). Everything is calendar math in UTC,
// so the machine's time zone never changes a result.

export type Iso = string;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
const MONTHS_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] as const;

const pad = (n: number): string => String(n).padStart(2, '0');

export function iso(year: number, month: number, day: number): Iso {
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** Splits "2026-07-15" into numbers. Throws on a bad string. */
export function parts(d: Iso): { y: number; m: number; d: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
  if (!match) throw new Error(`Bad ISO date: ${d}`);
  return { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) };
}

export function addDays(d: Iso, n: number): Iso {
  const { y, m, d: day } = parts(d);
  const t = new Date(Date.UTC(y, m - 1, day + n));
  return iso(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

/** Whole days from a to b (b minus a). */
export function daysBetween(a: Iso, b: Iso): number {
  const pa = parts(a);
  const pb = parts(b);
  return Math.round((Date.UTC(pb.y, pb.m - 1, pb.d) - Date.UTC(pa.y, pa.m - 1, pa.d)) / 86_400_000);
}

/** Every day from `from` to `to`, both included. */
export function eachDay(from: Iso, to: Iso): Iso[] {
  const out: Iso[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

/** The same month and day in another year. */
export function withYear(d: Iso, year: number): Iso {
  const p = parts(d);
  return iso(year, p.m, p.d);
}

/** "Jul 15" */
export function shortDate(d: Iso): string {
  const p = parts(d);
  return `${MONTHS[p.m - 1]} ${p.d}`;
}

export function monthName(m: number): string {
  return MONTHS_LONG[m - 1];
}

export function monthShort(m: number): string {
  return MONTHS[m - 1];
}

/** Calendar date and clock time in America/Chicago, from a real instant. */
export function chicagoParts(at: Date): { date: Iso; label: string } {
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Chicago',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
  const p = Object.fromEntries(f.formatToParts(at).map((x) => [x.type, x.value]));
  const date = iso(Number(p.year), Number(p.month), Number(p.day));
  const label = `${MONTHS[Number(p.month) - 1]} ${Number(p.day)}, ${p.year} · ${p.hour}:${p.minute} ${String(p.dayPeriod).toUpperCase()}`;
  return { date, label };
}
