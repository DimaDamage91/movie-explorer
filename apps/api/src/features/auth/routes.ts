import type { Express } from 'express';
import {
  clearSessionCookie,
  confirmEmailChange,
  confirmEmailVerification,
  deleteAccount,
  login,
  logout,
  me,
  register,
  requestEmailChange,
  requestPasswordReset,
  resendEmailVerification,
  resetPassword,
  requireAuth,
  sendAuthError,
  updateAvatar,
  updateProfile,
} from './controller.ts';

export function registerAuthRoutes(app: Express): void {
  app.post('/api/auth/register', async (request, response) => {
    try {
      await register(request, response);
    } catch (error) {
      sendAuthError(response, error);
    }
  });

  app.post('/api/auth/login', async (request, response) => {
    try {
      await login(request, response);
    } catch (error) {
      sendAuthError(response, error);
    }
  });

  app.post('/api/auth/logout', async (request, response) => {
    await logout(request, response);
  });

  app.get('/api/auth/me', requireAuth, async (request, response) => {
    try {
      await me(request, response);
    } catch (error) {
      sendAuthError(response, error);
    }
  });

  app.patch('/api/auth/profile', requireAuth, async (request, response) => {
    try {
      await updateProfile(request, response);
    } catch (error) {
      sendAuthError(response, error);
    }
  });

  app.post('/api/auth/email-verification/confirm', async (request, response) => {
    try {
      await confirmEmailVerification(request, response);
    } catch (error) {
      sendAuthError(response, error);
    }
  });

  app.post('/api/auth/email-verification/resend', async (request, response) => {
    try {
      await resendEmailVerification(request, response);
    } catch (error) {
      sendAuthError(response, error);
    }
  });

  app.patch('/api/auth/email', requireAuth, async (request, response) => {
    try {
      await requestEmailChange(request, response);
    } catch (error) {
      sendAuthError(response, error);
    }
  });

  app.post('/api/auth/email/change-confirm', async (request, response) => {
    try {
      await confirmEmailChange(request, response);
    } catch (error) {
      sendAuthError(response, error);
    }
  });

  app.post('/api/auth/password-reset/request', async (request, response) => {
    try {
      await requestPasswordReset(request, response);
    } catch (error) {
      sendAuthError(response, error);
    }
  });

  app.post('/api/auth/password-reset/confirm', async (request, response) => {
    try {
      await resetPassword(request, response);
    } catch (error) {
      sendAuthError(response, error);
    }
  });

  app.put('/api/auth/avatar', requireAuth, async (request, response) => {
    try {
      await updateAvatar(request, response);
    } catch (error) {
      sendAuthError(response, error);
    }
  });

  app.delete('/api/auth/me', requireAuth, async (request, response) => {
    try {
      await deleteAccount(request, response);
    } catch (error) {
      clearSessionCookie(response);
      sendAuthError(response, error);
    }
  });
}

export { requireAuth } from './controller.ts';
export type { AuthUser } from './types.ts';
