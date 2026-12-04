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
 * When the page is scrolled to the bottom, the last section wins: it may be too
 * short to ever reach the band.
 */
export function pickActive(
  states: SectionState[],
  current: string | null,
  bottom?: { atBottom: boolean; lastId: string | null },
): string | null {
  if (bottom?.atBottom && bottom.lastId) return bottom.lastId;
  const inside = states.filter((s) => s.isIntersecting);
  if (inside.length === 0) return current;
  return inside.reduce((best, s) => (s.top < best.top ? s : best)).id;
}
