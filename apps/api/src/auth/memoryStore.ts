import { DuplicateEmailError, type AuthStore, type AuthUser, type StoredUser } from './types.ts';

interface StoredSession {
  userId: number;
  expiresAt: Date;
}

interface StoredResetToken {
  userId: number;
  expiresAt: Date;
  usedAt: Date | null;
}

// Used only when AUTH_STORE=memory in local automated tests. Passwords are
// still stored as bcrypt hashes, never as plain text.
export class MemoryAuthStore implements AuthStore {
  private readonly users = new Map<number, StoredUser>();
  private readonly usersByEmail = new Map<string, StoredUser>();
  private readonly sessions = new Map<string, StoredSession>();
  private readonly resetTokens = new Map<string, StoredResetToken>();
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
      avatarDataUrl: null,
      passwordHash: input.passwordHash,
    };
    this.users.set(user.id, user);
    this.usersByEmail.set(user.email, user);
    return {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      avatarDataUrl: user.avatarDataUrl,
    };
  }

  async findUserByEmail(email: string): Promise<StoredUser | null> {
    return this.usersByEmail.get(email) ?? null;
  }

  async findUserById(id: number): Promise<AuthUser | null> {
    const user = this.users.get(id);
    if (!user) return null;
    return {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      avatarDataUrl: user.avatarDataUrl,
    };
  }

  async updateProfile(
    userId: number,
    input: { firstName: string; lastName: string },
  ): Promise<AuthUser | null> {
    const user = this.users.get(userId);
    if (!user) return null;
    user.firstName = input.firstName;
    user.lastName = input.lastName;
    this.usersByEmail.set(user.email, user);
    return this.findUserById(userId);
  }

  async updateEmail(userId: number, email: string): Promise<AuthUser | null> {
    const user = this.users.get(userId);
    if (!user) return null;
    const existing = this.usersByEmail.get(email);
    if (existing && existing.id !== userId) throw new DuplicateEmailError();
    this.usersByEmail.delete(user.email);
    user.email = email;
    this.usersByEmail.set(email, user);
    return this.findUserById(userId);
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
    return this.findUserById(userId);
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
    return this.findUserById(session.userId);
  }

  async deleteSession(tokenHash: string): Promise<void> {
    this.sessions.delete(tokenHash);
  }

  async createPasswordResetToken(userId: number, tokenHash: string, expiresAt: Date): Promise<void> {
    this.resetTokens.set(tokenHash, { userId, expiresAt, usedAt: null });
  }

  async consumePasswordResetToken(tokenHash: string): Promise<{ userId: number } | null> {
    const token = this.resetTokens.get(tokenHash);
    if (!token) return null;
    if (token.usedAt !== null) return null;
    if (token.expiresAt.getTime() <= Date.now()) return null;
    token.usedAt = new Date();
    return { userId: token.userId };
  }

  async invalidatePasswordResetTokensForUser(userId: number): Promise<void> {
    for (const token of this.resetTokens.values()) {
      if (token.userId === userId && token.usedAt === null) {
        token.usedAt = new Date();
      }
    }
  }
}
