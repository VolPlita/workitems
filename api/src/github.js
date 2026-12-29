import { createPrivateKey } from 'node:crypto';
import { SignJWT } from 'jose';

export class GitHubError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/**
 * Read-only GitHub App client. It reads only the issue or PR that you pasted,
 * and only in repositories where you installed the app.
 */
export function createGitHubAppClient({ appId, privateKey, fetchImpl = fetch, apiUrl = 'https://api.github.com' }) {
  const key = createPrivateKey(privateKey);
  const tokens = new Map();

  async function call(path, token, init = {}) {
    let res;
    try {
      res = await fetchImpl(`${apiUrl}${path}`, {
        ...init,
        headers: {
          accept: 'application/vnd.github+json',
          authorization: `Bearer ${token}`,
          'x-github-api-version': '2022-11-28',
          'user-agent': 'workitems-dashboard',
          ...(init.body ? { 'content-type': 'application/json' } : {}),
        },
      });
    } catch {
      throw new GitHubError(0, 'network error');
    }
    if (!res.ok) throw new GitHubError(res.status, `GitHub returned ${res.status}`);
    return res.json();
  }

  async function appJwt() {
    const now = Math.floor(Date.now() / 1000);
    return new SignJWT({}).setProtectedHeader({ alg: 'RS256' }).setIssuer(String(appId)).setIssuedAt(now - 60).setExpirationTime(now + 540).sign(key);
  }

  async function installationToken(owner, repo) {
    const cacheKey = `${owner}/${repo}`.toLowerCase();
    const cached = tokens.get(cacheKey);
    if (cached && cached.expiresAt - Date.now() > 60_000) return cached.token;
    const jwt = await appJwt();
    const installation = await call(`/repos/${owner}/${repo}/installation`, jwt);
    const result = await call(`/app/installations/${installation.id}/access_tokens`, jwt, {
      method: 'POST',
      body: JSON.stringify({ repositories: [repo], permissions: { metadata: 'read', issues: 'read', pull_requests: 'read' } }),
    });
    tokens.set(cacheKey, { token: result.token, expiresAt: Date.parse(result.expires_at) });
    return result.token;
  }

  return {
    async fetchLink(link) {
      const token = await installationToken(link.owner, link.repo);
      const path = link.kind === 'pull' ? 'pulls' : 'issues';
      const data = await call(`/repos/${link.owner}/${link.repo}/${path}/${link.number}`, token);
      return {
        title: String(data.title ?? '').slice(0, 300),
        state: data.merged_at ? 'merged' : data.state === 'open' ? 'open' : 'closed',
        updatedAt: data.updated_at ?? null,
      };
    },
  };
}
