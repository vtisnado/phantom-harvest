import type { Zone } from '../data/report-types';

/** Gauge geometry in viewBox units (viewBox 0 0 200 110). */
export const CX = 100;
export const CY = 100;
export const RADIUS = 78;

export const ZONE_COLOR: Record<Zone, string> = {
  low: '#34d399',
  mod: '#f59e0b',
  high: '#fb7185',
};

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Needle rotation in degrees: 0 maps to -90, 100 maps to 90. */
export function valueToAngle(v: number): number {
  return -90 + clamp(v, 0, 100) * 1.8;
}

/** Angle in radians for arc and tick coordinates: 0 maps to PI, 100 maps to 0. */
export function valueToRadians(v: number): number {
  return Math.PI - (clamp(v, 0, 100) / 100) * Math.PI;
}

/** Risk zones: 0 to 33 low, 33 to 66 mod, 66 to 100 high. */
export function valueToZone(v: number): Zone {
  if (v < 33) return 'low';
  if (v < 66) return 'mod';
  return 'high';
}

export function polar(v: number, r: number): { x: number; y: number } {
  const t = valueToRadians(v);
  return { x: CX + r * Math.cos(t), y: CY - r * Math.sin(t) };
}

/** SVG arc path between two values, drawn over the top (sweep flag 1). */
export function arcPath(v0: number, v1: number, r: number): string {
  const p0 = polar(v0, r);
  const p1 = polar(v1, r);
  return `M${p0.x.toFixed(2)} ${p0.y.toFixed(2)} A${r} ${r} 0 0 1 ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`;
}

const TRIM = 0.8; // each zone arc is shortened by .8 value units at both ends

export const ZONE_ARCS: { zone: Zone; from: number; to: number }[] = [
  { zone: 'low', from: 0 + TRIM, to: 33 - TRIM },
  { zone: 'mod', from: 33 + TRIM, to: 66 - TRIM },
  { zone: 'high', from: 66 + TRIM, to: 100 - TRIM },
];

export interface Tick {
  value: number;
  major: boolean;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** A tick every 5 units; every 25 units is a major tick that reaches further in. */
export function ticks(r = RADIUS): Tick[] {
  const out: Tick[] = [];
  for (let v = 0; v <= 100; v += 5) {
    const major = v % 25 === 0;
    const a = polar(v, r - 11);
    const b = polar(v, r - (major ? 22 : 16));
    out.push({ value: v, major, x1: a.x, y1: a.y, x2: b.x, y2: b.y });
  }
  return out;
}

export interface SpringState {
  a: number;
  vel: number;
}

/** One underdamped spring step from the design system motion catalogue. */
export function stepSpring(s: SpringState, target: number): SpringState {
  const vel = s.vel + (target - s.a) * 0.045 - s.vel * 0.14;
  return { a: s.a + vel, vel };
}

export function isSettled(s: SpringState, target: number): boolean {
  return Math.abs(target - s.a) < 0.05 && Math.abs(s.vel) < 0.02;
}

/** Tremble added once settled, in degrees. t is a time in milliseconds. */
export function tremble(t: number): number {
  return Math.sin(t / 90) * 0.3 + Math.sin(t / 37) * 0.15;
}

/** Number shown in the readout for a given needle angle, always within 0 to 100. */
export function readoutValue(angle: number): number {
  return clamp(Math.round((angle + 90) / 1.8), 0, 100);
}
