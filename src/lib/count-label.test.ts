import { describe, expect, it } from 'vitest';
import { countLabel, signedPercent } from './count-label';

describe('countLabel', () => {
  it('uses the plural by default', () => {
    expect(countLabel(4, 'observation')).toBe('4 observations');
    expect(countLabel(0, 'action')).toBe('0 actions');
  });

  it('uses the singular for exactly 1', () => {
    expect(countLabel(1, 'observation')).toBe('1 observation');
  });
});

describe('signedPercent', () => {
  it('shows the sign for non-zero values', () => {
    expect(signedPercent(-24)).toBe('-24%');
    expect(signedPercent(12)).toBe('+12%');
  });

  it('shows plain 0%', () => {
    expect(signedPercent(0)).toBe('0%');
  });
});
