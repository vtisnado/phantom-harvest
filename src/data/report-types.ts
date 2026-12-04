import type { SourceId } from './types';

export type Zone = 'low' | 'mod' | 'high';

export interface NewsGauge {
  gauge: number;
  title: string;
  count: number;
  windowDays: number;
  zone: Zone;
  pill: string;
}
export interface ObservationLink {
  title: string;
  url: string;
}
export interface Observation {
  source: SourceId;
  headline: string;
  detail: string;
  citation: string;
  /** Up to 3 real article links, for news observations. */
  links?: ObservationLink[];
}
export interface SeasonReport {
  year: number;
  asOf: string;
  event: string;
  tone: 'bad' | 'good' | 'warn' | 'now';
  label: string;
  risk: { score: number; zone: Zone; title: string; text: string; pill: string };
  soil: { gauge: number; deltaPct: number; zone: Zone; pill: string };
  /** null when there is no news signal for this season (before 2017, or GDELT unavailable). */
  news: NewsGauge | null;
  observations: Observation[];
  specimenHealth: number; // 0 is sick and brown, 1 is healthy
  /** The history charts as they read on this season's reading date. Falls back to the file's history. */
  history?: History;
}

export interface History {
  years: number[];
  rain: (number | null)[];
  price: (number | null)[];
  yield: (number | null)[];
}

export interface Action {
  id: string;
  title: string;
  detail: string;
  due: string;
}

export interface ReportFile {
  _note: string;
  updatedLabel: string;
  /** ISO time of the pipeline run. Absent in the sample fixture. */
  generatedAt?: string;
  seasons: SeasonReport[];
  history: History;
  actions: Action[];
}

export interface SourceStatus {
  id: SourceId;
  name: string;
  provides: string;
  endpoint: string;
  status: 'retrieved' | 'unavailable';
  /** Plain-words explanation shown instead of the default text when the source is unavailable. */
  detail?: string;
}

export interface SourcesFile {
  _note: string;
  sources: SourceStatus[];
}
