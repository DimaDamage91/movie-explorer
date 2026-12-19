import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { createAuthStore } from './store.ts';
import { DuplicateEmailError, type AuthUser } from './types.ts';

const SALT_ROUNDS = 10;
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class ValidationError extends Error {
  readonly status = 400;

  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

export class InvalidCredentialsError extends Error {
  readonly status = 401;

  constructor() {
    super('Email or password is incorrect');
    this.name = 'InvalidCredentialsError';
  }
}

export interface RegistrationInput {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
}

export interface AuthResult {
  user: AuthUser;
  sessionToken: string;
}

export const SESSION_MAX_AGE_MS = SESSION_TTL_MS;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readName(value: unknown, field: string): string {
  if (typeof value !== 'string') throw new ValidationError(`${field} is required`);
  const trimmed = value.trim();
  if (trimmed === '' || trimmed.length > 80) {
    throw new ValidationError(`${field} must be between 1 and 80 characters`);
  }
  return trimmed;
}

function readEmail(value: unknown): string {
  if (typeof value !== 'string') throw new ValidationError('Email is required');
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
    throw new ValidationError('Enter a valid email address');
  }
  return email;
}

function readPassword(value: unknown, field = 'Password'): string {
  if (typeof value !== 'string') throw new ValidationError(`${field} is required`);
  if (value.length < 8 || value.length > 128) {
    throw new ValidationError(`${field} must be between 8 and 128 characters`);
  }
  // bcrypt only uses the first 72 bytes; reject longer values explicitly.
  if (Buffer.byteLength(value, 'utf8') > 72) {
    throw new ValidationError(`${field} must not exceed 72 bytes`);
  }
  return value;
}

function readAvatarDataUrl(value: unknown): string | null {
  if (value === null) return null;
  if (typeof value !== 'string') throw new ValidationError('Avatar image is required');
  if (!value.startsWith('data:image/')) {
    throw new ValidationError('Avatar must be an image file');
  }
  // Data URL of a 2 MB image is ~2.7M chars; keep a hard cap.
  if (value.length > 3_000_000) {
    throw new ValidationError('Avatar image is too large. Please use an image up to 2 MB.');
  }
  return value;
}

function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function newSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

export const authService = {
  async register(input: unknown): Promise<AuthResult> {
    if (!isRecord(input)) throw new ValidationError('Registration details are required');

    const firstName = readName(input.firstName, 'First Name');
    const lastName = readName(input.lastName, 'Last Name');
    const email = readEmail(input.email);
    const password = readPassword(input.password);
    const store = createAuthStore();

    if (await store.findUserByEmail(email)) throw new DuplicateEmailError();

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    const user = await store.createUser({ firstName, lastName, email, passwordHash });
    const sessionToken = newSessionToken();
    await store.createSession(
      user.id,
      hashSessionToken(sessionToken),
      new Date(Date.now() + SESSION_TTL_MS),
    );

    return { user, sessionToken };
  },

  async login(input: unknown): Promise<AuthResult> {
    if (!isRecord(input)) throw new ValidationError('Email and password are required');

    const email = readEmail(input.email);
    const password = readPassword(input.password);
    const store = createAuthStore();
    const storedUser = await store.findUserByEmail(email);

    if (!storedUser || !(await bcrypt.compare(password, storedUser.passwordHash))) {
      throw new InvalidCredentialsError();
    }

    const sessionToken = newSessionToken();
    await store.createSession(
      storedUser.id,
      hashSessionToken(sessionToken),
      new Date(Date.now() + SESSION_TTL_MS),
    );

    const user = await store.findUserById(storedUser.id);
    if (!user) throw new InvalidCredentialsError();
    return { user, sessionToken };
  },

  async sessionUser(sessionToken: string | null): Promise<AuthUser | null> {
    if (!sessionToken) return null;
    return createAuthStore().findSessionUser(hashSessionToken(sessionToken));
  },

  async updateProfile(userId: number, input: unknown): Promise<AuthUser> {
    if (!isRecord(input)) throw new ValidationError('Profile details are required');
    const firstName = readName(input.firstName, 'First Name');
    const lastName = readName(input.lastName, 'Last Name');
    const user = await createAuthStore().updateProfile(userId, { firstName, lastName });
    if (!user) throw new InvalidCredentialsError();
    return user;
  },

  async updateEmail(userId: number, input: unknown): Promise<AuthUser> {
    if (!isRecord(input)) throw new ValidationError('Email is required');
    const email = readEmail(input.email);
    const user = await createAuthStore().updateEmail(userId, email);
    if (!user) throw new InvalidCredentialsError();
    return user;
  },

  async changePassword(userId: number, input: unknown): Promise<void> {
    if (!isRecord(input)) throw new ValidationError('Password details are required');
    const currentPassword = readPassword(input.currentPassword, 'Current password');
    const newPassword = readPassword(input.newPassword, 'New password');
    const store = createAuthStore();
    const current = await store.findUserById(userId);
    if (!current) throw new InvalidCredentialsError();
    const stored = await store.findUserByEmail(current.email);
    if (!stored || !(await bcrypt.compare(currentPassword, stored.passwordHash))) {
      throw new ValidationError('Current password is incorrect');
    }
    const passwordHash = await bcrypt.hash(newPassword, SALT_ROUNDS);
    await store.updatePasswordHash(userId, passwordHash);
  },

  async updateAvatar(userId: number, input: unknown): Promise<AuthUser> {
    if (!isRecord(input)) throw new ValidationError('Avatar image is required');
    const avatarDataUrl = readAvatarDataUrl(input.avatarDataUrl);
    const user = await createAuthStore().updateAvatar(userId, avatarDataUrl);
    if (!user) throw new InvalidCredentialsError();
    return user;
  },

  async deleteAccount(userId: number, sessionToken: string | null): Promise<void> {
    const store = createAuthStore();
    await store.deleteUser(userId);
    if (sessionToken) await store.deleteSession(hashSessionToken(sessionToken));
  },

  async logout(sessionToken: string | null): Promise<void> {
    if (!sessionToken) return;
    await createAuthStore().deleteSession(hashSessionToken(sessionToken));
  },
};

export { DuplicateEmailError };
