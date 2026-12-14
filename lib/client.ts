/** JSON request that always resolves to either data or a message fit for the screen. */
export async function api<T = unknown>(url: string, method = 'GET', body?: unknown): Promise<{ data?: T; error?: string; status: number }> {
  try {
    const r = await fetch(url, { method, cache: 'no-store', headers: body ? { 'content-type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
    const data = await r.json().catch(() => ({}));
    return r.ok ? { data, status: r.status } : { error: data.error ?? 'Something went wrong. Try again.', status: r.status };
  } catch {
    return { error: 'Could not reach the server. Check your internet connection and try again.', status: 0 };
  }
}
