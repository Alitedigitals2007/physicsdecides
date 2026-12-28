const BASE_URL = '';

async function request(input: RequestInfo | URL, init?: RequestInit) {
  const res = await fetch(input, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    ...init,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err: any = new Error(data?.error || `Request failed ${res.status}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export const api = {
  get: (path: string) => request(`${BASE_URL}/api${path}`),
  post: (path: string, body: any) => request(`${BASE_URL}/api${path}`, { method: 'POST', body: JSON.stringify(body) }),
  patch: (path: string, body: any) => request(`${BASE_URL}/api${path}`, { method: 'PATCH', body: JSON.stringify(body) }),
  del: (path: string) => request(`${BASE_URL}/api${path}`, { method: 'DELETE' }),
};
