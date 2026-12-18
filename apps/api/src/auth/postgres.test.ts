import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { query, runMigrations } from '../db.ts';
import type { Movie } from '../movies/types.ts';
import { app } from '../server.ts';
import { SESSION_COOKIE } from './routes.ts';

// This suite runs against a real database when DATABASE_URL is provided. The
// default unit suite stays database-free through AUTH_STORE=memory in auth.test.ts.
process.env.AUTH_STORE = 'postgres';

const movie: Movie = {
  id: 77,
  title: 'PostgreSQL Movie',
  releaseYear: 2020,
  posterUrl: null,
  overview: 'Verifies user-scoped persistence.',
  rating: 8,
};

function uniqueEmail(): string {
  return `pg-test-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
}

function registration(emailValue = uniqueEmail()) {
  return {
    firstName: 'Grace',
    lastName: 'Hopper',
    email: emailValue,
    password: 'a-secure-password',
  };
}

function cookieHeader(response: request.Response): string {
  const cookies = response.headers['set-cookie'] as unknown;
  const values = Array.isArray(cookies) ? cookies.map(String) : [];
  const cookie = values.find((value) => value.startsWith(`${SESSION_COOKIE}=`));
  if (!cookie) throw new Error('Session cookie was not set');
  return cookie.split(';')[0];
}

describe.skipIf(!process.env.DATABASE_URL)('PostgreSQL auth and library persistence', () => {
  beforeAll(async () => {
    await runMigrations();
  });

  afterAll(async () => {
    await query(`DELETE FROM users WHERE email LIKE 'pg-test-%@example.com'`);
  });

  it('persists accounts, sessions and user-scoped library data', async () => {
    const first = request.agent(app);
    const second = request.agent(app);
    const firstInput = registration();
    const secondInput = registration();

    const registered = await first.post('/api/auth/register').send(firstInput);
    expect(registered.status).toBe(201);
    await second.post('/api/auth/register').send(secondInput);

    const stored = await query<{ password_hash: string }>(
      `SELECT password_hash FROM users WHERE email = $1`,
      [firstInput.email],
    );
    expect(stored.rows[0].password_hash).not.toBe(firstInput.password);
    expect(stored.rows[0].password_hash).toMatch(/^\$2[aby]\$/);

    expect((await first.get('/api/auth/me')).status).toBe(200);

    const added = await first.post('/api/library/watchlist').send({ movie });
    expect(added.status).toBe(201);
    const marked = await first.post('/api/library/watched').send({ movie });
    expect(marked.status).toBe(201);

    const firstLibrary = await first.get('/api/library');
    expect(firstLibrary.body.watchlist).toEqual([]);
    expect(firstLibrary.body.watched).toHaveLength(1);

    const secondLibrary = await second.get('/api/library');
    expect(secondLibrary.body).toEqual({ watchlist: [], watched: [], history: [] });

    // Another signed-in user cannot delete the first user's entry.
    await second.delete(`/api/library/watched/movie/${movie.id}`);
    expect((await first.get('/api/library')).body.watched).toHaveLength(1);

    const cookie = cookieHeader(registered);
    expect((await first.post('/api/auth/logout')).status).toBe(204);
    expect(
      (await request(app).get('/api/auth/me').set('Cookie', cookie)).status,
    ).toBe(401);

    const relogin = await first
      .post('/api/auth/login')
      .send({ email: firstInput.email, password: firstInput.password });
    expect(relogin.status).toBe(200);
    expect(
      (await request(app).get('/api/auth/me').set('Cookie', cookieHeader(relogin))).status,
    ).toBe(200);

    const afterRelogin = await first.get('/api/library');
    expect(afterRelogin.body.watched).toHaveLength(1);
    expect(afterRelogin.body.watched[0].movie.title).toBe(movie.title);
  });
});
