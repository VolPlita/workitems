import { app } from '@azure/functions';
import { DefaultAzureCredential } from '@azure/identity';
import { createApp } from '../app.js';
import { createEntraVerifier } from '../auth.js';
import { createGitHubAppClient } from '../github.js';
import { TableStore } from '../store.js';

let handler;

function configured(value) {
  // An unresolved Key Vault reference means the secret is missing.
  return value && !value.startsWith('@Microsoft.KeyVault(') ? value : null;
}

function getHandler(log) {
  if (handler) return handler;
  const env = process.env;
  const store = new TableStore({
    endpoint: env.STORAGE_TABLE_ENDPOINT,
    credential: new DefaultAzureCredential(),
    connectionString: env.STORAGE_CONNECTION_STRING,
  });
  const appId = configured(env.GITHUB_APP_ID);
  const privateKey = configured(env.GITHUB_APP_PRIVATE_KEY);
  handler = createApp({
    store,
    verify: createEntraVerifier({ tenantId: env.ENTRA_TENANT_ID, audience: env.ENTRA_API_CLIENT_ID }),
    ownerObjectId: env.OWNER_OBJECT_ID,
    tenantId: env.ENTRA_TENANT_ID,
    github: appId && privateKey ? createGitHubAppClient({ appId, privateKey }) : null,
    log,
  });
  return handler;
}

app.http('api', {
  route: '{*path}',
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  authLevel: 'anonymous',
  handler: async (request, context) => {
    const handle = getHandler((line) => context.log(line));
    let body = null;
    if (request.method === 'POST' || request.method === 'PUT') {
      const raw = await request.text();
      if (raw) {
        try { body = JSON.parse(raw); } catch { return { status: 400, jsonBody: { error: 'invalid JSON' } }; }
      }
    }
    const res = await handle({ method: request.method, path: new URL(request.url).pathname, headers: request.headers, body });
    return {
      status: res.status,
      headers: { 'cache-control': 'no-store' },
      ...(res.body === null ? {} : { jsonBody: res.body }),
    };
  },
});
