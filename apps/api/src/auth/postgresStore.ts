import type { QueryResultRow } from 'pg';
import { query } from '../db.ts';
import { DuplicateEmailError, type AuthStore, type AuthUser, type StoredUser } from './types.ts';

interface UserRow extends QueryResultRow {
  id: string | number;
  first_name: string;
  last_name: string;
  email: string;
  password_hash: string;
  avatar_data_url: string | null;
}

function toAuthUser(row: UserRow): AuthUser {
  return {
    id: Number(row.id),
    firstName: row.first_name,
    lastName: row.last_name,
    email: row.email,
    avatarDataUrl: row.avatar_data_url ?? null,
  };
}

function toStoredUser(row: UserRow): StoredUser {
  return { ...toAuthUser(row), passwordHash: row.password_hash };
}

export class PostgresAuthStore implements AuthStore {
  async createUser(input: {
    firstName: string;
    lastName: string;
    email: string;
    passwordHash: string;
  }): Promise<AuthUser> {
    try {
      const result = await query<UserRow>(
        `INSERT INTO users (first_name, last_name, email, password_hash)
         VALUES ($1, $2, $3, $4)
         RETURNING id, first_name, last_name, email, password_hash, avatar_data_url`,
        [input.firstName, input.lastName, input.email, input.passwordHash],
      );
      return toAuthUser(result.rows[0]);
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === '23505') {
        throw new DuplicateEmailError();
      }
      throw error;
    }
  }

  async findUserByEmail(email: string): Promise<StoredUser | null> {
    const result = await query<UserRow>(
      `SELECT id, first_name, last_name, email, password_hash, avatar_data_url
       FROM users WHERE email = $1`,
      [email],
    );
    const row = result.rows[0];
    return row ? toStoredUser(row) : null;
  }

  async findUserById(id: number): Promise<AuthUser | null> {
    const result = await query<UserRow>(
      `SELECT id, first_name, last_name, email, password_hash, avatar_data_url
       FROM users WHERE id = $1`,
      [id],
    );
    const row = result.rows[0];
    return row ? toAuthUser(row) : null;
  }

  async updateProfile(
    userId: number,
    input: { firstName: string; lastName: string },
  ): Promise<AuthUser | null> {
    const result = await query<UserRow>(
      `UPDATE users SET first_name = $2, last_name = $3
       WHERE id = $1
       RETURNING id, first_name, last_name, email, password_hash, avatar_data_url`,
      [userId, input.firstName, input.lastName],
    );
    const row = result.rows[0];
    return row ? toAuthUser(row) : null;
  }

  async updateEmail(userId: number, email: string): Promise<AuthUser | null> {
    try {
      const result = await query<UserRow>(
        `UPDATE users SET email = $2
         WHERE id = $1
         RETURNING id, first_name, last_name, email, password_hash, avatar_data_url`,
        [userId, email],
      );
      const row = result.rows[0];
      return row ? toAuthUser(row) : null;
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === '23505') {
        throw new DuplicateEmailError();
      }
      throw error;
    }
  }

  async updatePasswordHash(userId: number, passwordHash: string): Promise<boolean> {
    const result = await query(`UPDATE users SET password_hash = $2 WHERE id = $1`, [
      userId,
      passwordHash,
    ]);
    return (result.rowCount ?? 0) > 0;
  }

  async updateAvatar(userId: number, avatarDataUrl: string | null): Promise<AuthUser | null> {
    const result = await query<UserRow>(
      `UPDATE users SET avatar_data_url = $2
       WHERE id = $1
       RETURNING id, first_name, last_name, email, password_hash, avatar_data_url`,
      [userId, avatarDataUrl],
    );
    const row = result.rows[0];
    return row ? toAuthUser(row) : null;
  }

  async deleteUser(userId: number): Promise<boolean> {
    const result = await query(`DELETE FROM users WHERE id = $1`, [userId]);
    return (result.rowCount ?? 0) > 0;
  }

  async createSession(userId: number, tokenHash: string, expiresAt: Date): Promise<void> {
    await query(
      `INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)`,
      [tokenHash, userId, expiresAt],
    );
  }

  async findSessionUser(tokenHash: string): Promise<AuthUser | null> {
    const result = await query<UserRow>(
      `SELECT u.id, u.first_name, u.last_name, u.email, u.password_hash, u.avatar_data_url
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = $1 AND s.expires_at > CURRENT_TIMESTAMP`,
      [tokenHash],
    );
    const row = result.rows[0];
    return row ? toAuthUser(row) : null;
  }

  async deleteSession(tokenHash: string): Promise<void> {
    await query(`DELETE FROM sessions WHERE token_hash = $1`, [tokenHash]);
  }

  async createPasswordResetToken(userId: number, tokenHash: string, expiresAt: Date): Promise<void> {
    await query(
      `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
       VALUES ($1, $2, $3)`,
      [userId, tokenHash, expiresAt],
    );
  }

  async consumePasswordResetToken(tokenHash: string): Promise<{ userId: number } | null> {
    const result = await query<{ user_id: string | number }>(
      `UPDATE password_reset_tokens
       SET used_at = CURRENT_TIMESTAMP
       WHERE token_hash = $1
         AND used_at IS NULL
         AND expires_at > CURRENT_TIMESTAMP
       RETURNING user_id`,
      [tokenHash],
    );
    const row = result.rows[0];
    return row ? { userId: Number(row.user_id) } : null;
  }

  async invalidatePasswordResetTokensForUser(userId: number): Promise<void> {
    await query(
      `UPDATE password_reset_tokens
       SET used_at = CURRENT_TIMESTAMP
       WHERE user_id = $1 AND used_at IS NULL`,
      [userId],
    );
  }
}
