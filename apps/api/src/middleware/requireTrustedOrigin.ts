import type { NextFunction, Request, Response } from 'express';

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const ORIGIN_ERROR = { error: 'Origin is not allowed' };

function parseOrigin(value: string): URL | null {
  try {
    const origin = new URL(value);
    if (origin.protocol !== 'http:' && origin.protocol !== 'https:') return null;
    if (origin.username || origin.password) return null;
    return origin;
  } catch {
    return null;
  }
}

function requestHost(request: Request): string | null {
  // Do not trust X-Forwarded-Host here: a client could set it itself and make a
  // foreign Origin look local. Host is the destination the browser actually used.
  const host = request.headers.host;
  if (!host) return null;
  return host.split(',')[0]?.trim().toLowerCase() || null;
}

function configuredOrigins(): string[] {
  return (process.env.APP_ORIGIN ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean)
    .flatMap((value) => {
      const parsed = parseOrigin(value);
      return parsed ? [parsed.origin] : [];
    });
}

function normalizedHostname(hostname: string): string {
  const value = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  return value;
}

function isLoopbackHostname(hostname: string): boolean {
  const value = normalizedHostname(hostname);
  return value === 'localhost' || value === '127.0.0.1' || value === '::1';
}

function developmentWebPorts(): string[] {
  const ports = ['5173', '5174'];
  for (const value of [process.env.WEB_PORT, process.env.E2E_WEB_PORT]) {
    if (value && /^[0-9]+$/.test(value) && !ports.includes(value)) ports.push(value);
  }
  return ports;
}

function isDevelopmentOrigin(origin: URL): boolean {
  // In production the built frontend is served by this same process, so its
  // Origin matches Host. Only the Vite dev servers need an explicit exception.
  if (process.env.NODE_ENV === 'production') return false;
  return (
    isLoopbackHostname(origin.hostname) && developmentWebPorts().includes(origin.port)
  );
}

export function isTrustedOrigin(originHeader: string, request: Request): boolean {
  const origin = parseOrigin(originHeader);
  if (!origin) return false;

  const host = requestHost(request);
  if (host && origin.host.toLowerCase() === host) return true;

  if (configuredOrigins().includes(origin.origin)) return true;

  return isDevelopmentOrigin(origin);
}

export function requireTrustedOrigin(request: Request, response: Response, next: NextFunction) {
  if (!UNSAFE_METHODS.has(request.method.toUpperCase())) {
    next();
    return;
  }

  const originHeader = request.header('origin');
  // Browsers send Origin on state-changing requests. Requests without one come
  // from non-browser clients and cannot be used for a browser CSRF attack.
  if (originHeader && !isTrustedOrigin(originHeader, request)) {
    response.status(403).json(ORIGIN_ERROR);
    return;
  }

  next();
}
