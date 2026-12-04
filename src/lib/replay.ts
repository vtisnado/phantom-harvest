/** Pure helpers for replaying past seasons. No Vue, no DOM. */

/** Header timestamp: "Replaying Jul 15, 2012" while replaying, otherwise "Updated ...". */
export function timestampText(replaying: boolean, updatedLabel: string, asOf: string): string {
  return replaying ? `Replaying ${asOf}` : `Updated ${updatedLabel}`;
}

export const SAMPLE_SUFFIX =
  ' Sample values for design review; the real build pulls them from Open-Meteo, USDA and GDELT.';

/** Text of the replay banner. The sample suffix is added while the data is sample data. */
export function bannerText(label: string, asOf: string, isSample: boolean): string {
  return `⏪ Replaying ${label} as of ${asOf}.${isSample ? SAMPLE_SUFFIX : ''}`;
}

/** How far the specimen colors move toward brown: 0 (healthy) to 1 (dead). */
export function healthFactor(health: number): number {
  if (!Number.isFinite(health)) return 0;
  return Math.min(1, Math.max(0, 1 - health));
}

/**
 * ARIA radio group keyboard moves. Right and Down go to the next stop, Left and
 * Up to the previous one, both wrapping. Home and End jump to the ends.
 * Any other key gives null.
 */
export function moveSelection(key: string, index: number, length: number): number | null {
  if (length <= 0) return null;
  switch (key) {
    case 'ArrowRight':
    case 'ArrowDown':
      return (index + 1) % length;
    case 'ArrowLeft':
    case 'ArrowUp':
      return (index - 1 + length) % length;
    case 'Home':
      return 0;
    case 'End':
      return length - 1;
    default:
      return null;
  }
}
