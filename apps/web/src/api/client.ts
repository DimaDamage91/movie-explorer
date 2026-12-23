// Shared low-level helpers for the relative /api endpoints.

export interface ApiErrorBody {
  error?: unknown;
  code?: unknown;
}

export async function apiRequest(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(path, {
    ...init,
    credentials: init.credentials ?? 'same-origin',
    headers: init.body ? { 'Content-Type': 'application/json', ...init.headers } : init.headers,
  });
}

export async function readApiErrorBody(response: Response): Promise<ApiErrorBody | null> {
  try {
    const data = (await response.json()) as unknown;
    return typeof data === 'object' && data !== null ? (data as ApiErrorBody) : null;
  } catch {
    // Fall back to a generic message when the error body is not JSON.
    return null;
  }
}

export async function fetchJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, { signal });
  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`);
  }
  return (await response.json()) as T;
}
