import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { GitHubError } from '../src/github.js';
import { makeApp, token } from './helpers.js';

const URL_A = 'https://github.com/contoso-example/widgets/issues/12';
const URL_B = 'https://github.com/contoso-example/widgets/pull/34';

function fakeGitHub() {
  const gh = {
    responses: new Map(),
    fail: null,
    async fetchLink(link) {
      if (gh.fail) throw gh.fail;
      return gh.responses.get(link.url) ?? { title: `Fictional ${link.kind} ${link.number}`, state: 'open', updatedAt: null };
    },
  };
  return gh;
}

describe('GitHub sync', () => {
  it('derives the title from the primary link unless a manual title is set', async () => {
    const gh = fakeGitHub();
    const { call } = makeApp({ github: gh });
    const owner = await token();
    const derived = (await call('POST', '/api/items', { auth: owner, body: { links: [URL_A, URL_B] } })).body;
    assert.equal(derived.title, 'Fictional issue 12');
    assert.equal(derived.manualTitle, null);
    const manual = (await call('POST', '/api/items', { auth: owner, body: { title: 'My fictional title', links: [URL_A] } })).body;
    assert.equal(manual.title, 'My fictional title');
  });

  it('does not overwrite fields that the owner set', async () => {
    const gh = fakeGitHub();
    const { call } = makeApp({ github: gh });
    const owner = await token();
    const owned = {
      title: 'Owner title', status: 'blocked', priority: 0, deadline: '2030-02-01', estimateHours: 6,
      workstream: 'Fictional stream', description: 'Owner description', notes: 'Owner notes', icon: 'bug',
    };
    const item = (await call('POST', '/api/items', { auth: owner, body: { ...owned, links: [URL_A] } })).body;

    gh.responses.set(URL_A, { title: 'Changed on GitHub', state: 'closed', updatedAt: '2030-01-02T00:00:00Z' });
    const synced = (await call('POST', `/api/items/${item.id}/sync`, { auth: owner })).body;

    for (const [field, value] of Object.entries(owned)) {
      const key = field === 'title' ? 'manualTitle' : field === 'status' ? 'manualStatus' : field;
      assert.deepEqual(synced[key], value, field);
    }
    assert.equal(synced.title, 'Owner title');
    assert.equal(synced.links[0].title, 'Changed on GitHub');
    assert.equal(synced.links[0].state, 'closed');
  });

  it('keeps the last known data and marks it stale when GitHub fails', async () => {
    const gh = fakeGitHub();
    const { call } = makeApp({ github: gh });
    const owner = await token();
    const item = (await call('POST', '/api/items', { auth: owner, body: { links: [URL_A] } })).body;
    assert.equal(item.links[0].stale, false);
    const firstSync = item.links[0].syncedAt;

    gh.fail = new GitHubError(502, 'bad gateway');
    const after = (await call('POST', `/api/items/${item.id}/sync`, { auth: owner })).body;
    assert.equal(after.links[0].title, 'Fictional issue 12');
    assert.equal(after.links[0].state, 'open');
    assert.equal(after.links[0].syncedAt, firstSync);
    assert.equal(after.links[0].stale, true);
    assert.equal(after.links[0].syncError, 'failed');
    assert.equal(after.title, 'Fictional issue 12');

    gh.fail = null;
    const recovered = (await call('POST', `/api/items/${item.id}/sync`, { auth: owner })).body;
    assert.equal(recovered.links[0].stale, false);
  });

  it('keeps an item manual when the repository is not available', async () => {
    const gh = fakeGitHub();
    gh.fail = new GitHubError(404, 'not installed');
    const { call } = makeApp({ github: gh });
    const owner = await token();
    const res = await call('POST', '/api/items', { auth: owner, body: { priority: 1, links: [URL_B] } });
    assert.equal(res.status, 201);
    assert.equal(res.body.title, 'contoso-example/widgets#34');
    assert.equal(res.body.priority, 1);
    assert.equal(res.body.links[0].syncError, 'unavailable');
    assert.equal(res.body.links[0].stale, true);
  });

  it('keeps synced data for existing links when links are edited, and rejects non-GitHub URLs', async () => {
    const gh = fakeGitHub();
    const { call } = makeApp({ github: gh });
    const owner = await token();
    const item = (await call('POST', '/api/items', { auth: owner, body: { links: [URL_A] } })).body;
    gh.fail = new GitHubError(0, 'offline');
    const edited = (await call('PUT', `/api/items/${item.id}`, { auth: owner, body: { links: [URL_A, URL_B] } })).body;
    assert.equal(edited.links[0].title, 'Fictional issue 12');
    assert.equal(edited.links[0].stale, false);
    assert.equal(edited.links[1].syncError, 'failed');

    const bad = await call('PUT', `/api/items/${item.id}`, { auth: owner, body: { links: ['https://example.com/x'] } });
    assert.equal(bad.status, 400);
  });

  it('supports items with no links, such as investigations and benchmarks', async () => {
    const { call } = makeApp();
    const owner = await token();
    const res = await call('POST', '/api/items', { auth: owner, body: { title: 'Fictional benchmark', icon: 'benchmark' } });
    assert.equal(res.status, 201);
    assert.deepEqual(res.body.links, []);
    assert.match(res.body.id, /^[0-9a-f-]{36}$/);
  });
});
