import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { boltDisplacement, buildBolt, distance, type Pt } from './lightning';

/** Deterministic rng from an array of numbers in [0, 1), cycling. */
const seq = (nums: number[]) => {
  let i = 0;
  return () => nums[i++ % nums.length];
};

const unit = fc.double({ min: 0, max: 1, maxExcluded: true, noNaN: true });
const rngNumbers = fc.array(unit, { minLength: 1, maxLength: 40 });
const coord = fc.double({ min: -500, max: 500, noNaN: true });
const point = fc.record({ x: coord, y: coord });

describe('buildBolt', () => {
  it('always returns 2^6 + 1 = 65 points and keeps both endpoints', () => {
    fc.assert(
      fc.property(point, point, coord, rngNumbers, (from, to, floorY, nums) => {
        const pts = buildBolt(from, to, { displacement: 40, floorY, rng: seq(nums) });
        return pts.length === 65 && pts[0] === from && pts[64] === to;
      }),
    );
  });

  it('never puts an inner point below the floor when the source is at or above it', () => {
    fc.assert(
      fc.property(point, point, rngNumbers, fc.boolean(), (a, to, nums, surging) => {
        const floorY = to.y;
        const from: Pt = { x: a.x, y: Math.min(a.y, floorY) }; // at or above the hub
        const pts = buildBolt(from, to, {
          displacement: boltDisplacement(from, to, surging),
          floorY,
          rng: seq(nums),
        });
        return pts.slice(1, -1).every((p) => p.y <= floorY);
      }),
    );
  });

  it('does not clamp when the source is below the floor', () => {
    const from: Pt = { x: 0, y: 132 };
    const to: Pt = { x: 300, y: 100 };
    // rng always 1 pushes every offset down (positive y) by up to d/2
    const pts = buildBolt(from, to, { displacement: 80, floorY: 100, rng: () => 0.99 });
    expect(pts.slice(1, -1).some((p) => p.y > 100)).toBe(true);
  });

  it('moves each axis by at most d/2 from the segment midpoint on the first pass', () => {
    const from: Pt = { x: 0, y: 0 };
    const to: Pt = { x: 100, y: 0 };
    const hi = buildBolt(from, to, { passes: 1, displacement: 20, floorY: 1e9, rng: () => 1 });
    const lo = buildBolt(from, to, { passes: 1, displacement: 20, floorY: 1e9, rng: () => 0 });
    expect(hi[1].x).toBeCloseTo(50 + 10);
    expect(hi[1].y).toBeCloseTo(0 + 10);
    expect(lo[1].x).toBeCloseTo(50 - 10);
    expect(lo[1].y).toBeCloseTo(0 - 10);
  });

  it('halves the displacement on every pass', () => {
    const from: Pt = { x: 0, y: 0 };
    const to: Pt = { x: 64, y: 0 };
    // rng 1 gives +d/2 each time: first pass 16, second pass adds 8 at new midpoints
    const pts = buildBolt(from, to, { passes: 2, displacement: 32, floorY: 1e9, rng: () => 1 });
    expect(pts).toHaveLength(5);
    expect(pts[2].y).toBeCloseTo(16); // first pass midpoint
    // second pass midpoint between (0,0) and (32,16): y = 8 + 8
    expect(pts[1].y).toBeCloseTo(8 + 8);
  });
});

describe('boltDisplacement', () => {
  it('is distance times .2, or .3 while surging', () => {
    const a: Pt = { x: 0, y: 0 };
    const b: Pt = { x: 30, y: 40 };
    expect(distance(a, b)).toBe(50);
    expect(boltDisplacement(a, b, false)).toBeCloseTo(10);
    expect(boltDisplacement(a, b, true)).toBeCloseTo(15);
  });
});
