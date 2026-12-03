import type { SourceId } from './types';

export type Zone = 'low' | 'mod' | 'high';

export interface SeasonReport {
  year: number;
  asOf: string;
  event: string;
  tone: 'bad' | 'good' | 'warn' | 'now';
  label: string;
  risk: { score: number; zone: Zone; title: string; text: string; pill: string };
  soil: { gauge: number; deltaPct: number; zone: Zone; pill: string };
  news: { gauge: number; title: string; count: number; windowDays: number; zone: Zone; pill: string };
  observations: { source: SourceId; headline: string; detail: string; citation: string }[];
  specimenHealth: number; // 0 is sick and brown, 1 is healthy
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
}

export interface SourcesFile {
  _note: string;
  sources: SourceStatus[];
}
