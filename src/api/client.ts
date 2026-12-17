const API_URL =
  (import.meta.env.VITE_API_URL as string | undefined) || (import.meta.env.DEV ? 'http://localhost:8000' : '');

const ADMIN_STORAGE_KEY = 'landy.adminKey';
const ADMIN_HEADER = 'X-Landy-Admin-Key';

function getAdminKey(): string {
  try {
    return window.sessionStorage.getItem(ADMIN_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function setAdminKey(value: string): void {
  try {
    if (value) window.sessionStorage.setItem(ADMIN_STORAGE_KEY, value);
    else window.sessionStorage.removeItem(ADMIN_STORAGE_KEY);
  } catch {
    // Storage can be unavailable; editing then simply stays locked.
  }
}

function adminHeaders(key: string = getAdminKey()): Record<string, string> {
  return key ? { [ADMIN_HEADER]: key } : {};
}

export async function checkAdminKey(
  key: string = getAdminKey(),
): Promise<{ required: boolean; ok: boolean }> {
  const response = await fetch(apiUrl('/api/admin/check'), {
    headers: { Accept: 'application/json', ...adminHeaders(key) },
  });
  return handle<{ required: boolean; ok: boolean }>(response);
}

async function handle<T>(response: Response): Promise<T> {
  const contentType = response.headers.get('content-type') || '';
  const payload = contentType.includes('application/json') ? await response.json() : null;
  if (!response.ok) {
    if (response.status === 504 || response.status === 502) {
      throw new Error(
        'The live analysis took too long on this serverless deployment. Try a smaller area or a saved parcel.',
      );
    }
    const detail = payload?.detail || payload?.error || `Request failed (${response.status}).`;
    throw new Error(String(detail));
  }
  return payload as T;
}

export function apiUrl(path: string): string {
  return `${API_URL}${path}`;
}

export async function apiGet<T>(path: string): Promise<T> {
  const response = await fetch(apiUrl(path), { headers: { Accept: 'application/json' } });
  return handle<T>(response);
}

export async function apiPost<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(apiUrl(path), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...adminHeaders() },
    body: JSON.stringify(body),
  });
  return handle<T>(response);
}

export async function apiPatch<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(apiUrl(path), {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...adminHeaders() },
    body: JSON.stringify(body),
  });
  return handle<T>(response);
}

export async function apiDelete<T>(path: string): Promise<T> {
  const response = await fetch(apiUrl(path), {
    method: 'DELETE',
    headers: { Accept: 'application/json', ...adminHeaders() },
  });
  return handle<T>(response);
}

export async function apiUpload<T>(path: string, form: FormData): Promise<T> {
  const response = await fetch(apiUrl(path), {
    method: 'POST',
    headers: { Accept: 'application/json', ...adminHeaders() },
    body: form,
  });
  return handle<T>(response);
}
