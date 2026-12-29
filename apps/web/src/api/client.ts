import type { ApiErrorBody } from '../../../api/src/contracts/common.ts';

// Shared low-level helpers for the relative /api endpoints.

export type { ApiErrorBody };

export async function apiRequest(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(path, {
    ...init,
    credentials: init.credentials ?? 'same-origin',
    headers: init.body ? { 'Content-Type': 'application/json', ...init.headers } : init.headers,
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export async function readApiErrorBody(response: Response): Promise<ApiErrorBody | null> {
  try {
    const data: unknown = await response.json();
    if (!isRecord(data)) return null;
    const error = typeof data.error === 'string' ? data.error : undefined;
    const code = typeof data.code === 'string' ? data.code : undefined;
    return { error, code };
  } catch {
    // Fall back to a generic message when the error body is not JSON.
    return null;
  }
}

// Our own API responses are typed by shared contracts. The assertion is limited
// to this single boundary so call sites stay precise without runtime guards.
export async function readJson<T>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

export async function fetchJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, { signal });
  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`);
  }
  return readJson<T>(response);
}
