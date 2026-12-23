import type { QueryResultRow } from 'pg';
import { query } from '../../../db/pool.ts';
import {
  DuplicateEmailError,
  type AuthStore,
  type AuthUser,
  type EmailChangeConsumerResult,
  type StoredUser,
  type TokenConsumerResult,
} from '../types.ts';

interface UserRow extends QueryResultRow {
  id: string | number;
  first_name: string;
  last_name: string;
  email: string;
  password_hash: string;
  email_verified_at: Date | string | null;
  avatar_data_url: string | null;
}

const USER_COLUMNS = `id, first_name, last_name, email, password_hash, email_verified_at, avatar_data_url`;

function toAuthUser(row: UserRow): AuthUser {
  return {
    id: Number(row.id),
    firstName: row.first_name,
    lastName: row.last_name,
    email: row.email,
    emailVerified: row.email_verified_at !== null,
    avatarDataUrl: row.avatar_data_url ?? null,
  };
}

function toStoredUser(row: UserRow): StoredUser {
  return { ...toAuthUser(row), passwordHash: row.password_hash };
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === '23505';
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
         RETURNING ${USER_COLUMNS}`,
        [input.firstName, input.lastName, input.email, input.passwordHash],
      );
      return toAuthUser(result.rows[0]);
    } catch (error) {
      if (isUniqueViolation(error)) throw new DuplicateEmailError();
      throw error;
    }
  }

  async findUserByEmail(email: string): Promise<StoredUser | null> {
    const result = await query<UserRow>(
      `SELECT ${USER_COLUMNS} FROM users WHERE email = $1`,
      [email],
    );
    const row = result.rows[0];
    return row ? toStoredUser(row) : null;
  }

  async findUserById(id: number): Promise<AuthUser | null> {
    const result = await query<UserRow>(
      `SELECT ${USER_COLUMNS} FROM users WHERE id = $1`,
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
       RETURNING ${USER_COLUMNS}`,
      [userId, input.firstName, input.lastName],
    );
    const row = result.rows[0];
    return row ? toAuthUser(row) : null;
  }

  async confirmEmailChange(userId: number, newEmail: string): Promise<AuthUser | null> {
    try {
      const result = await query<UserRow>(
        `UPDATE users SET email = $2, email_verified_at = CURRENT_TIMESTAMP
         WHERE id = $1
         RETURNING ${USER_COLUMNS}`,
        [userId, newEmail],
      );
      const row = result.rows[0];
      return row ? toAuthUser(row) : null;
    } catch (error) {
      if (isUniqueViolation(error)) throw new DuplicateEmailError();
      throw error;
    }
  }

  async markEmailVerified(userId: number): Promise<AuthUser | null> {
    const result = await query<UserRow>(
      `UPDATE users SET email_verified_at = CURRENT_TIMESTAMP
       WHERE id = $1
       RETURNING ${USER_COLUMNS}`,
      [userId],
    );
    const row = result.rows[0];
    return row ? toAuthUser(row) : null;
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
       RETURNING ${USER_COLUMNS}`,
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
      `SELECT u.id, u.first_name, u.last_name, u.email, u.password_hash,
              u.email_verified_at, u.avatar_data_url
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

  async deleteSessionsForUser(userId: number): Promise<void> {
    await query(`DELETE FROM sessions WHERE user_id = $1`, [userId]);
  }

  async createPasswordResetToken(userId: number, tokenHash: string, expiresAt: Date): Promise<void> {
    await query(
      `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
       VALUES ($1, $2, $3)`,
      [userId, tokenHash, expiresAt],
    );
  }

  async consumePasswordResetToken(tokenHash: string): Promise<TokenConsumerResult | null> {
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

  async createEmailVerificationToken(
    userId: number,
    tokenHash: string,
    expiresAt: Date,
  ): Promise<void> {
    await query(
      `INSERT INTO email_verification_tokens (user_id, token_hash, expires_at)
       VALUES ($1, $2, $3)`,
      [userId, tokenHash, expiresAt],
    );
  }

  async consumeEmailVerificationToken(tokenHash: string): Promise<TokenConsumerResult | null> {
    const result = await query<{ user_id: string | number }>(
      `UPDATE email_verification_tokens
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

  async invalidateEmailVerificationTokensForUser(userId: number): Promise<void> {
    await query(
      `UPDATE email_verification_tokens
       SET used_at = CURRENT_TIMESTAMP
       WHERE user_id = $1 AND used_at IS NULL`,
      [userId],
    );
  }

  async createEmailChangeToken(
    userId: number,
    newEmail: string,
    tokenHash: string,
    expiresAt: Date,
  ): Promise<void> {
    await query(
      `INSERT INTO email_change_tokens (user_id, new_email, token_hash, expires_at)
       VALUES ($1, $2, $3, $4)`,
      [userId, newEmail, tokenHash, expiresAt],
    );
  }

  async consumeEmailChangeToken(tokenHash: string): Promise<EmailChangeConsumerResult | null> {
    const result = await query<{ user_id: string | number; new_email: string }>(
      `UPDATE email_change_tokens
       SET used_at = CURRENT_TIMESTAMP
       WHERE token_hash = $1
         AND used_at IS NULL
         AND expires_at > CURRENT_TIMESTAMP
       RETURNING user_id, new_email`,
      [tokenHash],
    );
    const row = result.rows[0];
    return row ? { userId: Number(row.user_id), newEmail: row.new_email } : null;
  }

  async invalidateEmailChangeTokensForUser(userId: number): Promise<void> {
    await query(
      `UPDATE email_change_tokens
       SET used_at = CURRENT_TIMESTAMP
       WHERE user_id = $1 AND used_at IS NULL`,
      [userId],
    );
  }
}
