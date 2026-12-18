import type { Express, NextFunction, Request, Response } from 'express';
import { DatabaseNotConfiguredError } from '../db.ts';
import {
  authService,
  DuplicateEmailError,
  InvalidCredentialsError,
  SESSION_MAX_AGE_MS,
  ValidationError,
  type AuthResult,
} from './service.ts';
import type { AuthUser } from './types.ts';

export const SESSION_COOKIE = 'movienote_session';

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function requestHost(request: Request): string | null {
  return request.header('x-forwarded-host')?.split(',')[0]?.trim() || request.header('host') || null;
}

function requestOrigin(request: Request): string | null {
  const forwardedProto = request.header('x-forwarded-proto')?.split(',')[0]?.trim();
  const protocol = forwardedProto || request.protocol;
  const host = requestHost(request);
  if (!host) return null;
  return `${protocol}://${host}`;
}

function isAllowedOrigin(origin: string, request: Request): boolean {
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }

  const selfOrigin = requestOrigin(request);
  if (selfOrigin && origin === selfOrigin) return true;

  // Behind TLS-terminating proxies Express may see http while the browser
  // origin is https. A matching host means the request targets this app.
  const host = requestHost(request);
  if (host && parsed.host === host) return true;

  const configured = process.env.APP_ORIGIN;
  if (configured) {
    const allowed = configured
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean);
    if (allowed.includes(origin)) return true;
  }

  // Local development: allow web dev server origins on loopback.
  const hostname = parsed.hostname;
  const isLoopback = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
  return isLoopback;
}

export function requireTrustedOrigin(request: Request, response: Response, next: NextFunction) {
  if (!UNSAFE_METHODS.has(request.method.toUpperCase())) {
    next();
    return;
  }

  const originHeader = request.header('origin');
  if (!originHeader) {
    // Non-browser or same-origin requests may omit Origin; reject only when an
    // Origin is present and untrusted, preserving legitimate app requests.
    next();
    return;
  }

  if (isAllowedOrigin(originHeader, request)) {
    next();
    return;
  }

  response.status(403).json({ error: 'Origin is not allowed' });
}

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'strict' as const,
    secure: process.env.NODE_ENV === 'production' || process.env.SESSION_COOKIE_SECURE === 'true',
    path: '/',
  };
}

export function readSessionToken(request: Request): string | null {
  const header = request.headers.cookie;
  if (!header) return null;

  for (const part of header.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === SESSION_COOKIE) return decodeURIComponent(rest.join('='));
  }
  return null;
}

function setSessionCookie(response: Response, sessionToken: string): void {
  response.cookie(SESSION_COOKIE, sessionToken, {
    ...cookieOptions(),
    maxAge: SESSION_MAX_AGE_MS,
  });
}

function clearSessionCookie(response: Response): void {
  response.clearCookie(SESSION_COOKIE, cookieOptions());
}

function sendAuthError(response: Response, error: unknown): void {
  if (error instanceof ValidationError) {
    response.status(400).json({ error: error.message });
    return;
  }
  if (error instanceof DuplicateEmailError) {
    response.status(409).json({ error: error.message });
    return;
  }
  if (error instanceof InvalidCredentialsError) {
    response.status(401).json({ error: error.message });
    return;
  }
  if (error instanceof DatabaseNotConfiguredError) {
    response.status(503).json({ error: error.message });
    return;
  }
  response.status(500).json({ error: 'Authentication request failed' });
}

function sendAuthResult(response: Response, status: number, result: AuthResult): void {
  setSessionCookie(response, result.sessionToken);
  response.status(status).json({ user: result.user });
}

export async function requireAuth(request: Request, response: Response, next: NextFunction) {
  try {
    const user = await authService.sessionUser(readSessionToken(request));
    if (!user) {
      response.status(401).json({ error: 'Authentication required' });
      return;
    }
    response.locals.user = user;
    next();
  } catch (error) {
    sendAuthError(response, error);
  }
}

function authenticatedUser(response: Response): AuthUser {
  return response.locals.user as AuthUser;
}

export function registerAuthRoutes(app: Express): void {
  app.post('/api/auth/register', requireTrustedOrigin, async (request, response) => {
    try {
      sendAuthResult(response, 201, await authService.register(request.body));
    } catch (error) {
      sendAuthError(response, error);
    }
  });

  app.post('/api/auth/login', requireTrustedOrigin, async (request, response) => {
    try {
      sendAuthResult(response, 200, await authService.login(request.body));
    } catch (error) {
      sendAuthError(response, error);
    }
  });

  app.post('/api/auth/logout', requireTrustedOrigin, async (request, response) => {
    // Clearing the cookie must succeed even when account storage is unavailable.
    try {
      await authService.logout(readSessionToken(request));
    } catch {
      // The session expires on its own; the browser cookie is removed below.
    }
    clearSessionCookie(response);
    response.status(204).end();
  });

  app.get('/api/auth/me', requireAuth, (_request, response) => {
    response.json({ user: authenticatedUser(response) });
  });
}
