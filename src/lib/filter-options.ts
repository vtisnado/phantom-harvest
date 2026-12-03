import type { SelectItem } from '../data/shell-content';

/**
 * Keep items for which every whitespace-separated term of the query is a
 * substring of the name or of one of its keywords. Case-insensitive.
 * An empty query returns all items.
 */
export function filterOptions(items: SelectItem[], query: string): SelectItem[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return items;
  return items.filter((item) => {
    const haystack = [item.name, ...item.keywords].map((s) => s.toLowerCase());
    return terms.every((t) => haystack.some((h) => h.includes(t)));
  });
}
