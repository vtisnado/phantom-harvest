export interface SectionState {
  id: string;
  isIntersecting: boolean;
  /** Distance of the section's top edge from the viewport top (px). */
  top: number;
}

/**
 * Pick the active section id: among sections inside the observer band, the one
 * whose top edge is highest on screen. If none is inside the band, keep the
 * current id so the highlight does not flicker off between sections.
 */
export function pickActive(states: SectionState[], current: string | null): string | null {
  const inside = states.filter((s) => s.isIntersecting);
  if (inside.length === 0) return current;
  return inside.reduce((best, s) => (s.top < best.top ? s : best)).id;
}
