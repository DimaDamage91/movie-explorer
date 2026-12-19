export interface AuthUser {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  avatarDataUrl: string | null;
}

export interface RegistrationInput {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export class AuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthError';
  }
}

async function request(path: string, init?: RequestInit): Promise<Response> {
  return fetch(path, {
    ...init,
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...init?.headers,
    },
  });
}

async function readError(response: Response, fallback: string): Promise<AuthError> {
  try {
    const data = (await response.json()) as { error?: unknown };
    if (typeof data.error === 'string' && data.error !== '') return new AuthError(data.error);
  } catch {
    // Fall back to a generic message when the error body is not JSON.
  }
  return new AuthError(fallback);
}

async function readUser(response: Response, fallback: string): Promise<AuthUser> {
  if (!response.ok) throw await readError(response, fallback);
  const data = (await response.json()) as { user?: AuthUser };
  if (!data.user || typeof data.user.id !== 'number') {
    throw new AuthError('The server returned an unexpected account response');
  }
  return data.user;
}

export async function registerUser(input: RegistrationInput): Promise<AuthUser> {
  const response = await request('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return readUser(response, 'Could not create the account');
}

export async function loginUser(input: LoginInput): Promise<AuthUser> {
  const response = await request('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return readUser(response, 'Could not sign in');
}

export async function logoutUser(): Promise<void> {
  const response = await request('/api/auth/logout', { method: 'POST' });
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
  const response = await request('/api/auth/profile', {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
  return readUser(response, 'Could not update your profile');
}

export async function updateEmail(input: { email: string }): Promise<AuthUser> {
  const response = await request('/api/auth/email', {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
  return readUser(response, 'Could not update your email');
}

export async function changePassword(input: {
  currentPassword: string;
  newPassword: string;
}): Promise<void> {
  const response = await request('/api/auth/password', {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
  if (!response.ok) throw await readError(response, 'Could not change your password');
}

export async function updateAvatar(avatarDataUrl: string | null): Promise<AuthUser> {
  const response = await request('/api/auth/avatar', {
    method: 'PUT',
    body: JSON.stringify({ avatarDataUrl }),
  });
  return readUser(response, 'Could not update your avatar');
}

export async function deleteAccount(): Promise<void> {
  const response = await request('/api/auth/me', { method: 'DELETE' });
  if (!response.ok) throw await readError(response, 'Could not delete your account');
}
