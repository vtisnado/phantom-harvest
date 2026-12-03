import { describe, expect, it } from 'vitest';
import fixture from '../fixtures/seasons.sample.json';
import { parseReportFile, ReportParseError } from './parse-report';

const clone = () => structuredClone(fixture) as any;

function pathOf(mutate: (d: any) => void): string {
  const d = clone();
  mutate(d);
  try {
    parseReportFile(d);
  } catch (e) {
    expect(e).toBeInstanceOf(ReportParseError);
    return (e as ReportParseError).path;
  }
  throw new Error('expected parseReportFile to throw');
}

describe('fixture', () => {
  const file = parseReportFile(fixture);

  it('parses into a ReportFile with 5 seasons', () => {
    expect(file.seasons.map((s) => s.year)).toEqual([2012, 2016, 2019, 2020, 2026]);
  });

  it('gives every season exactly 4 observations, each with a source and a citation', () => {
    for (const s of file.seasons) {
      expect(s.observations).toHaveLength(4);
      for (const o of s.observations) {
        expect(['weather', 'market', 'news']).toContain(o.source);
        expect(o.citation.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('keeps the missing yield value as null', () => {
    const i = file.history.years.indexOf(2021);
    expect(file.history.yield[i]).toBeNull();
  });

  it('has history from 2012 to 2026 and 4 actions', () => {
    expect(file.history.years[0]).toBe(2012);
    expect(file.history.years.at(-1)).toBe(2026);
    expect(file.actions).toHaveLength(4);
  });
});

describe('parseReportFile errors name the field path', () => {
  it('missing field', () => {
    expect(pathOf((d) => delete d.updatedLabel)).toBe('updatedLabel');
  });
  it('score out of range', () => {
    expect(pathOf((d) => (d.seasons[0].risk.score = 140))).toBe('seasons[0].risk.score');
  });
  it('zone that does not match the value', () => {
    expect(pathOf((d) => (d.seasons[4].soil.zone = 'low'))).toBe('seasons[4].soil.zone');
  });
  it('unknown source', () => {
    expect(pathOf((d) => (d.seasons[1].observations[2].source = 'radio'))).toBe(
      'seasons[1].observations[2].source',
    );
  });
  it('empty citation', () => {
    expect(pathOf((d) => (d.seasons[2].observations[0].citation = '  '))).toBe(
      'seasons[2].observations[0].citation',
    );
  });
  it('history length mismatch', () => {
    expect(pathOf((d) => d.history.rain.pop())).toBe('history.rain');
  });
  it('non-number history entry that is not null', () => {
    expect(pathOf((d) => (d.history.price[3] = '4.2'))).toBe('history.price[3]');
  });
  it('duplicate year', () => {
    expect(pathOf((d) => (d.seasons[1].year = d.seasons[0].year))).toBe('seasons[1].year');
  });
  it('input that is not an object', () => {
    expect(() => parseReportFile(null)).toThrow(ReportParseError);
  });
});
