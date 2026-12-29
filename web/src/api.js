export class ApiError extends Error {
  constructor(status, body) {
    super(body?.errors?.join('; ') || body?.error || `Request failed (${status})`);
    this.status = status;
  }
}

export function createApi(baseUrl, getToken) {
  async function request(method, path, body, signedIn = true) {
    const headers = { accept: 'application/json' };
    if (signedIn) headers.authorization = `Bearer ${await getToken()}`;
    if (body !== undefined) headers['content-type'] = 'application/json';
    const res = await fetch(`${baseUrl}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const data = res.status === 204 ? null : await res.json().catch(() => null);
    if (!res.ok) throw new ApiError(res.status, data);
    return data;
  }
  return {
    publicItems: () => request('GET', '/api/public/items', undefined, false).then((d) => d.items),
    items: () => request('GET', '/api/items').then((d) => d.items),
    create: (item) => request('POST', '/api/items', item),
    update: (id, item) => request('PUT', `/api/items/${id}`, item),
    remove: (id) => request('DELETE', `/api/items/${id}`),
    sync: (id) => request('POST', `/api/items/${id}/sync`),
  };
}
