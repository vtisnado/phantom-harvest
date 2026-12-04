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

  it('picks the last section when the page is scrolled to the bottom', () => {
    const states = [
      { id: 'history', isIntersecting: true, top: 120 },
      { id: 'sources', isIntersecting: false, top: 640 },
    ];
    expect(pickActive(states, 'history', { atBottom: true, lastId: 'sources' })).toBe('sources');
    expect(pickActive([], 'history', { atBottom: true, lastId: 'sources' })).toBe('sources');
  });

  it('ignores the bottom rule when the page is not at the bottom', () => {
    const states = [
      { id: 'history', isIntersecting: true, top: 120 },
      { id: 'sources', isIntersecting: false, top: 640 },
    ];
    expect(pickActive(states, 'history', { atBottom: false, lastId: 'sources' })).toBe('history');
    expect(pickActive(states, 'history', { atBottom: true, lastId: null })).toBe('history');
  });
});
