/** "4 observations", or "1 observation" when n is 1. */
export function countLabel(n: number, singular: string, plural = `${singular}s`): string {
  return `${n} ${n === 1 ? singular : plural}`;
}

/** Signed whole percent, for example "-24%" or "+12%". Zero has no sign. */
export function signedPercent(n: number): string {
  if (n > 0) return `+${n}%`;
  return `${n}%`;
}
