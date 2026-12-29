/**
 * Refreshes GitHub data for each link of an item.
 * Only `link.github`, `syncedAt`, `stale`, and `syncError` change. Owner fields (`item.owned`) never change.
 * On failure the last known GitHub data stays and the link is marked stale.
 */
export async function syncItem(item, github, now) {
  for (const link of item.links) {
    if (!github) {
      link.stale = true;
      link.syncError = 'not-configured';
      continue;
    }
    try {
      link.github = await github.fetchLink(link);
      link.syncedAt = now;
      link.stale = false;
      link.syncError = null;
    } catch (e) {
      link.stale = true;
      link.syncError = e?.status === 403 || e?.status === 404 ? 'unavailable' : 'failed';
    }
  }
  return item;
}
