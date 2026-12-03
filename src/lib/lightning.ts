export interface Pt {
  x: number;
  y: number;
}

export interface BoltOptions {
  /** Number of subdivision passes. */
  passes?: number;
  /** Initial displacement. Halved on every pass. */
  displacement: number;
  /** Canvas y of the gauge hub. Canvas y grows downward. */
  floorY: number;
  /** Random source in [0, 1). Injected so tests are deterministic. */
  rng: () => number;
}

export const distance = (a: Pt, b: Pt) => Math.hypot(b.x - a.x, b.y - a.y);

/** Initial displacement: distance times .2, or .3 while surging. */
export function boltDisplacement(from: Pt, to: Pt, surging: boolean): number {
  return distance(from, to) * (surging ? 0.3 : 0.2);
}

/**
 * Midpoint-displacement bolt from `from` to `to`.
 *
 * Each pass inserts a displaced midpoint into every segment. The offset on each
 * axis is `(rng - .5) * d`, so it moves by at most d/2. Then d is halved.
 *
 * When `from.y <= floorY` (the source is at or above the hub), every inserted
 * point is clamped to `y <= floorY`, so the arc never dips below the hub. When
 * the source is below the hub, clamping would flatten the bolt onto the hub
 * line, so no clamp is applied. The two endpoints are never changed.
 */
export function buildBolt(from: Pt, to: Pt, opts: BoltOptions): Pt[] {
  const passes = opts.passes ?? 6;
  const clampActive = from.y <= opts.floorY;
  let d = opts.displacement;
  let pts: Pt[] = [from, to];

  for (let p = 0; p < passes; p++) {
    const next: Pt[] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const mid: Pt = {
        x: (a.x + b.x) / 2 + (opts.rng() - 0.5) * d,
        y: (a.y + b.y) / 2 + (opts.rng() - 0.5) * d,
      };
      if (clampActive) mid.y = Math.min(mid.y, opts.floorY);
      next.push(a, mid);
    }
    next.push(pts[pts.length - 1]);
    pts = next;
    d /= 2;
  }
  return pts;
}
