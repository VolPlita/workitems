// Local development server. Not deployed.
// Serves web/dist and the API with an in-memory store, fake sign-in, and a fake GitHub.
// Usage: npm run dev   (then open http://localhost:5173)
import { readFileSync, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../api/src/app.js';
import { GitHubError } from '../api/src/github.js';
import { MemoryStore } from '../api/src/store.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'web', 'dist');
const port = Number(process.env.PORT ?? 5173);

if (!existsSync(join(dist, 'index.html'))) {
  console.error('web/dist is missing. Run "npm run build" first.');
  process.exit(1);
}

const TENANT = 'dev-tenant';
const users = { 'dev-owner': 'dev-owner-oid', 'dev-stranger': 'dev-stranger-oid' };

// Fake GitHub: only the fictional contoso-example repositories "exist".
const github = {
  async fetchLink(link) {
    if (link.owner !== 'contoso-example' || link.repo.includes('unavailable')) throw new GitHubError(404, 'not installed');
    return { title: `Fictional ${link.kind === 'pull' ? 'PR' : 'issue'} ${link.number} in ${link.repo}`, state: 'open', updatedAt: null };
  },
};

const handle = createApp({
  store: new MemoryStore(),
  verify: async (token) => {
    if (!users[token]) throw new Error('unknown dev token');
    return { oid: users[token], tid: TENANT };
  },
  ownerObjectId: users['dev-owner'],
  tenantId: TENANT,
  github,
  log: (line) => console.log(line),
});

for (const body of JSON.parse(readFileSync(join(root, 'scripts', 'dev-seed.json'), 'utf8'))) {
  await handle({ method: 'POST', path: '/api/items', headers: { authorization: 'Bearer dev-owner' }, body });
}

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const devConfig = JSON.stringify({ mode: 'api', apiBaseUrl: '', auth: { type: 'dev' } });

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`);
  if (url.pathname.startsWith('/api/')) {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    let body = null;
    try { body = raw ? JSON.parse(raw) : null; } catch { res.writeHead(400).end(); return; }
    const out = await handle({ method: req.method, path: url.pathname, headers: req.headers, body });
    res.writeHead(out.status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(out.body === null ? undefined : JSON.stringify(out.body));
    return;
  }
  if (url.pathname === '/config.json') {
    res.writeHead(200, { 'content-type': 'application/json' }).end(devConfig);
    return;
  }
  const file = normalize(join(dist, url.pathname === '/' ? 'index.html' : url.pathname));
  if (!file.startsWith(dist) || !existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404).end('Not found');
    return;
  }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
}).listen(port, () => console.log(`Dashboard: http://localhost:${port}  (sign in as "owner" or "stranger")`));
