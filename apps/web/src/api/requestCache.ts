type CacheEntry<T> = { data: T; expiresAt: number };

function abortedError(): Error {
  return new DOMException('Request aborted', 'AbortError');
}

function withAbort<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(abortedError());

  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      signal.removeEventListener('abort', onAbort);
      reject(abortedError());
    };
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener('abort', onAbort);
        reject(error);
      },
    );
  });
}

// Deduplicates concurrent requests for the same key and caches successful
// responses for ttlMs. Consumer abort only rejects that consumer; the shared
// request keeps running so an unrelated effect cleanup cannot poison others.
export function createRequestCache<T>(ttlMs: number) {
  const entries = new Map<string, CacheEntry<T>>();
  const inFlight = new Map<string, Promise<T>>();

  return {
    async fetch(
      key: string,
      loader: (signal: AbortSignal) => Promise<T>,
      signal?: AbortSignal,
      force = false,
    ): Promise<T> {
      if (signal?.aborted) throw abortedError();

      if (!force) {
        const cached = entries.get(key);
        if (cached !== undefined && cached.expiresAt > Date.now()) {
          return cached.data;
        }
        const pending = inFlight.get(key);
        if (pending !== undefined) {
          return withAbort(pending, signal);
        }
      }

      const request = loader(new AbortController().signal)
        .then((data) => {
          entries.set(key, { data, expiresAt: Date.now() + ttlMs });
          if (inFlight.get(key) === request) inFlight.delete(key);
          return data;
        })
        .catch((error: unknown) => {
          if (inFlight.get(key) === request) inFlight.delete(key);
          throw error;
        });

      inFlight.set(key, request);
      return withAbort(request, signal);
    },

    clear() {
      entries.clear();
      inFlight.clear();
    },
  };
}
