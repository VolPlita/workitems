import { randomUUID } from 'node:crypto';
import { authorizeOwner } from './auth.js';
import { mergeLinks, newItem, toOwnerView, toPublicCopy, validateOwned } from './model.js';
import { syncItem } from './sync.js';

const json = (status, body) => ({ status, body });
const ITEM_ROUTE = /^\/api\/items\/([0-9a-f-]{36})(\/sync)?$/i;

/**
 * Creates the API request handler.
 * Logs contain only the method, route pattern, and status code. They never contain item content.
 */
export function createApp({ store, verify, ownerObjectId, tenantId, github = null, now = () => new Date().toISOString(), log = () => {} }) {
  async function updatePublished(item) {
    if (item.owned.visibility === 'public') {
      item.publicId ??= randomUUID();
      await store.putPublished(toPublicCopy(item));
    } else if (item.publicId) {
      await store.deletePublished(item.publicId);
      item.publicId = null;
    }
  }

  async function save(item) {
    item.updatedAt = now();
    await updatePublished(item);
    await store.putItem(item);
  }

  async function route({ method, path, headers, body }) {
    if (path === '/api/public/items') {
      if (method !== 'GET') return json(405, { error: 'method not allowed' });
      return json(200, { items: await store.listPublished() });
    }

    if (path !== '/api/items' && !ITEM_ROUTE.test(path)) return json(404, { error: 'not found' });

    const auth = await authorizeOwner(headers, { verify, ownerObjectId, tenantId });
    if (!auth.ok) return json(auth.status, { error: auth.status === 401 ? 'sign in required' : 'forbidden' });

    if (path === '/api/items') {
      if (method === 'GET') return json(200, { items: (await store.listItems()).map(toOwnerView) });
      if (method === 'POST') {
        const { value, errors } = validateOwned(body ?? {});
        const linked = mergeLinks([], body?.links ?? []);
        const all = [...errors, ...linked.errors];
        if (all.length) return json(400, { errors: all });
        const item = newItem(value, linked.links, now());
        if (item.links.length) await syncItem(item, github, now());
        await save(item);
        return json(201, toOwnerView(item));
      }
      return json(405, { error: 'method not allowed' });
    }

    const [, id, sync] = ITEM_ROUTE.exec(path);
    const item = await store.getItem(id.toLowerCase());
    if (!item) return json(404, { error: 'not found' });

    if (sync) {
      if (method !== 'POST') return json(405, { error: 'method not allowed' });
      await syncItem(item, github, now());
      await save(item);
      return json(200, toOwnerView(item));
    }

    if (method === 'GET') return json(200, toOwnerView(item));
    if (method === 'DELETE') {
      if (item.publicId) await store.deletePublished(item.publicId);
      await store.deleteItem(item.id);
      return json(204, null);
    }
    if (method === 'PUT') {
      const { value, errors } = validateOwned(body ?? {}, item.owned);
      let linked = { links: item.links, errors: [] };
      if (body && 'links' in body) linked = mergeLinks(item.links, body.links);
      const all = [...errors, ...linked.errors];
      if (all.length) return json(400, { errors: all });
      const newLinks = linked.links.filter((l) => !item.links.includes(l));
      item.owned = value;
      item.links = linked.links;
      if (newLinks.length) await syncItem({ links: newLinks }, github, now());
      await save(item);
      return json(200, toOwnerView(item));
    }
    return json(405, { error: 'method not allowed' });
  }

  return async function handle(request) {
    let res;
    try {
      res = await route(request);
    } catch {
      res = json(500, { error: 'internal error' });
    }
    const pattern = request.path?.replace(/[0-9a-f-]{36}/gi, '{id}');
    log(`${request.method} ${pattern} ${res.status}`);
    return res;
  };
}
