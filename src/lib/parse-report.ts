import type { ReportFile, SourcesFile, Zone } from '../data/report-types';
import { valueToZone } from './gauge';

/** Thrown when report data is malformed. The message names the field path. */
export class ReportParseError extends Error {
  readonly path: string;

  constructor(path: string, problem: string) {
    super(`${path}: ${problem}`);
    this.name = 'ReportParseError';
    this.path = path;
  }
}

const fail = (path: string, problem: string): never => {
  throw new ReportParseError(path, problem);
};

function rec(v: unknown, path: string): Record<string, unknown> {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) fail(path, 'must be an object');
  return v as Record<string, unknown>;
}

function arr(v: unknown, path: string): unknown[] {
  if (!Array.isArray(v)) fail(path, 'must be an array');
  return v as unknown[];
}

function str(v: unknown, path: string): string {
  if (typeof v !== 'string' || v.trim() === '') fail(path, 'must be a non-empty string');
  return v as string;
}

function num(v: unknown, path: string, min = -Infinity, max = Infinity): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) fail(path, 'must be a finite number');
  if ((v as number) < min || (v as number) > max) {
    fail(path, `must be between ${min} and ${max}, got ${v}`);
  }
  return v as number;
}

function int(v: unknown, path: string, min = -Infinity): number {
  const n = num(v, path, min);
  if (!Number.isInteger(n)) fail(path, `must be a whole number, got ${n}`);
  return n;
}

/** The zone must be valid and must agree with the value it describes. */
function zone(v: unknown, path: string, value: number): Zone {
  if (v !== 'low' && v !== 'mod' && v !== 'high') fail(path, 'must be "low", "mod" or "high"');
  const expected = valueToZone(value);
  if (v !== expected) fail(path, `is "${String(v)}" but the value ${value} belongs to "${expected}"`);
  return v as Zone;
}

const TONES = ['bad', 'good', 'warn', 'now'];
const SOURCES = ['weather', 'market', 'news'];

/** Checks a history block and returns its years. Never repairs a value: a null entry stays null. */
function parseHistory(input: unknown, path: string): number[] {
  const h = rec(input, path);
  const hy = arr(h.years, `${path}.years`);
  if (hy.length === 0) fail(`${path}.years`, 'must not be empty');
  hy.forEach((y, i) => {
    int(y, `${path}.years[${i}]`);
    if (i > 0 && (y as number) <= (hy[i - 1] as number)) fail(`${path}.years[${i}]`, 'must be ascending');
  });
  for (const key of ['rain', 'price', 'yield'] as const) {
    const series = arr(h[key], `${path}.${key}`);
    if (series.length !== hy.length) {
      fail(`${path}.${key}`, `has ${series.length} entries but ${path}.years has ${hy.length}`);
    }
    series.forEach((v, i) => {
      if (v !== null) num(v, `${path}.${key}[${i}]`);
    });
  }
  return hy as number[];
}

function parseLinks(input: unknown, path: string): void {
  const links = arr(input, path);
  if (links.length > 3) fail(path, `has ${links.length} links, the most allowed is 3`);
  links.forEach((l, j) => {
    const lp = `${path}[${j}]`;
    const link = rec(l, lp);
    str(link.title, `${lp}.title`);
    const url = str(link.url, `${lp}.url`);
    let protocol = '';
    try {
      protocol = new URL(url).protocol;
    } catch {
      fail(`${lp}.url`, 'must be a full web address');
    }
    if (protocol !== 'http:' && protocol !== 'https:') fail(`${lp}.url`, 'must start with http or https');
  });
}

function parseSeason(input: unknown, path: string): void {
  const s = rec(input, path);
  int(s.year, `${path}.year`);
  str(s.asOf, `${path}.asOf`);
  str(s.event, `${path}.event`);
  if (!TONES.includes(s.tone as string)) fail(`${path}.tone`, `must be one of ${TONES.join(', ')}`);
  str(s.label, `${path}.label`);

  const risk = rec(s.risk, `${path}.risk`);
  const score = num(risk.score, `${path}.risk.score`, 0, 100);
  zone(risk.zone, `${path}.risk.zone`, score);
  str(risk.title, `${path}.risk.title`);
  str(risk.text, `${path}.risk.text`);
  str(risk.pill, `${path}.risk.pill`);

  const soil = rec(s.soil, `${path}.soil`);
  const soilGauge = num(soil.gauge, `${path}.soil.gauge`, 0, 100);
  num(soil.deltaPct, `${path}.soil.deltaPct`);
  zone(soil.zone, `${path}.soil.zone`, soilGauge);
  str(soil.pill, `${path}.soil.pill`);

  // null means "no news signal for this season". It is never read as zero.
  if (s.news !== null) {
    const news = rec(s.news, `${path}.news`);
    const newsGauge = num(news.gauge, `${path}.news.gauge`, 0, 100);
    str(news.title, `${path}.news.title`);
    int(news.count, `${path}.news.count`, 0);
    int(news.windowDays, `${path}.news.windowDays`, 1);
    zone(news.zone, `${path}.news.zone`, newsGauge);
    str(news.pill, `${path}.news.pill`);
  }

  arr(s.observations, `${path}.observations`).forEach((o, i) => {
    const p = `${path}.observations[${i}]`;
    const obs = rec(o, p);
    if (!SOURCES.includes(obs.source as string)) fail(`${p}.source`, `must be one of ${SOURCES.join(', ')}`);
    str(obs.headline, `${p}.headline`);
    str(obs.detail, `${p}.detail`);
    str(obs.citation, `${p}.citation`);
    if (obs.links !== undefined) parseLinks(obs.links, `${p}.links`);
  });

  num(s.specimenHealth, `${path}.specimenHealth`, 0, 1);

  if (s.history !== undefined) {
    const years = parseHistory(s.history, `${path}.history`);
    if (!years.includes(s.year as number)) fail(`${path}.history.years`, `does not include the season year ${String(s.year)}`);
  }
}

/**
 * Validate unknown data against the ReportFile contract and return it typed.
 * Never repairs a value: a null history entry stays null.
 */
export function parseReportFile(input: unknown): ReportFile {
  const f = rec(input, 'file');
  str(f._note, '_note');
  str(f.updatedLabel, 'updatedLabel');
  if (f.generatedAt !== undefined) {
    const at = str(f.generatedAt, 'generatedAt');
    if (!/^\d{4}-\d{2}-\d{2}T/.test(at) || Number.isNaN(Date.parse(at))) fail('generatedAt', 'must be an ISO date and time');
  }

  const seasons = arr(f.seasons, 'seasons');
  if (seasons.length === 0) fail('seasons', 'must not be empty');
  const years = new Set<number>();
  seasons.forEach((s, i) => {
    parseSeason(s, `seasons[${i}]`);
    const y = (s as { year: number }).year;
    if (years.has(y)) fail(`seasons[${i}].year`, `duplicate year ${y}`);
    years.add(y);
  });

  // "Now" is the one season tagged with tone "now". Replay needs exactly one.
  const nowCount = seasons.filter((s) => (s as { tone: string }).tone === 'now').length;
  if (nowCount !== 1) {
    fail('seasons', `must contain exactly one season with tone "now", found ${nowCount}`);
  }

  const hy = parseHistory(f.history, 'history');

  // A selected year must have a bar in the history charts.
  seasons.forEach((s, i) => {
    const y = (s as { year: number }).year;
    if (!hy.includes(y)) fail(`seasons[${i}].year`, `year ${y} is not in history.years`);
  });

  arr(f.actions, 'actions').forEach((a, i) => {
    const p = `actions[${i}]`;
    const act = rec(a, p);
    for (const k of ['id', 'title', 'detail', 'due']) str(act[k], `${p}.${k}`);
  });

  return input as ReportFile;
}

/**
 * Validate the sources file. Ids must be weather, market or news, and unique.
 * Never repairs a value.
 */
export function parseSourcesFile(input: unknown): SourcesFile {
  const f = rec(input, 'file');
  str(f._note, '_note');
  const list = arr(f.sources, 'sources');
  if (list.length === 0) fail('sources', 'must not be empty');
  const seen = new Set<string>();
  list.forEach((item, i) => {
    const p = `sources[${i}]`;
    const s = rec(item, p);
    if (!SOURCES.includes(s.id as string)) fail(`${p}.id`, `must be one of ${SOURCES.join(', ')}`);
    if (seen.has(s.id as string)) fail(`${p}.id`, `duplicate id "${String(s.id)}"`);
    seen.add(s.id as string);
    str(s.name, `${p}.name`);
    str(s.provides, `${p}.provides`);
    str(s.endpoint, `${p}.endpoint`);
    if (s.status !== 'retrieved' && s.status !== 'unavailable') {
      fail(`${p}.status`, 'must be "retrieved" or "unavailable"');
    }
    if (s.detail !== undefined) str(s.detail, `${p}.detail`);
  });
  return input as SourcesFile;
}
