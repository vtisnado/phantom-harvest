export type SourceId = 'weather' | 'market' | 'news';

/** Non-empty list of source ids. A claim with no source does not compile. */
export type CitedBy = [SourceId, ...SourceId[]];

export interface Source {
  id: SourceId;
  name: string;
  provides: string;
  queryUrl: string;
  retrievedOn: string;
  status: 'retrieved' | 'unavailable';
  tipText: string;
}

export interface Claim {
  id: string;
  text: string;
  sourceIds: CitedBy;
}

export interface SeriesPoint {
  year: number;
  value: number | null;
}

export interface Series {
  key: string;
  title: string;
  unit: string;
  periodLabel: string;
  sourceId: SourceId;
  decimals: number;
  /** Prior years first, current year last. */
  points: SeriesPoint[];
  tipLabel?: string;
  tipText?: string;
}

export type RiskLevel = 'low' | 'moderate' | 'high';

export interface Report {
  county: string;
  crop: string;
  generatedOn: string;
  isSample: boolean;
  risk: RiskLevel;
  headline: string;
  claims: Claim[];
  series: Series[];
  sources: Source[];
  recommendation: { text: string; sourceIds: CitedBy };
}
