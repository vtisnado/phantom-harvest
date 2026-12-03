import { describe, expect, it } from 'vitest';
import { pickActive } from './active-section';

describe('pickActive', () => {
  it('keeps the current id when there are no states', () => {
    expect(pickActive([], 'why')).toBe('why');
    expect(pickActive([], null)).toBeNull();
  });

  it('keeps the current id when nothing intersects', () => {
    const states = [{ id: 'why', isIntersecting: false, top: 900 }];
    expect(pickActive(states, 'overview')).toBe('overview');
  });

  it('returns the only intersecting section', () => {
    const states = [
      { id: 'why', isIntersecting: true, top: 300 },
      { id: 'actions', isIntersecting: false, top: 1200 },
    ];
    expect(pickActive(states, null)).toBe('why');
  });

  it('prefers the section whose top is highest when several intersect', () => {
    const states = [
      { id: 'actions', isIntersecting: true, top: 420 },
      { id: 'why', isIntersecting: true, top: -80 },
    ];
    expect(pickActive(states, null)).toBe('why');
  });
});
