import type { SourceStatus } from '../data/report-types';

export interface SourceView {
  /** weather, market or news */
  kind: SourceStatus['id'];
  /** An unavailable source draws a dashed, dimmed cable without glow. */
  cableDashed: boolean;
  statusLabel: string;
  statusTone: 'teal' | 'red';
  /** Plain-language copy for an unavailable source, naming the missing signal. */
  unavailableCopy: string;
}

/** What the power board shows for one source. Words as well as color. */
export function describeSource(source: SourceStatus): SourceView {
  const unavailable = source.status === 'unavailable';
  return {
    kind: source.id,
    cableDashed: unavailable,
    statusLabel: unavailable ? '✕ Unavailable' : '✓ Retrieved',
    statusTone: unavailable ? 'red' : 'teal',
    unavailableCopy:
      source.detail ??
      `We could not reach ${source.name}, so no ${source.id} signal appears anywhere in this report. We never guess a value when a source fails.`,
  };
}
