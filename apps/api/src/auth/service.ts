import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { Request } from 'express';
import {
  sendEmailChangeConfirmationEmail,
  sendEmailChangeNoticeEmail,
  sendPasswordResetEmail,
  sendVerificationEmail,
} from './email.ts';
import { consumeRateLimit } from './rateLimit.ts';
import { createAuthStore } from './store.ts';
import { DuplicateEmailError, type AuthUser } from './types.ts';

const SALT_ROUNDS = 10;
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const EMAIL_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
const EMAIL_TOKEN_TTL_HOURS = 24;
const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;
const PASSWORD_RESET_TTL_MINUTES = 60;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type EmailOperation =
  | 'find_user_by_email'
  | 'invalidate_previous_password_reset_tokens'
  | 'create_password_reset_token'
  | 'send_password_reset_email'
  | 'create_user'
  | 'create_email_verification_token'
  | 'send_verification_email'
  | 'resend_verification_email'
  | 'create_email_change_token'
  | 'send_email_change_confirmation'
  | 'send_email_change_notice';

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

export class EmailNotVerifiedError extends Error {
  readonly status = 403;
  readonly code = 'EMAIL_NOT_VERIFIED';

  constructor() {
    super('Please confirm your email before signing in.');
    this.name = 'EmailNotVerifiedError';
  }
}

export class ConfigurationError extends Error {
  readonly status = 503;

  constructor(message: string) {
    super(message);
    this.name = 'ConfigurationError';
  }
}

export interface RegistrationInput {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
}

export interface RegistrationResult {
  user: AuthUser;
  message: string;
}

export interface AuthResult {
  user: AuthUser;
  sessionToken: string;
}

export const SESSION_MAX_AGE_MS = SESSION_TTL_MS;

const VERIFICATION_REQUIRED_MESSAGE =
  'Account created. Check your email to confirm your address before signing in.';
const RESEND_MESSAGE =
  'If an account exists for that email and needs confirmation, a new verification link has been sent.';
const RESET_MESSAGE =
  'If an account exists for that email, a password reset link has been sent.';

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

function readToken(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new ValidationError(`${field} is required`);
  }
  const token = value.trim();
  if (token.length < 20 || token.length > 300) {
    throw new ValidationError(`${field} is invalid`);
  }
  return token;
}

function sanitizeDiagnosticText(value: string): string {
  return value
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[redacted-email]')
    .replace(/https?:\/\/[^\s)'"`]+/gi, '[redacted-url]')
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [redacted]')
    .replace(/\bapi-key["'':=\s]+[A-Za-z0-9._~+/=-]+/gi, 'api-key=[redacted]')
    .replace(/\b(token_hash|password_hash|password|resetUrl|verifyUrl|confirmUrl|sessionToken)=([^\s,;]+)/gi, '$1=[redacted]');
}

function logEmailFailure(
  label: string,
  operation: EmailOperation,
  error: unknown,
): void {
  const errorName = error instanceof Error && error.name ? error.name : 'Error';
  const message = sanitizeDiagnosticText(error instanceof Error ? error.message : String(error));
  const stack =
    error instanceof Error && typeof error.stack === 'string'
      ? sanitizeDiagnosticText(error.stack)
      : undefined;

  console.error(label, {
    operation,
    errorName,
    message,
    ...(stack ? { stack } : {}),
  });
}

async function runPasswordResetRequestOperation<T>(
  operation: EmailOperation,
  action: () => Promise<T>,
): Promise<T> {
  try {
    return await action();
  } catch (error) {
    logEmailFailure('[auth] Password reset request failed', operation, error);
    throw error;
  }
}

function frontendBaseUrl(): string {
  const configured =
    (typeof process.env.FRONTEND_URL === 'string' ? process.env.FRONTEND_URL : '') ||
    (typeof process.env.APP_ORIGIN === 'string' ? process.env.APP_ORIGIN.split(',')[0] ?? '' : '');
  const first = configured.trim();

  if (first) {
    let origin: URL;
    try {
      origin = new URL(first.includes(',') ? first.split(',')[0].trim() : first);
    } catch {
      throw new ConfigurationError(
        'Email links are not configured: FRONTEND_URL must be a valid absolute URL (for example https://your-frontend.example).',
      );
    }
    if (origin.protocol !== 'http:' && origin.protocol !== 'https:') {
      throw new ConfigurationError(
        'Email links are not configured: FRONTEND_URL must start with http:// or https://.',
      );
    }
    return origin.origin;
  }

  if (process.env.NODE_ENV === 'production') {
    throw new ConfigurationError(
      'Email links are not configured: set FRONTEND_URL to the deployed MovieNote frontend URL.',
    );
  }

  const port = process.env.WEB_PORT ?? '5173';
  return `http://localhost:${port}`;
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

function newEmailToken(): string {
  return randomBytes(32).toString('base64url');
}

function hashEmailToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export const authService = {
  async register(input: unknown, request: Request): Promise<RegistrationResult> {
    if (!isRecord(input)) throw new ValidationError('Registration details are required');

    const firstName = readName(input.firstName, 'First Name');
    const lastName = readName(input.lastName, 'Last Name');
    const email = readEmail(input.email);
    const password = readPassword(input.password);
    consumeRateLimit('register', request, email);
    const store = createAuthStore();

    if (await store.findUserByEmail(email)) throw new DuplicateEmailError();

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    const user = await store.createUser({ firstName, lastName, email, passwordHash });

    const verificationToken = newEmailToken();
    await store.invalidateEmailVerificationTokensForUser(user.id);
    await store.createEmailVerificationToken(
      user.id,
      hashEmailToken(verificationToken),
      new Date(Date.now() + EMAIL_TOKEN_TTL_MS),
    );
    // Keep the account even if delivery fails; the user can use Resend email.
    try {
      const verifyUrl = new URL('/verify-email', frontendBaseUrl());
      verifyUrl.searchParams.set('token', verificationToken);
      await sendVerificationEmail({
        to: user.email,
        verifyUrl: verifyUrl.toString(),
        expiresInHours: EMAIL_TOKEN_TTL_HOURS,
      });
    } catch (error) {
      logEmailFailure('[auth] Registration email failed', 'send_verification_email', error);
    }

    return { user, message: VERIFICATION_REQUIRED_MESSAGE };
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
    if (!storedUser.emailVerified) throw new EmailNotVerifiedError();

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

  async confirmEmailVerification(input: unknown): Promise<void> {
    if (!isRecord(input)) throw new ValidationError('Confirmation details are required');
    const token = readToken(input.token, 'Confirmation token');
    const store = createAuthStore();
    const consumed = await store.consumeEmailVerificationToken(hashEmailToken(token));
    if (!consumed) {
      throw new ValidationError('This confirmation link is invalid or has expired');
    }
    const user = await store.markEmailVerified(consumed.userId);
    if (!user) throw new ValidationError('This confirmation link is invalid or has expired');
    await store.invalidateEmailVerificationTokensForUser(consumed.userId);
  },

  async resendEmailVerification(input: unknown, request: Request): Promise<string> {
    if (!isRecord(input)) throw new ValidationError('Email is required');
    const email = readEmail(input.email);
    consumeRateLimit('resend-verification', request, email);

    try {
      const verifyUrlBase = frontendBaseUrl();
      const store = createAuthStore();
      const user = await store.findUserByEmail(email);
      if (!user || user.emailVerified) return RESEND_MESSAGE;

      const token = newEmailToken();
      await store.invalidateEmailVerificationTokensForUser(user.id);
      await store.createEmailVerificationToken(
        user.id,
        hashEmailToken(token),
        new Date(Date.now() + EMAIL_TOKEN_TTL_MS),
      );
      const verifyUrl = new URL('/verify-email', verifyUrlBase);
      verifyUrl.searchParams.set('token', token);
      await sendVerificationEmail({
        to: user.email,
        verifyUrl: verifyUrl.toString(),
        expiresInHours: EMAIL_TOKEN_TTL_HOURS,
      });
    } catch (error) {
      if (error instanceof ConfigurationError) throw error;
      logEmailFailure('[auth] Verification resend failed', 'resend_verification_email', error);
    }
    return RESEND_MESSAGE;
  },

  async requestEmailChange(
    userId: number,
    input: unknown,
    request: Request,
  ): Promise<string> {
    if (!isRecord(input)) throw new ValidationError('Email and current password are required');
    const newEmail = readEmail(input.email);
    const password = readPassword(input.password, 'Current password');
    consumeRateLimit('email-change', request, newEmail);

    const store = createAuthStore();
    const user = await store.findUserById(userId);
    if (!user) throw new InvalidCredentialsError();
    const storedUser = await store.findUserByEmail(user.email);
    if (!storedUser || !(await bcrypt.compare(password, storedUser.passwordHash))) {
      throw new ValidationError('Current password is incorrect');
    }
    if (newEmail === user.email) {
      throw new ValidationError('This is already your email address');
    }
    if (await store.findUserByEmail(newEmail)) throw new DuplicateEmailError();

    const token = newEmailToken();
    await store.invalidateEmailChangeTokensForUser(user.id);
    await store.createEmailChangeToken(
      user.id,
      newEmail,
      hashEmailToken(token),
      new Date(Date.now() + EMAIL_TOKEN_TTL_MS),
    );

    // Keep the current email intact until the new address is confirmed.
    try {
      const confirmUrl = new URL('/confirm-email-change', frontendBaseUrl());
      confirmUrl.searchParams.set('token', token);
      await sendEmailChangeConfirmationEmail({
        to: newEmail,
        confirmUrl: confirmUrl.toString(),
        expiresInHours: EMAIL_TOKEN_TTL_HOURS,
      });
      await sendEmailChangeNoticeEmail({ to: user.email, newEmail });
    } catch (error) {
      if (error instanceof ConfigurationError) throw error;
      logEmailFailure('[auth] Email change request failed', 'send_email_change_confirmation', error);
    }

    return `We sent a confirmation link to ${newEmail}. Your current email stays active until you confirm.`;
  },

  async confirmEmailChange(input: unknown): Promise<void> {
    if (!isRecord(input)) throw new ValidationError('Confirmation details are required');
    const token = readToken(input.token, 'Confirmation token');
    const store = createAuthStore();
    const consumed = await store.consumeEmailChangeToken(hashEmailToken(token));
    if (!consumed) {
      throw new ValidationError('This confirmation link is invalid or has expired');
    }
    const user = await store.confirmEmailChange(consumed.userId, consumed.newEmail);
    if (!user) throw new ValidationError('This confirmation link is invalid or has expired');
    await store.invalidateEmailChangeTokensForUser(consumed.userId);
  },

  async requestPasswordReset(input: unknown, request: Request): Promise<string> {
    if (!isRecord(input)) throw new ValidationError('Email is required');
    const email = readEmail(input.email);
    consumeRateLimit('password-reset', request, email);

    try {
      const resetBaseUrl = frontendBaseUrl();
      const store = createAuthStore();
      const user = await runPasswordResetRequestOperation('find_user_by_email', () =>
        store.findUserByEmail(email),
      );

      if (!user) return RESET_MESSAGE;

      const token = newEmailToken();
      const tokenHash = hashEmailToken(token);
      const expiresAt = new Date(Date.now() + PASSWORD_RESET_TTL_MS);
      await runPasswordResetRequestOperation('invalidate_previous_password_reset_tokens', () =>
        store.invalidatePasswordResetTokensForUser(user.id),
      );
      await runPasswordResetRequestOperation('create_password_reset_token', () =>
        store.createPasswordResetToken(user.id, tokenHash, expiresAt),
      );

      const resetUrl = new URL('/reset-password', resetBaseUrl);
      resetUrl.searchParams.set('token', token);
      await runPasswordResetRequestOperation('send_password_reset_email', () =>
        sendPasswordResetEmail({
          to: user.email,
          resetUrl: resetUrl.toString(),
          expiresInMinutes: PASSWORD_RESET_TTL_MINUTES,
        }),
      );
    } catch (error) {
      if (error instanceof ConfigurationError || error instanceof ValidationError) throw error;
      logEmailFailure('[auth] Password reset request failed', 'send_password_reset_email', error);
    }
    return RESET_MESSAGE;
  },

  async resetPassword(input: unknown): Promise<void> {
    if (!isRecord(input)) throw new ValidationError('Reset details are required');
    const token = readToken(input.token, 'Reset token');
    const newPassword = readPassword(input.newPassword, 'New password');
    const store = createAuthStore();
    const consumed = await store.consumePasswordResetToken(hashEmailToken(token));
    if (!consumed) {
      throw new ValidationError('This reset link is invalid or has expired');
    }

    const passwordHash = await bcrypt.hash(newPassword, SALT_ROUNDS);
    const updated = await store.updatePasswordHash(consumed.userId, passwordHash);
    if (!updated) {
      throw new ValidationError('This reset link is invalid or has expired');
    }
    await store.deleteSessionsForUser(consumed.userId);
    await store.invalidatePasswordResetTokensForUser(consumed.userId);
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
