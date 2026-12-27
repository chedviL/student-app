/** Small helpers for lists that are filtered and sorted on screen. */

/** The different values of a field, sorted, for a filter menu. Empty values are left out. */
export function uniqueSorted(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'he'));
}

export function countUnique(values: string[]): number {
  return new Set(values.filter(Boolean)).size;
}

/** A copy of the set with the value added, or removed if it was there. */
export function toggled<T>(set: Set<T>, value: T): Set<T> {
  const next = new Set(set);
  if (!next.delete(value)) next.add(value);
  return next;
}

export function compareHebrew(a: string, b: string): number {
  return (a || '').localeCompare(b || '', 'he', { sensitivity: 'base' });
}
