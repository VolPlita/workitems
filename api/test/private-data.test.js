import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { makeApp, token } from './helpers.js';

const PRIVATE_MARKERS = /Fictional secret|private-notes-marker|contoso-private-example|Hidden workstream/;

async function setup(github) {
  const ctx = makeApp({ github });
  ctx.owner = await token();
  ctx.create = async (body) => (await ctx.call('POST', '/api/items', { auth: ctx.owner, body })).body;
  ctx.publicItems = async () => (await ctx.call('GET', '/api/public/items')).body.items;
  return ctx;
}

describe('private-data filtering', () => {
  it('creates items as private and publishes nothing by default', async () => {
    const ctx = await setup();
    const item = await ctx.create({ title: 'Fictional secret plan', notes: 'private-notes-marker', workstream: 'Hidden workstream' });
    assert.equal(item.visibility, 'private');
    assert.deepEqual(await ctx.publicItems(), []);
    assert.equal(ctx.store.published.size, 0);
  });

  it('signed-out visitors see only published items, with only approved fields', async () => {
    const ctx = await setup();
    await ctx.create({ title: 'Fictional secret plan', notes: 'private-notes-marker', workstream: 'Hidden workstream', links: ['https://github.com/contoso-private-example/app/issues/7'] });
    const shared = await ctx.create({
      title: 'Fictional public benchmark',
      notes: 'private-notes-marker',
      description: 'not approved',
      priority: 1,
      visibility: 'public',
      publishedFields: ['title', 'priority'],
    });

    const items = await ctx.publicItems();
    assert.equal(items.length, 1);
    assert.deepEqual(Object.keys(items[0]).sort(), ['id', 'priority', 'title']);
    assert.equal(items[0].title, 'Fictional public benchmark');
    assert.notEqual(items[0].id, shared.id, 'public copy uses a separate ID');
    assert.doesNotMatch(JSON.stringify(items), PRIVATE_MARKERS);
  });

  it('never publishes notes, even if requested', async () => {
    const ctx = await setup();
    const res = await ctx.call('POST', '/api/items', { auth: ctx.owner, body: { visibility: 'public', publishedFields: ['title', 'notes'] } });
    assert.equal(res.status, 400);
    assert.deepEqual(await ctx.publicItems(), []);
  });

  it('does not publish an item because its GitHub issue is public', async () => {
    const github = { fetchLink: async () => ({ title: 'Fictional public issue title', state: 'open', updatedAt: null }) };
    const ctx = await setup(github);
    const item = await ctx.create({ links: ['https://github.com/contoso-example/widgets/issues/1'] });
    assert.equal(item.title, 'Fictional public issue title');
    assert.equal(item.visibility, 'private');
    assert.deepEqual(await ctx.publicItems(), []);
  });

  it('removes the public copy when an item becomes private again', async () => {
    const ctx = await setup();
    const item = await ctx.create({ title: 'Fictional item', visibility: 'public' });
    assert.equal((await ctx.publicItems()).length, 1);
    const res = await ctx.call('PUT', `/api/items/${item.id}`, { auth: ctx.owner, body: { visibility: 'private' } });
    assert.equal(res.status, 200);
    assert.deepEqual(await ctx.publicItems(), []);
    assert.equal(ctx.store.published.size, 0);
  });

  it('updates the public copy when approved fields change, and deleting removes it', async () => {
    const ctx = await setup();
    const item = await ctx.create({ title: 'Old fictional title', visibility: 'public', publishedFields: ['title'] });
    await ctx.call('PUT', `/api/items/${item.id}`, { auth: ctx.owner, body: { title: 'New fictional title', description: 'Fictional secret detail' } });
    const items = await ctx.publicItems();
    assert.equal(items[0].title, 'New fictional title');
    assert.doesNotMatch(JSON.stringify(items), PRIVATE_MARKERS);
    await ctx.call('DELETE', `/api/items/${item.id}`, { auth: ctx.owner });
    assert.deepEqual(await ctx.publicItems(), []);
  });

  it('publishes links only when approved, without GitHub titles', async () => {
    const github = { fetchLink: async () => ({ title: 'Fictional secret issue title', state: 'open', updatedAt: null }) };
    const ctx = await setup(github);
    await ctx.create({
      title: 'Fictional item', visibility: 'public', publishedFields: ['title', 'links'],
      links: ['https://github.com/contoso-example/widgets/pull/3'],
    });
    const [item] = await ctx.publicItems();
    assert.deepEqual(item.links, [{ url: 'https://github.com/contoso-example/widgets/pull/3', kind: 'pull', label: 'contoso-example/widgets#3' }]);
    assert.doesNotMatch(JSON.stringify(item), PRIVATE_MARKERS);
  });

  it('keeps item content out of logs', async () => {
    const ctx = await setup();
    const item = await ctx.create({ title: 'Fictional secret plan', notes: 'private-notes-marker', links: ['https://github.com/contoso-private-example/app/issues/7'] });
    await ctx.call('GET', `/api/items/${item.id}`, { auth: ctx.owner });
    await ctx.call('GET', '/api/public/items');
    assert.ok(ctx.logs.length >= 3);
    for (const line of ctx.logs) {
      assert.doesNotMatch(line, PRIVATE_MARKERS);
      assert.doesNotMatch(line, new RegExp(item.id));
    }
  });
});
