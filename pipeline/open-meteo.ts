// Open-Meteo Historical Weather (archive API). No key needed.
// One request returns daily rain and evapotranspiration for the whole period.
import { HttpClient, HttpError } from './http';
import { addDays, type Iso } from './dates';

export const OPEN_METEO_HOST = 'archive-api.open-meteo.com';
export const STORY_LAT = 42.04;
export const STORY_LON = -93.47;

export interface Weather {
  dates: Iso[];
  /** Daily precipitation, inch. null where the archive has no value yet. */
  rain: Array<number | null>;
  /** Daily reference evapotranspiration (FAO), inch. */
  et: Array<number | null>;
  /** The grid point Open-Meteo snapped our location to. */
  grid: { latitude: number; longitude: number };
  /** Last day with a non-null precipitation_sum. */
  lastDay: Iso;
}

export function weatherUrl(start: Iso, end: Iso): string {
  const u = new URL(`https://${OPEN_METEO_HOST}/v1/archive`);
  u.searchParams.set('latitude', String(STORY_LAT));
  u.searchParams.set('longitude', String(STORY_LON));
  u.searchParams.set('start_date', start);
  u.searchParams.set('end_date', end);
  u.searchParams.set('daily', 'precipitation_sum,et0_fao_evapotranspiration');
  u.searchParams.set('precipitation_unit', 'inch');
  u.searchParams.set('timezone', 'America/Chicago');
  return u.toString();
}

const isNumOrNull = (v: unknown): v is number | null => v === null || (typeof v === 'number' && Number.isFinite(v));

/** Validates the reply. Throws a plain-words error on anything unexpected. */
export function parseWeather(body: string): Weather {
  let j: any;
  try {
    j = JSON.parse(body);
  } catch {
    throw new HttpError('Open-Meteo: the reply was not JSON', 'invalid');
  }
  const units = j?.daily_units;
  if (units?.precipitation_sum !== 'inch') {
    throw new HttpError(`Open-Meteo: rain unit is "${String(units?.precipitation_sum)}", expected inch`, 'invalid');
  }
  if (units?.et0_fao_evapotranspiration !== 'inch') {
    throw new HttpError(`Open-Meteo: evapotranspiration unit is "${String(units?.et0_fao_evapotranspiration)}", expected inch`, 'invalid');
  }
  const d = j?.daily;
  const n = Array.isArray(d?.time) ? d.time.length : -1;
  const ok =
    n > 0 &&
    Array.isArray(d.precipitation_sum) && d.precipitation_sum.length === n &&
    Array.isArray(d.et0_fao_evapotranspiration) && d.et0_fao_evapotranspiration.length === n &&
    d.precipitation_sum.every(isNumOrNull) && d.et0_fao_evapotranspiration.every(isNumOrNull) &&
    d.time.every((t: unknown) => typeof t === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t));
  if (!ok) throw new HttpError('Open-Meteo: the daily data is missing or malformed', 'invalid');
  if (typeof j.latitude !== 'number' || typeof j.longitude !== 'number') {
    throw new HttpError('Open-Meteo: the reply has no grid point', 'invalid');
  }
  let last = -1;
  (d.precipitation_sum as Array<number | null>).forEach((v, i) => {
    if (v !== null) last = i;
  });
  if (last < 0) throw new HttpError('Open-Meteo: no rain values in the reply', 'invalid');
  return {
    dates: d.time,
    rain: d.precipitation_sum,
    et: d.et0_fao_evapotranspiration,
    grid: { latitude: j.latitude, longitude: j.longitude },
    lastDay: d.time[last],
  };
}

export async function fetchWeather(http: HttpClient, start: Iso, end: Iso): Promise<Weather> {
  const res = await http.get(weatherUrl(start, end), { json: true });
  return parseWeather(res.body);
}

/**
 * Sum of a daily series from `from` to `to`, both included, rounded to 2 decimals.
 * null when the window runs past the archive's last day, starts before the data,
 * or has any missing day. A partial sum is never returned.
 */
export function sumWindow(w: Weather, series: 'rain' | 'et', from: Iso, to: Iso): number | null {
  if (to > w.lastDay || from < w.dates[0] || from > to) return null;
  const values = w[series];
  let total = 0;
  const start = w.dates.indexOf(from);
  if (start < 0) return null;
  for (let i = start, day: Iso = from; day <= to; i++, day = addDays(day, 1)) {
    const v = values[i];
    if (w.dates[i] !== day || v === null || v === undefined) return null;
    total += v;
  }
  return Math.round(total * 100) / 100;
}
