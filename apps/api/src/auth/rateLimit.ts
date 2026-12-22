import { createHash } from 'node:crypto';
import { isIP } from 'node:net';
import type { Request } from 'express';

const WINDOW_MS = 15 * 60 * 1000;
const IP_LIMIT = 60;
const EMAIL_LIMIT = 5;
const MAX_BUCKETS = 10_000;

export class RateLimitError extends Error {
  readonly retryAfterSeconds: number;

  constructor(retryAfterSeconds: number) {
    super('Too many requests. Please try again later.');
    this.name = 'RateLimitError';
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

// Buckets are in-memory and per process; a multi-instance deployment would
// need a shared store. Keys are hashed so raw IPs and emails are not retained.
const buckets = new Map<string, number[]>();

/**
 * Render routes all public traffic through Cloudflare and its load balancers.
 * Cloudflare/Render set CF-Connecting-IP from the connecting TCP socket and
 * overwrite caller-supplied values, while X-Forwarded-For is only appended to
 * (so its leftmost value can be forged). Trust CF-Connecting-IP only when the
 * deployment explicitly opts in with TRUST_CF_CONNECTING_IP=true.
 */
export function clientIp(request: Request): string {
  if (process.env.TRUST_CF_CONNECTING_IP === 'true') {
    const candidate = request.header('cf-connecting-ip')?.trim();
    if (candidate && isIP(candidate) !== 0) return candidate;
  }
  return request.socket.remoteAddress ?? 'unknown';
}

function hashKey(scope: string, identifier: string): string {
  return createHash('sha256').update(`${scope}:${identifier}`).digest('hex');
}

function pruneExpired(now: number): void {
  if (buckets.size < MAX_BUCKETS) return;
  for (const [key, timestamps] of buckets) {
    if (timestamps.every((timestamp) => timestamp <= now - WINDOW_MS)) {
      buckets.delete(key);
    }
  }
}

export function consumeRateLimit(scope: string, request: Request, email?: string): void {
  const now = Date.now();
  const ipKey = hashKey(`ip:${scope}`, clientIp(request));
  const emailKey = email ? hashKey(`email:${scope}`, email.trim().toLowerCase()) : null;

  // Check both limits before recording a hit so a rejected request does not
  // extend the window for either bucket.
  const ipTimestamps = (buckets.get(ipKey) ?? []).filter(
    (timestamp) => timestamp > now - WINDOW_MS,
  );
  const emailTimestamps = emailKey
    ? (buckets.get(emailKey) ?? []).filter((timestamp) => timestamp > now - WINDOW_MS)
    : [];

  const ipRetryAfter =
    ipTimestamps.length >= IP_LIMIT
      ? Math.max(1, Math.ceil((ipTimestamps[0] + WINDOW_MS - now) / 1000))
      : 0;
  const emailRetryAfter =
    emailKey && emailTimestamps.length >= EMAIL_LIMIT
      ? Math.max(1, Math.ceil((emailTimestamps[0] + WINDOW_MS - now) / 1000))
      : 0;

  const retryAfter = Math.max(ipRetryAfter, emailRetryAfter);
  if (retryAfter > 0) throw new RateLimitError(retryAfter);

  buckets.set(ipKey, [...ipTimestamps, now]);
  if (emailKey) buckets.set(emailKey, [...emailTimestamps, now]);
  pruneExpired(now);
}
