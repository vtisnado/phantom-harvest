import { describe, expect, it } from 'vitest';
import type { SelectItem } from '../data/shell-content';
import { filterOptions } from './filter-options';

const item = (id: string, name: string, keywords: string[] = []): SelectItem => ({
  id,
  emoji: '•',
  name,
  status: 'soon',
  keywords,
});

const items = [
  item('a', 'Boone County, IA', ['iowa']),
  item('b', 'Illinois', ['il']),
  item('c', 'Black Hawk County, IA', ['iowa', 'waterloo']),
];

describe('filterOptions', () => {
  it('returns everything for an empty or blank query', () => {
    expect(filterOptions(items, '')).toEqual(items);
    expect(filterOptions(items, '   ')).toEqual(items);
  });

  it('is case-insensitive', () => {
    expect(filterOptions(items, 'ILLINOIS').map((i) => i.id)).toEqual(['b']);
  });

  it('matches keywords as well as names', () => {
    expect(filterOptions(items, 'waterloo').map((i) => i.id)).toEqual(['c']);
    expect(filterOptions(items, 'iowa').map((i) => i.id)).toEqual(['a', 'c']);
  });

  it('requires every term to match', () => {
    expect(filterOptions(items, 'black iowa').map((i) => i.id)).toEqual(['c']);
    expect(filterOptions(items, 'boone illinois')).toEqual([]);
  });

  it('returns an empty list when nothing matches', () => {
    expect(filterOptions(items, 'zzz')).toEqual([]);
  });
});
