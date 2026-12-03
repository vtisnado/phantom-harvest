import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { loadChecked, parseStored, progress, saveChecked, STORAGE_KEY, toggle } from './checklist';

const ids = ['walk-fields', 'check-moisture', 'call-extension', 'review-insurance'];

describe('parseStored', () => {
  it('keeps saved ids that exist, in list order', () => {
    expect(parseStored(JSON.stringify(['call-extension', 'walk-fields']), ids)).toEqual(['walk-fields', 'call-extension']);
  });

  it('ignores ids that are no longer in the list', () => {
    expect(parseStored(JSON.stringify(['gone', 'walk-fields', 'also-gone']), ids)).toEqual(['walk-fields']);
  });

  it('gives an empty list for missing or malformed data', () => {
    expect(parseStored(null, ids)).toEqual([]);
    expect(parseStored('{not json', ids)).toEqual([]);
    expect(parseStored('{"a":1}', ids)).toEqual([]);
    expect(parseStored('"walk-fields"', ids)).toEqual([]);
  });

  it('drops entries that are not strings and keeps the rest', () => {
    expect(parseStored(JSON.stringify([1, null, 'walk-fields', { a: 1 }]), ids)).toEqual(['walk-fields']);
  });
});

describe('progress', () => {
  it('counts only checked ids that exist in the list', () => {
    expect(progress(['walk-fields', 'ghost'], ids)).toEqual({ done: 1, total: 4, percent: 25 });
    expect(progress([], ids)).toEqual({ done: 0, total: 4, percent: 0 });
    expect(progress(ids, ids).percent).toBe(100);
  });

  it('handles an empty list without dividing by zero', () => {
    expect(progress(['x'], [])).toEqual({ done: 0, total: 0, percent: 0 });
  });

  it('matches the number of valid checked ids for any input (property)', () => {
    fc.assert(
      fc.property(fc.array(fc.string(), { maxLength: 30 }), fc.uniqueArray(fc.string(), { maxLength: 12 }), (checked, valid) => {
        const p = progress(checked, valid);
        const expected = valid.filter((id) => checked.includes(id)).length;
        return p.done === expected && p.total === valid.length && p.percent >= 0 && p.percent <= 100;
      }),
    );
  });
});

describe('toggle', () => {
  it('adds and removes an id', () => {
    expect(toggle([], 'a')).toEqual(['a']);
    expect(toggle(['a', 'b'], 'a')).toEqual(['b']);
  });
});

describe('storage wrappers never throw', () => {
  const memory = () => {
    const data = new Map<string, string>();
    return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
  };
  const broken = {
    getItem: () => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('full');
    },
  };

  it('saves and loads under the key ph-actions', () => {
    const s = memory();
    saveChecked(['walk-fields'], s);
    expect(s.getItem(STORAGE_KEY)).toBe('["walk-fields"]');
    expect(loadChecked(ids, s)).toEqual(['walk-fields']);
  });

  it('keeps working when storage throws', () => {
    expect(() => saveChecked(['a'], broken)).not.toThrow();
    expect(loadChecked(ids, broken)).toEqual([]);
  });

  it('keeps working when there is no storage', () => {
    expect(loadChecked(ids, null)).toEqual([]);
    expect(() => saveChecked(['a'], null)).not.toThrow();
  });
});
