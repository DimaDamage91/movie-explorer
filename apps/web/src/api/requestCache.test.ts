import { describe, expect, it, vi } from 'vitest';
import { createRequestCache } from './requestCache.ts';

describe('createRequestCache', () => {
  it('deduplicates concurrent requests and caches repeated ones', async () => {
    const cache = createRequestCache<string>(1000);
    const loader = vi.fn().mockResolvedValue('result');
    const first = cache.fetch('/api/movies', loader);
    const second = cache.fetch('/api/movies', loader);

    expect(await Promise.all([first, second])).toEqual(['result', 'result']);
    expect(loader).toHaveBeenCalledTimes(1);

    expect(await cache.fetch('/api/movies', loader)).toBe('result');
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('refetches when forced and does not cache failures', async () => {
    const cache = createRequestCache<string>(1000);
    const loader = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error('failed'))
      .mockResolvedValue('ok');

    await expect(cache.fetch('/api/movies', loader)).rejects.toThrow('failed');
    expect(await cache.fetch('/api/movies', loader)).toBe('ok');
    expect(await cache.fetch('/api/movies', loader, undefined, true)).toBe('ok');
    expect(loader).toHaveBeenCalledTimes(3);
  });

  it('aborting one consumer does not cancel another shared consumer', async () => {
    const cache = createRequestCache<string>(1000);
    let resolveLoader: ((value: string) => void) | undefined;
    const loader = vi.fn(
      () =>
        new Promise<string>((resolve) => {
          resolveLoader = resolve;
        }),
    );

    const firstController = new AbortController();
    const secondController = new AbortController();
    const first = cache.fetch('/api/movies', loader, firstController.signal);
    const second = cache.fetch('/api/movies', loader, secondController.signal);
    expect(loader).toHaveBeenCalledTimes(1);

    firstController.abort();
    await expect(first).rejects.toThrow('Request aborted');

    resolveLoader?.('result');
    await expect(second).resolves.toBe('result');

    const thirdController = new AbortController();
    thirdController.abort();
    await expect(cache.fetch('/api/movies', loader, thirdController.signal)).rejects.toThrow(
      'Request aborted',
    );
  });
});
