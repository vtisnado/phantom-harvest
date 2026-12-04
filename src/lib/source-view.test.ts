import { describe, expect, it } from 'vitest';
import type { SourceStatus } from '../data/report-types';
import sourcesFixture from '../fixtures/sources.sample.json';
import { parseSourcesFile } from './parse-report';
import { describeSource } from './source-view';

const make = (id: SourceStatus['id'], status: SourceStatus['status']): SourceStatus => ({
  id,
  name: `Test ${id} source`,
  provides: 'Something',
  endpoint: 'example.test/api',
  status,
});

describe('describeSource', () => {
  it.each(['weather', 'market', 'news'] as const)('an unavailable %s source gets the dashed cable and its own kind in the copy', (id) => {
    const v = describeSource(make(id, 'unavailable'));
    expect(v.cableDashed).toBe(true);
    expect(v.statusLabel).toBe('✕ Unavailable');
    expect(v.statusTone).toBe('red');
    expect(v.unavailableCopy).toBe(
      `We could not reach Test ${id} source, so no ${id} signal appears anywhere in this report. We never guess a value when a source fails.`,
    );
  });

  it('an unavailable source with its own detail shows that detail instead', () => {
    const v = describeSource({ ...make('news', 'unavailable'), detail: 'GDELT limited our requests on this run.' });
    expect(v.unavailableCopy).toBe('GDELT limited our requests on this run.');
  });

  it('a retrieved source gets a solid cable and a teal status', () => {
    const v = describeSource(make('weather', 'retrieved'));
    expect(v.cableDashed).toBe(false);
    expect(v.statusLabel).toBe('✓ Retrieved');
    expect(v.statusTone).toBe('teal');
  });

  it('every source in the sample fixture is retrieved', () => {
    const file = parseSourcesFile(sourcesFixture);
    expect(file.sources.map((s) => describeSource(s).cableDashed)).toEqual([false, false, false]);
  });
});
