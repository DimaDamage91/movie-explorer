import {
  DuplicateEmailError,
  type AuthStore,
  type AuthUser,
  type EmailChangeConsumerResult,
  type StoredUser,
  type TokenConsumerResult,
} from '../types.ts';

interface StoredSession {
  userId: number;
  expiresAt: Date;
}

interface StoredToken {
  userId: number;
  expiresAt: Date;
  usedAt: Date | null;
}

interface StoredEmailChangeToken extends StoredToken {
  newEmail: string;
}

// Used only when AUTH_STORE=memory in local automated tests. Passwords are
// still stored as bcrypt hashes, never as plain text.
export class MemoryAuthStore implements AuthStore {
  private readonly users = new Map<number, StoredUser>();
  private readonly usersByEmail = new Map<string, StoredUser>();
  private readonly sessions = new Map<string, StoredSession>();
  private readonly passwordResetTokens = new Map<string, StoredToken>();
  private readonly emailVerificationTokens = new Map<string, StoredToken>();
  private readonly emailChangeTokens = new Map<string, StoredEmailChangeToken>();
  private nextId = 1;

  async createUser(input: {
    firstName: string;
    lastName: string;
    email: string;
    passwordHash: string;
  }): Promise<AuthUser> {
    if (this.usersByEmail.has(input.email)) throw new DuplicateEmailError();

    const user: StoredUser = {
      id: this.nextId++,
      firstName: input.firstName,
      lastName: input.lastName,
      email: input.email,
      emailVerified: false,
      avatarDataUrl: null,
      passwordHash: input.passwordHash,
    };
    this.users.set(user.id, user);
    this.usersByEmail.set(user.email, user);
    return this.toAuthUser(user);
  }

  private toAuthUser(user: StoredUser): AuthUser {
    return {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      emailVerified: user.emailVerified,
      avatarDataUrl: user.avatarDataUrl,
    };
  }

  async findUserByEmail(email: string): Promise<StoredUser | null> {
    return this.usersByEmail.get(email) ?? null;
  }

  async findUserById(id: number): Promise<AuthUser | null> {
    const user = this.users.get(id);
    return user ? this.toAuthUser(user) : null;
  }

  async updateProfile(
    userId: number,
    input: { firstName: string; lastName: string },
  ): Promise<AuthUser | null> {
    const user = this.users.get(userId);
    if (!user) return null;
    user.firstName = input.firstName;
    user.lastName = input.lastName;
    return this.toAuthUser(user);
  }

  async confirmEmailChange(userId: number, newEmail: string): Promise<AuthUser | null> {
    const user = this.users.get(userId);
    if (!user) return null;
    const existing = this.usersByEmail.get(newEmail);
    if (existing && existing.id !== userId) throw new DuplicateEmailError();
    this.usersByEmail.delete(user.email);
    user.email = newEmail;
    user.emailVerified = true;
    this.usersByEmail.set(newEmail, user);
    return this.toAuthUser(user);
  }

  async markEmailVerified(userId: number): Promise<AuthUser | null> {
    const user = this.users.get(userId);
    if (!user) return null;
    user.emailVerified = true;
    return this.toAuthUser(user);
  }

  async updatePasswordHash(userId: number, passwordHash: string): Promise<boolean> {
    const user = this.users.get(userId);
    if (!user) return false;
    user.passwordHash = passwordHash;
    return true;
  }

  async updateAvatar(userId: number, avatarDataUrl: string | null): Promise<AuthUser | null> {
    const user = this.users.get(userId);
    if (!user) return null;
    user.avatarDataUrl = avatarDataUrl;
    return this.toAuthUser(user);
  }

  async deleteUser(userId: number): Promise<boolean> {
    const user = this.users.get(userId);
    if (!user) return false;
    this.users.delete(userId);
    this.usersByEmail.delete(user.email);
    for (const [token, session] of this.sessions) {
      if (session.userId === userId) this.sessions.delete(token);
    }
    return true;
  }

  async createSession(userId: number, tokenHash: string, expiresAt: Date): Promise<void> {
    this.sessions.set(tokenHash, { userId, expiresAt });
  }

  async findSessionUser(tokenHash: string): Promise<AuthUser | null> {
    const session = this.sessions.get(tokenHash);
    if (!session || session.expiresAt.getTime() <= Date.now()) return null;
    const user = this.users.get(session.userId);
    return user ? this.toAuthUser(user) : null;
  }

  async deleteSession(tokenHash: string): Promise<void> {
    this.sessions.delete(tokenHash);
  }

  async deleteSessionsForUser(userId: number): Promise<void> {
    for (const [tokenHash, session] of this.sessions) {
      if (session.userId === userId) this.sessions.delete(tokenHash);
    }
  }

  async createPasswordResetToken(userId: number, tokenHash: string, expiresAt: Date): Promise<void> {
    this.passwordResetTokens.set(tokenHash, { userId, expiresAt, usedAt: null });
  }

  async consumePasswordResetToken(tokenHash: string): Promise<TokenConsumerResult | null> {
    return this.consumeToken(this.passwordResetTokens, tokenHash);
  }

  async invalidatePasswordResetTokensForUser(userId: number): Promise<void> {
    this.invalidateTokensForUser(this.passwordResetTokens, userId);
  }

  async createEmailVerificationToken(
    userId: number,
    tokenHash: string,
    expiresAt: Date,
  ): Promise<void> {
    this.emailVerificationTokens.set(tokenHash, { userId, expiresAt, usedAt: null });
  }

  async consumeEmailVerificationToken(tokenHash: string): Promise<TokenConsumerResult | null> {
    return this.consumeToken(this.emailVerificationTokens, tokenHash);
  }

  async invalidateEmailVerificationTokensForUser(userId: number): Promise<void> {
    this.invalidateTokensForUser(this.emailVerificationTokens, userId);
  }

  async createEmailChangeToken(
    userId: number,
    newEmail: string,
    tokenHash: string,
    expiresAt: Date,
  ): Promise<void> {
    this.emailChangeTokens.set(tokenHash, { userId, newEmail, expiresAt, usedAt: null });
  }

  async consumeEmailChangeToken(tokenHash: string): Promise<EmailChangeConsumerResult | null> {
    const token = this.emailChangeTokens.get(tokenHash);
    if (!token || token.usedAt !== null || token.expiresAt.getTime() <= Date.now()) return null;
    token.usedAt = new Date();
    return { userId: token.userId, newEmail: token.newEmail };
  }

  async invalidateEmailChangeTokensForUser(userId: number): Promise<void> {
    this.invalidateTokensForUser(this.emailChangeTokens, userId);
  }

  private consumeToken(
    tokens: Map<string, StoredToken>,
    tokenHash: string,
  ): TokenConsumerResult | null {
    const token = tokens.get(tokenHash);
    if (!token || token.usedAt !== null || token.expiresAt.getTime() <= Date.now()) return null;
    token.usedAt = new Date();
    return { userId: token.userId };
  }

  private invalidateTokensForUser(tokens: Map<string, StoredToken>, userId: number): void {
    for (const token of tokens.values()) {
      if (token.userId === userId && token.usedAt === null) {
        token.usedAt = new Date();
      }
    }
  }
}
