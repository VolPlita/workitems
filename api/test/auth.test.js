import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { makeApp, STRANGER, token, wrongKey } from './helpers.js';

const ownerRoutes = [
  ['GET', '/api/items'],
  ['POST', '/api/items'],
  ['GET', '/api/items/11111111-1111-4111-8111-111111111111'],
  ['PUT', '/api/items/11111111-1111-4111-8111-111111111111'],
  ['DELETE', '/api/items/11111111-1111-4111-8111-111111111111'],
  ['POST', '/api/items/11111111-1111-4111-8111-111111111111/sync'],
];

describe('API authorization', () => {
  it('rejects signed-out requests to every private route with 401', async () => {
    const { call } = makeApp();
    for (const [method, path] of ownerRoutes) {
      const res = await call(method, path, { body: {} });
      assert.equal(res.status, 401, `${method} ${path}`);
    }
  });

  it('rejects invalid, expired, wrong-audience, wrong-issuer, and wrong-scope tokens with 401', async () => {
    const { call } = makeApp();
    const bad = [
      'not-a-jwt',
      await token({ key: wrongKey }),
      await token({ expired: true }),
      await token({ aud: 'some-other-api' }),
      await token({ issuer: 'https://login.microsoftonline.com/another-tenant/v2.0' }),
      await token({ scp: 'User.Read' }),
    ];
    for (const auth of bad) assert.equal((await call('GET', '/api/items', { auth })).status, 401);
  });

  it('forbids a signed-in account that is not the owner from reading or changing private data', async () => {
    const { call } = makeApp();
    const owner = await token();
    const created = await call('POST', '/api/items', { auth: owner, body: { title: 'Fictional private task', notes: 'secret note' } });
    assert.equal(created.status, 201);
    const id = created.body.id;

    const stranger = await token({ oid: STRANGER });
    for (const [method, path] of [['GET', '/api/items'], ['GET', `/api/items/${id}`], ['PUT', `/api/items/${id}`], ['DELETE', `/api/items/${id}`], ['POST', `/api/items/${id}/sync`], ['POST', '/api/items']]) {
      const res = await call(method, path, { auth: stranger, body: { title: 'x' } });
      assert.equal(res.status, 403, `${method} ${path}`);
      assert.doesNotMatch(JSON.stringify(res.body), /Fictional private task|secret note/);
    }
    const still = await call('GET', `/api/items/${id}`, { auth: owner });
    assert.equal(still.body.title, 'Fictional private task');
  });

  it('forbids the owner object ID from another tenant', async () => {
    const { call } = makeApp();
    // Same oid, signed by a trusted key, but the tid claim is different.
    const res = await call('GET', '/api/items', { auth: await token({ tid: '00000000-0000-4000-8000-0000000000ff' }) });
    assert.equal(res.status, 403);
  });

  it('allows the owner', async () => {
    const { call } = makeApp();
    const res = await call('GET', '/api/items', { auth: await token() });
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.items, []);
  });

  it('serves the public list without sign-in', async () => {
    const { call } = makeApp();
    assert.equal((await call('GET', '/api/public/items')).status, 200);
  });
});
