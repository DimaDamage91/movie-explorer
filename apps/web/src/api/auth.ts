import { apiRequest, readApiErrorBody, readJson } from './client.ts';
import { RESET_MESSAGE, RESEND_MESSAGE, VERIFICATION_REQUIRED_MESSAGE } from '../constants/messages.ts';
import type {
  AuthResponse,
  AuthUser,
  LoginInput,
  MessageResponse,
  RegistrationInput,
  RegistrationResponse,
} from '../types/auth.ts';

export class AuthError extends Error {
  readonly code?: string;

  constructor(message: string, code?: string) {
    super(message);
    this.name = 'AuthError';
    this.code = code;
  }
}

async function readError(response: Response, fallback: string): Promise<AuthError> {
  const data = await readApiErrorBody(response);
  if (typeof data?.error === 'string' && data.error !== '') {
    return new AuthError(data.error, typeof data.code === 'string' ? data.code : undefined);
  }
  return new AuthError(fallback);
}

async function readUser(response: Response, fallback: string): Promise<AuthUser> {
  if (!response.ok) throw await readError(response, fallback);
  // Own API response: typed by shared contract (single boundary assertion in client helpers).
  const data = await readJson<AuthResponse>(response);
  if (!data.user) {
    throw new AuthError('The server returned an unexpected account response');
  }
  return data.user;
}

async function readMessage(response: Response, fallback: string): Promise<string> {
  if (!response.ok) throw await readError(response, fallback);
  const data = await readJson<MessageResponse>(response);
  return data.message || fallback;
}

export async function registerUser(input: RegistrationInput): Promise<string> {
  const response = await apiRequest('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  if (!response.ok) throw await readError(response, 'Could not create the account');
  const data = await readJson<RegistrationResponse>(response);
  return data.message || VERIFICATION_REQUIRED_MESSAGE;
}

export async function loginUser(input: LoginInput): Promise<AuthUser> {
  const response = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return readUser(response, 'Could not sign in');
}

export async function logoutUser(): Promise<void> {
  const response = await apiRequest('/api/auth/logout', { method: 'POST' });
  if (!response.ok) throw await readError(response, 'Could not sign out');
}

export async function fetchCurrentUser(signal?: AbortSignal): Promise<AuthUser | null> {
  const response = await fetch('/api/auth/me', { credentials: 'same-origin', signal });
  if (response.status === 401) return null;
  return readUser(response, 'Could not load the current account');
}

export async function updateProfile(input: {
  firstName: string;
  lastName: string;
}): Promise<AuthUser> {
  const response = await apiRequest('/api/auth/profile', {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
  return readUser(response, 'Could not update your profile');
}

export async function confirmEmailVerification(token: string): Promise<void> {
  const response = await apiRequest('/api/auth/email-verification/confirm', {
    method: 'POST',
    body: JSON.stringify({ token }),
  });
  if (!response.ok) throw await readError(response, 'Could not confirm your email');
}

export async function resendVerificationEmail(email: string): Promise<string> {
  const response = await apiRequest('/api/auth/email-verification/resend', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
  return readMessage(response, RESEND_MESSAGE);
}

export async function requestEmailChange(input: {
  email: string;
  password: string;
}): Promise<string> {
  const response = await apiRequest('/api/auth/email', {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
  return readMessage(response, 'Check your new email address to confirm the change.');
}

export async function confirmEmailChange(token: string): Promise<void> {
  const response = await apiRequest('/api/auth/email/change-confirm', {
    method: 'POST',
    body: JSON.stringify({ token }),
  });
  if (!response.ok) throw await readError(response, 'Could not confirm your new email address');
}

export async function requestPasswordReset(email: string): Promise<string> {
  const response = await apiRequest('/api/auth/password-reset/request', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
  return readMessage(response, RESET_MESSAGE);
}

export async function confirmPasswordReset(input: {
  token: string;
  newPassword: string;
}): Promise<void> {
  const response = await apiRequest('/api/auth/password-reset/confirm', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  if (!response.ok) throw await readError(response, 'Could not reset your password');
}

export async function updateAvatar(avatarDataUrl: string | null): Promise<AuthUser> {
  const response = await apiRequest('/api/auth/avatar', {
    method: 'PUT',
    body: JSON.stringify({ avatarDataUrl }),
  });
  return readUser(response, 'Could not update your avatar');
}

export async function deleteAccount(): Promise<void> {
  const response = await apiRequest('/api/auth/me', { method: 'DELETE' });
  if (!response.ok) throw await readError(response, 'Could not delete your account');
}
