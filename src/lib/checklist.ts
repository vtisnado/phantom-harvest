/** Pure logic and safe storage for the actions checklist. */

export const STORAGE_KEY = 'ph-actions';

/**
 * Saved ids that are still in the list, in list order. Anything that is not a
 * JSON array of strings gives an empty list. Unknown ids are ignored.
 */
export function parseStored(raw: string | null, validIds: string[]): string[] {
  if (raw === null) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  const saved = new Set(data.filter((x): x is string => typeof x === 'string'));
  return validIds.filter((id) => saved.has(id));
}

export function toggle(checked: string[], id: string): string[] {
  return checked.includes(id) ? checked.filter((x) => x !== id) : [...checked, id];
}

export interface Progress {
  done: number;
  total: number;
  /** 0 to 100. 0 when there are no actions. */
  percent: number;
}

/** Counts only checked ids that exist in the list. */
export function progress(checked: string[], validIds: string[]): Progress {
  const total = validIds.length;
  const done = validIds.filter((id) => checked.includes(id)).length;
  return { done, total, percent: total === 0 ? 0 : (done / total) * 100 };
}

/** Read saved ids. Never throws: blocked storage gives an empty list. */
export function loadChecked(validIds: string[], storage: Pick<Storage, 'getItem'> | null = safeStorage()): string[] {
  try {
    return parseStored(storage ? storage.getItem(STORAGE_KEY) : null, validIds);
  } catch {
    return [];
  }
}

/** Save ids. Never throws: blocked or full storage is ignored. */
export function saveChecked(ids: string[], storage: Pick<Storage, 'setItem'> | null = safeStorage()): void {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(ids));
  } catch {
    /* keep working without storage */
  }
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}
