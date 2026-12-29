import { PublicClientApplication } from '@azure/msal-browser';

/** Microsoft Entra ID sign-in with MSAL (popup flow, session storage only). */
async function createEntraAuth({ clientId, tenantId, scope }) {
  const pca = await PublicClientApplication.createPublicClientApplication({
    auth: {
      clientId,
      authority: `https://login.microsoftonline.com/${tenantId}`,
      redirectUri: new URL('redirect.html', window.location.href).href,
    },
    cache: { cacheLocation: 'sessionStorage' },
  });
  let account = pca.getAllAccounts()[0] ?? null;
  return {
    get signedIn() { return account !== null; },
    get userName() { return account?.username ?? ''; },
    async signIn() {
      const result = await pca.loginPopup({ scopes: [scope] });
      account = result.account;
    },
    async signOut() {
      await pca.clearCache({ account });
      account = null;
    },
    async getToken() {
      try {
        return (await pca.acquireTokenSilent({ scopes: [scope], account })).accessToken;
      } catch {
        return (await pca.acquireTokenPopup({ scopes: [scope], account })).accessToken;
      }
    },
  };
}

/** Local development only: the dev server accepts these fake tokens. */
function createDevAuth() {
  const KEY = 'workitems-dev-user';
  return {
    get signedIn() { return Boolean(sessionStorage.getItem(KEY)); },
    get userName() { return sessionStorage.getItem(KEY) ?? ''; },
    async signIn() {
      const who = window.prompt('Local dev sign-in. Type "owner" or "stranger":', 'owner');
      if (who === 'owner' || who === 'stranger') sessionStorage.setItem(KEY, who);
    },
    async signOut() { sessionStorage.removeItem(KEY); },
    async getToken() { return `dev-${sessionStorage.getItem(KEY)}`; },
  };
}

export async function createAuth(config) {
  if (config?.type === 'entra' && config.clientId && config.tenantId && config.scope) return createEntraAuth(config);
  if (config?.type === 'dev') return createDevAuth();
  return null;
}
