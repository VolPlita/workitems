const NO_DEADLINE = '9999-12-31';
const UNASSIGNED = 'Other';

/** Priority first (P0 before P3), then earliest deadline. Items without a deadline go last. */
export function compareItems(a, b) {
  const pa = Number.isInteger(a.priority) ? a.priority : 4;
  const pb = Number.isInteger(b.priority) ? b.priority : 4;
  if (pa !== pb) return pa - pb;
  const da = a.deadline || NO_DEADLINE;
  const db = b.deadline || NO_DEADLINE;
  if (da !== db) return da < db ? -1 : 1;
  return String(a.title ?? '').localeCompare(String(b.title ?? ''));
}

/** Groups items by workstream (alphabetical, "Other" last) and sorts each group. */
export function groupByWorkstream(items) {
  const groups = new Map();
  for (const item of items) {
    const name = item.workstream?.trim() || UNASSIGNED;
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(item);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a === UNASSIGNED) - (b === UNASSIGNED) || a.localeCompare(b))
    .map(([workstream, list]) => ({ workstream, items: list.sort(compareItems) }));
}
