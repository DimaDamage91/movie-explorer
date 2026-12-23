import type { Express, NextFunction, Request, Response } from 'express';
import { SESSION_COOKIE } from '../config/constants.ts';
import { DatabaseNotConfiguredError } from '../db/pool.ts';
import {
  authService,
  ConfigurationError,
  DuplicateEmailError,
  EmailNotVerifiedError,
  InvalidCredentialsError,
  SESSION_MAX_AGE_MS,
  ValidationError,
  type AuthResult,
} from './service.ts';
import { RateLimitError } from './rateLimit.ts';
import type { AuthUser } from './types.ts';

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
  if (error instanceof RateLimitError) {
    response.setHeader('Retry-After', String(error.retryAfterSeconds));
    response.status(429).json({ error: error.message });
    return;
  }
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
  if (error instanceof EmailNotVerifiedError) {
    response.status(403).json({ error: error.message, code: error.code });
    return;
  }
  if (error instanceof ConfigurationError) {
    console.error('[auth] Email configuration error', { message: error.message });
    response.status(503).json({ error: error.message });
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
  app.post('/api/auth/register', async (request, response) => {
    try {
      const result = await authService.register(request.body, request);
      response.status(201).json({ user: result.user, message: result.message });
    } catch (error) {
      sendAuthError(response, error);
    }
  });

  app.post('/api/auth/login', async (request, response) => {
    try {
      sendAuthResult(response, 200, await authService.login(request.body));
    } catch (error) {
      sendAuthError(response, error);
    }
  });

  app.post('/api/auth/logout', async (request, response) => {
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

  app.patch('/api/auth/profile', requireAuth, async (request, response) => {
    try {
      const user = await authService.updateProfile(authenticatedUser(response).id, request.body);
      response.json({ user });
    } catch (error) {
      sendAuthError(response, error);
    }
  });

  app.post('/api/auth/email-verification/confirm', async (request, response) => {
    try {
      await authService.confirmEmailVerification(request.body);
      response.status(204).end();
    } catch (error) {
      sendAuthError(response, error);
    }
  });

  app.post('/api/auth/email-verification/resend', async (request, response) => {
    try {
      const message = await authService.resendEmailVerification(request.body, request);
      response.status(202).json({ message });
    } catch (error) {
      sendAuthError(response, error);
    }
  });

  app.patch('/api/auth/email', requireAuth, async (request, response) => {
    try {
      const message = await authService.requestEmailChange(
        authenticatedUser(response).id,
        request.body,
        request,
      );
      response.status(202).json({ message });
    } catch (error) {
      sendAuthError(response, error);
    }
  });

  app.post('/api/auth/email/change-confirm', async (request, response) => {
    try {
      await authService.confirmEmailChange(request.body);
      response.status(204).end();
    } catch (error) {
      sendAuthError(response, error);
    }
  });

  app.post('/api/auth/password-reset/request', async (request, response) => {
    try {
      const message = await authService.requestPasswordReset(request.body, request);
      response.status(202).json({ message });
    } catch (error) {
      sendAuthError(response, error);
    }
  });

  app.post('/api/auth/password-reset/confirm', async (request, response) => {
    try {
      await authService.resetPassword(request.body);
      response.status(204).end();
    } catch (error) {
      sendAuthError(response, error);
    }
  });

  app.put('/api/auth/avatar', requireAuth, async (request, response) => {
    try {
      const user = await authService.updateAvatar(authenticatedUser(response).id, request.body);
      response.json({ user });
    } catch (error) {
      sendAuthError(response, error);
    }
  });

  app.delete('/api/auth/me', requireAuth, async (request, response) => {
    try {
      await authService.deleteAccount(authenticatedUser(response).id, readSessionToken(request));
      clearSessionCookie(response);
      response.status(204).end();
    } catch (error) {
      sendAuthError(response, error);
    }
  });
}
