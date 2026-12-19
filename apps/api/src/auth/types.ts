export interface AuthUser {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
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

export interface PasswordResetTokenRecord {
  userId: number;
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
  updateEmail(userId: number, email: string): Promise<AuthUser | null>;
  updatePasswordHash(userId: number, passwordHash: string): Promise<boolean>;
  updateAvatar(userId: number, avatarDataUrl: string | null): Promise<AuthUser | null>;
  deleteUser(userId: number): Promise<boolean>;
  createSession(userId: number, tokenHash: string, expiresAt: Date): Promise<void>;
  findSessionUser(tokenHash: string): Promise<AuthUser | null>;
  deleteSession(tokenHash: string): Promise<void>;
  createPasswordResetToken(userId: number, tokenHash: string, expiresAt: Date): Promise<void>;
  consumePasswordResetToken(tokenHash: string): Promise<PasswordResetTokenRecord | null>;
  invalidatePasswordResetTokensForUser(userId: number): Promise<void>;
}
