import { DuplicateEmailError, type AuthStore, type AuthUser, type StoredUser } from './types.ts';

interface StoredSession {
  userId: number;
  expiresAt: Date;
}

// Used only when AUTH_STORE=memory in local automated tests. Passwords are
// still stored as bcrypt hashes, never as plain text.
export class MemoryAuthStore implements AuthStore {
  private readonly users = new Map<number, StoredUser>();
  private readonly usersByEmail = new Map<string, StoredUser>();
  private readonly sessions = new Map<string, StoredSession>();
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
      passwordHash: input.passwordHash,
    };
    this.users.set(user.id, user);
    this.usersByEmail.set(user.email, user);
    return {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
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
    };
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
}
