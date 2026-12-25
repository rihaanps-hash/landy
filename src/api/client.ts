import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const API_URL =
  (import.meta.env.VITE_API_URL as string | undefined) || (import.meta.env.DEV ? 'http://localhost:8000' : '');
const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || '';
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || '';

const ADMIN_STORAGE_KEY = 'landy.adminKey';
const ADMIN_HEADER = 'X-Landy-Admin-Key';

let supabase: SupabaseClient | null = null;
let supabaseConfigKey = '';
let authToken: string | null = null;
let authReady: Promise<string | null> | null = null;
let authConfig: { supabase_url?: string; supabase_anon_key?: string; auth_required?: boolean } | undefined;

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

export async function checkAdminKey(
  key: string = getAdminKey(),
): Promise<{ required: boolean; ok: boolean }> {
  const response = await fetch(apiUrl('/api/admin/check'), {
    headers: { Accept: 'application/json', ...adminHeaders(key) },
  });
  return handle<{ required: boolean; ok: boolean }>(response);
}

function getSupabase(url: string, anonKey: string): SupabaseClient | null {
  if (!url || !anonKey) return null;
  const key = `${url}|${anonKey}`;
  if (!supabase || supabaseConfigKey !== key) {
    supabase = createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    });
    supabaseConfigKey = key;
  }
  return supabase;
}

export async function ensureAuth(status?: { supabase_url?: string; supabase_anon_key?: string; auth_required?: boolean }): Promise<string | null> {
  if (status) authConfig = status;
  if (authReady) return authReady;
  authReady = (async () => {
    const url = authConfig?.supabase_url || SUPABASE_URL;
    const anonKey = authConfig?.supabase_anon_key || SUPABASE_ANON_KEY;
    const client = getSupabase(url, anonKey);
    if (!client) {
      authToken = null;
      return null;
    }
    const existing = await client.auth.getSession();
    let session = existing.data.session;
    if (!session) {
      const signed = await client.auth.signInAnonymously();
      if (signed.error) {
        // If anonymous sign-ins are disabled, surface a clear message.
        throw new Error('Could not sign in for private saved fields. Please reload, or ask the site owner to enable anonymous sign-in.');
      }
      session = signed.data.session;
    }
    authToken = session?.access_token || null;
    return authToken;
  })().finally(() => {
    // allow refresh on next explicit call if token missing
    if (!authToken) authReady = null;
  });
  return authReady;
}

function authHeaders(): Record<string, string> {
  return authToken ? { Authorization: `Bearer ${authToken}` } : {};
}

async function request<T>(path: string, init: RequestInit): Promise<T> {
  const headers = new Headers(init.headers || {});
  headers.set('Accept', 'application/json');
  const admin = adminHeaders();
  for (const [k, v] of Object.entries(admin)) headers.set(k, v);
  for (const [k, v] of Object.entries(authHeaders())) headers.set(k, v);
  const response = await fetch(apiUrl(path), { ...init, headers });
  // One retry for expired session.
  if (response.status === 401 && authToken) {
    authToken = null;
    authReady = null;
    await ensureAuth(authConfig);
    const retryHeaders = new Headers(init.headers || {});
    retryHeaders.set('Accept', 'application/json');
    for (const [k, v] of Object.entries(adminHeaders())) retryHeaders.set(k, v);
    for (const [k, v] of Object.entries(authHeaders())) retryHeaders.set(k, v);
    const retry = await fetch(apiUrl(path), { ...init, headers: retryHeaders });
    return handle<T>(retry);
  }
  return handle<T>(response);
}

export async function apiGet<T>(path: string): Promise<T> {
  return request<T>(path, { method: 'GET' });
}

export async function apiPost<T>(path: string, body: unknown): Promise<T> {
  return request<T>(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

export async function apiPatch<T>(path: string, body: unknown): Promise<T> {
  return request<T>(path, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

export async function apiDelete<T>(path: string): Promise<T> {
  return request<T>(path, { method: 'DELETE' });
}

export async function apiUpload<T>(path: string, form: FormData): Promise<T> {
  return request<T>(path, { method: 'POST', body: form });
}
