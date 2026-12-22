export interface AuthUser {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  emailVerified: boolean;
  avatarDataUrl: string | null;
}

export interface StoredUser extends AuthUser {
  passwordHash: string;
}

export class DuplicateEmailError extends Error {
  constructor() {
    super('An account with this email already exists');
    this.name = 'DuplicateEmailError';
  }
}

export interface TokenConsumerResult {
  userId: number;
}

export interface EmailChangeConsumerResult extends TokenConsumerResult {
  newEmail: string;
}

export interface AuthStore {
  createUser(input: {
    firstName: string;
    lastName: string;
    email: string;
    passwordHash: string;
  }): Promise<AuthUser>;
  findUserByEmail(email: string): Promise<StoredUser | null>;
  findUserById(id: number): Promise<AuthUser | null>;
  updateProfile(
    userId: number,
    input: { firstName: string; lastName: string },
  ): Promise<AuthUser | null>;
  confirmEmailChange(userId: number, newEmail: string): Promise<AuthUser | null>;
  markEmailVerified(userId: number): Promise<AuthUser | null>;
  updatePasswordHash(userId: number, passwordHash: string): Promise<boolean>;
  updateAvatar(userId: number, avatarDataUrl: string | null): Promise<AuthUser | null>;
  deleteUser(userId: number): Promise<boolean>;
  createSession(userId: number, tokenHash: string, expiresAt: Date): Promise<void>;
  findSessionUser(tokenHash: string): Promise<AuthUser | null>;
  deleteSession(tokenHash: string): Promise<void>;
  deleteSessionsForUser(userId: number): Promise<void>;
  createPasswordResetToken(userId: number, tokenHash: string, expiresAt: Date): Promise<void>;
  consumePasswordResetToken(tokenHash: string): Promise<TokenConsumerResult | null>;
  invalidatePasswordResetTokensForUser(userId: number): Promise<void>;
  createEmailVerificationToken(userId: number, tokenHash: string, expiresAt: Date): Promise<void>;
  consumeEmailVerificationToken(tokenHash: string): Promise<TokenConsumerResult | null>;
  invalidateEmailVerificationTokensForUser(userId: number): Promise<void>;
  createEmailChangeToken(
    userId: number,
    newEmail: string,
    tokenHash: string,
    expiresAt: Date,
  ): Promise<void>;
  consumeEmailChangeToken(tokenHash: string): Promise<EmailChangeConsumerResult | null>;
  invalidateEmailChangeTokensForUser(userId: number): Promise<void>;
}
