import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  isSettled,
  readoutValue,
  stepSpring,
  ticks,
  valueToAngle,
  valueToZone,
  ZONE_ARCS,
  type SpringState,
} from './gauge';

const value = fc.double({ min: 0, max: 100, noNaN: true });

describe('valueToAngle', () => {
  it('maps 0 to -90 and 100 to 90 degrees', () => {
    expect(valueToAngle(0)).toBe(-90);
    expect(valueToAngle(100)).toBeCloseTo(90, 10);
  });

  it('is monotonic', () => {
    fc.assert(
      fc.property(value, value, (a, b) => {
        const [lo, hi] = a <= b ? [a, b] : [b, a];
        return valueToAngle(lo) <= valueToAngle(hi);
      }),
    );
  });

  it('stays within -90 to 90, even for out-of-range input', () => {
    fc.assert(
      fc.property(fc.double({ noNaN: true, min: -1e6, max: 1e6 }), (v) => {
        const a = valueToAngle(v);
        return a >= -90 && a <= 90 + 1e-9;
      }),
    );
  });
});

describe('valueToZone', () => {
  it('uses the boundaries 33 and 66', () => {
    expect(valueToZone(0)).toBe('low');
    expect(valueToZone(32.99)).toBe('low');
    expect(valueToZone(33)).toBe('mod');
    expect(valueToZone(65.99)).toBe('mod');
    expect(valueToZone(66)).toBe('high');
    expect(valueToZone(100)).toBe('high');
  });

  it('matches the rule for every value', () => {
    fc.assert(
      fc.property(value, (v) => {
        const z = valueToZone(v);
        if (v < 33) return z === 'low';
        if (v < 66) return z === 'mod';
        return z === 'high';
      }),
    );
  });
});

describe('spring', () => {
  const settleSteps = (v: number, limit: number): number => {
    const target = valueToAngle(v);
    let s: SpringState = { a: -90, vel: 0 };
    for (let i = 0; i <= limit; i++) {
      if (isSettled(s, target)) return i;
      s = stepSpring(s, target);
    }
    return Infinity;
  };

  it('settles within 400 steps for any target from 0 to 100', () => {
    fc.assert(fc.property(value, (v) => settleSteps(v, 400) <= 400));
  });

  it('overshoots a far target before settling', () => {
    const target = valueToAngle(80);
    let s: SpringState = { a: -90, vel: 0 };
    let max = -90;
    for (let i = 0; i < 400; i++) {
      s = stepSpring(s, target);
      max = Math.max(max, s.a);
    }
    expect(max).toBeGreaterThan(target);
  });

  it('is already settled at rest on the zero position', () => {
    expect(isSettled({ a: -90, vel: 0 }, valueToAngle(0))).toBe(true);
  });
});

describe('readoutValue', () => {
  it('stays within 0 to 100 for any angle, including overshoot', () => {
    fc.assert(
      fc.property(fc.double({ min: -400, max: 400, noNaN: true }), (a) => {
        const r = readoutValue(a);
        return r >= 0 && r <= 100 && Number.isInteger(r);
      }),
    );
  });

  it('returns the exact value at the target angle', () => {
    for (let v = 0; v <= 100; v++) expect(readoutValue(valueToAngle(v))).toBe(v);
  });
});

describe('geometry', () => {
  it('shortens each zone arc by .8 at both ends', () => {
    expect(ZONE_ARCS.map((z) => [z.from, z.to])).toEqual([
      [0.8, 32.2],
      [33.8, 65.2],
      [66.8, 99.2],
    ]);
  });

  it('draws 21 ticks with majors every 25 units', () => {
    const t = ticks();
    expect(t).toHaveLength(21);
    expect(t.filter((x) => x.major).map((x) => x.value)).toEqual([0, 25, 50, 75, 100]);
  });
});
