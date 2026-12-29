import { createRemoteJWKSet, jwtVerify } from 'jose';

export const REQUIRED_SCOPE = 'WorkItems.ReadWrite';

/** Verifies a Microsoft Entra ID v2 access token and returns its claims. */
export function createEntraVerifier({ tenantId, audience, jwks, requiredScope = REQUIRED_SCOPE }) {
  if (!tenantId || !audience) throw new Error('tenantId and audience are required');
  const keySet = jwks ?? createRemoteJWKSet(new URL(`https://login.microsoftonline.com/${tenantId}/discovery/v2.0/keys`));
  const issuer = `https://login.microsoftonline.com/${tenantId}/v2.0`;
  return async (token) => {
    const { payload } = await jwtVerify(token, keySet, { issuer, audience, algorithms: ['RS256'] });
    const scopes = String(payload.scp ?? '').split(' ');
    if (!scopes.includes(requiredScope)) throw new Error('missing scope');
    return { oid: payload.oid, tid: payload.tid };
  };
}

function header(headers, name) {
  if (!headers) return undefined;
  if (typeof headers.get === 'function') return headers.get(name) ?? undefined;
  const key = Object.keys(headers).find((k) => k.toLowerCase() === name);
  return key ? headers[key] : undefined;
}

/**
 * Allows only the configured owner account.
 * Returns 401 when there is no valid token and 403 for any other signed-in account.
 */
export async function authorizeOwner(headers, { verify, ownerObjectId, tenantId }) {
  const auth = header(headers, 'authorization');
  const match = /^Bearer (.+)$/i.exec(auth ?? '');
  if (!match) return { ok: false, status: 401 };
  let claims;
  try {
    claims = await verify(match[1].trim());
  } catch {
    return { ok: false, status: 401 };
  }
  if (!ownerObjectId || claims.oid !== ownerObjectId || claims.tid !== tenantId) return { ok: false, status: 403 };
  return { ok: true };
}
