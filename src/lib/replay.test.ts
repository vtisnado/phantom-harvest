import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { bannerText, healthFactor, moveSelection, SAMPLE_SUFFIX, timestampText } from './replay';

describe('timestampText', () => {
  it('starts with "Updated " exactly when not replaying (property)', () => {
    fc.assert(
      fc.property(fc.boolean(), fc.string(), fc.string(), (replaying, updated, asOf) => {
        const text = timestampText(replaying, updated, asOf);
        return text.startsWith('Updated ') === !replaying && text.startsWith('Replaying ') === replaying;
      }),
    );
  });

  it('reads like the owner example', () => {
    expect(timestampText(true, 'Jul 15, 2026 · 6:00 AM', 'Jul 15, 2012')).toBe('Replaying Jul 15, 2012');
    expect(timestampText(false, 'Jul 15, 2026 · 6:00 AM', 'Jul 15, 2012')).toBe('Updated Jul 15, 2026 · 6:00 AM');
  });
});

describe('bannerText', () => {
  it('names the season and its date', () => {
    expect(bannerText('the 2012 drought', 'Jul 15, 2012', false)).toBe('⏪ Replaying the 2012 drought as of Jul 15, 2012.');
  });

  it('adds the sample suffix only for sample data', () => {
    const sample = bannerText('the 2012 drought', 'Jul 15, 2012', true);
    expect(sample).toBe(`⏪ Replaying the 2012 drought as of Jul 15, 2012.${SAMPLE_SUFFIX}`);
    expect(sample.endsWith('Open-Meteo, USDA and GDELT.')).toBe(true);
  });
});

describe('healthFactor', () => {
  it('always lies between 0 and 1 (property)', () => {
    fc.assert(
      fc.property(fc.double({ noNaN: true, min: -10, max: 10 }), (h) => {
        const f = healthFactor(h);
        return f >= 0 && f <= 1;
      }),
    );
  });

  it('is 0 when health is 1, and 1 when health is 0', () => {
    expect(healthFactor(1)).toBe(0);
    expect(healthFactor(0)).toBe(1);
    expect(healthFactor(0.2)).toBeCloseTo(0.8, 10);
  });

  it('never grows as health grows (property)', () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 1, noNaN: true }), fc.double({ min: 0, max: 1, noNaN: true }), (a, b) => {
        const [lo, hi] = a <= b ? [a, b] : [b, a];
        return healthFactor(hi) <= healthFactor(lo);
      }),
    );
  });

  it('treats a broken value as healthy instead of inventing damage', () => {
    expect(healthFactor(Number.NaN)).toBe(0);
  });
});

describe('moveSelection', () => {
  it('moves to the next stop with Right and Down, wrapping from the last to the first', () => {
    expect(moveSelection('ArrowRight', 1, 5)).toBe(2);
    expect(moveSelection('ArrowDown', 1, 5)).toBe(2);
    expect(moveSelection('ArrowRight', 4, 5)).toBe(0);
    expect(moveSelection('ArrowDown', 4, 5)).toBe(0);
  });

  it('moves to the previous stop with Left and Up, wrapping from the first to the last', () => {
    expect(moveSelection('ArrowLeft', 3, 5)).toBe(2);
    expect(moveSelection('ArrowUp', 3, 5)).toBe(2);
    expect(moveSelection('ArrowLeft', 0, 5)).toBe(4);
    expect(moveSelection('ArrowUp', 0, 5)).toBe(4);
  });

  it('jumps to the ends with Home and End', () => {
    expect(moveSelection('Home', 3, 5)).toBe(0);
    expect(moveSelection('End', 1, 5)).toBe(4);
  });

  it('ignores other keys and empty lists', () => {
    expect(moveSelection('Enter', 2, 5)).toBeNull();
    expect(moveSelection('a', 2, 5)).toBeNull();
    expect(moveSelection('ArrowRight', 0, 0)).toBeNull();
  });

  it('always stays inside the list, and Right then Left returns to the start (property)', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 30 }).chain((n) => fc.tuple(fc.constant(n), fc.integer({ min: 0, max: n - 1 }))), ([n, i]) => {
        const keys = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'];
        const inRange = keys.every((k) => {
          const r = moveSelection(k, i, n);
          return r !== null && r >= 0 && r < n;
        });
        const next = moveSelection('ArrowRight', i, n) as number;
        const back = moveSelection('ArrowLeft', next, n);
        const down = moveSelection('ArrowDown', i, n);
        const up = moveSelection('ArrowUp', down as number, n);
        return inRange && back === i && up === i;
      }),
    );
  });
});
