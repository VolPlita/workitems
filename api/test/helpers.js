import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { createApp } from '../src/app.js';
import { createEntraVerifier, REQUIRED_SCOPE } from '../src/auth.js';
import { MemoryStore } from '../src/store.js';

// Fictional identifiers only.
export const TENANT = '00000000-0000-4000-8000-000000000001';
export const AUDIENCE = '00000000-0000-4000-8000-000000000002';
export const OWNER = '00000000-0000-4000-8000-00000000000a';
export const STRANGER = '00000000-0000-4000-8000-00000000000b';

const { publicKey, privateKey } = await generateKeyPair('RS256');
const other = await generateKeyPair('RS256');
const jwk = { ...(await exportJWK(publicKey)), kid: 'test', alg: 'RS256' };
export const jwks = createLocalJWKSet({ keys: [jwk] });

export async function token({ oid = OWNER, tid = TENANT, aud = AUDIENCE, scp = REQUIRED_SCOPE, key = privateKey, issuer, expired = false } = {}) {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({ oid, tid, scp })
    .setProtectedHeader({ alg: 'RS256', kid: 'test' })
    .setIssuer(issuer ?? `https://login.microsoftonline.com/${TENANT}/v2.0`)
    .setAudience(aud)
    .setIssuedAt(now - 120)
    .setExpirationTime(expired ? now - 60 : now + 600)
    .sign(key);
}

export const wrongKey = other.privateKey;

export function makeApp({ github = null, store = new MemoryStore(), logs = [] } = {}) {
  let tick = 0;
  const handle = createApp({
    store,
    verify: createEntraVerifier({ tenantId: TENANT, audience: AUDIENCE, jwks }),
    ownerObjectId: OWNER,
    tenantId: TENANT,
    github,
    now: () => new Date(Date.UTC(2030, 0, 1, 0, 0, tick++)).toISOString(),
    log: (line) => logs.push(line),
  });
  const call = async (method, path, { auth, body } = {}) =>
    handle({ method, path, headers: auth ? { Authorization: `Bearer ${auth}` } : {}, body });
  return { handle, call, store, logs };
}
