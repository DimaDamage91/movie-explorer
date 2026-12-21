import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { app } from '../server.ts';
import type { Movie } from '../movies/types.ts';
import { SESSION_COOKIE } from './routes.ts';
import { createAuthStore } from './store.ts';
import * as emailModule from './email.ts';

const originalAppOrigin = process.env.APP_ORIGIN;
const originalNodeEnv = process.env.NODE_ENV;

// Fast unit/integration tests use the in-memory adapter. Password hashing and
// session-token hashing are identical to the PostgreSQL implementation.
process.env.AUTH_STORE = 'memory';
delete process.env.DATABASE_URL;

const movie: Movie = {
  id: 11,
  title: 'A Guest Movie',
  releaseYear: 2001,
  posterUrl: null,
  overview: 'Saved with the guest library.',
  rating: 7.2,
};

function uniqueEmail(): string {
  return `user-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
}

function registration(emailValue = uniqueEmail()) {
  return {
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: emailValue,
    password: 'correct-horse-battery',
  };
}

function cookieHeader(response: request.Response): string {
  const cookies = response.headers['set-cookie'] as unknown;
  const values = Array.isArray(cookies) ? cookies.map(String) : [];
  const cookie = values.find((value) => value.startsWith(`${SESSION_COOKIE}=`));
  if (!cookie) throw new Error('Session cookie was not set');
  return cookie.split(';')[0];
}

describe('authentication', () => {
  it('validates all four registration fields', async () => {
    const missingNames = await request(app).post('/api/auth/register').send({
      email: uniqueEmail(),
      password: 'correct-horse-battery',
    });
    expect(missingNames.status).toBe(400);
    expect(missingNames.body.error).toMatch(/First Name/);

    const invalidEmail = await request(app)
      .post('/api/auth/register')
      .send({ ...registration(), email: 'not-an-email' });
    expect(invalidEmail.status).toBe(400);
    expect(invalidEmail.body.error).toMatch(/valid email/);

    const shortPassword = await request(app)
      .post('/api/auth/register')
      .send({ ...registration(), password: 'short' });
    expect(shortPassword.status).toBe(400);
    expect(shortPassword.body.error).toMatch(/8 and 128/);
  });

  it('hashes the password and rejects duplicate emails', async () => {
    const input = registration();
    const first = await request(app).post('/api/auth/register').send(input);
    expect(first.status).toBe(201);
    expect(first.body.user).toEqual({
      id: expect.any(Number),
      firstName: input.firstName,
      lastName: input.lastName,
      email: input.email,
      avatarDataUrl: null,
    });

    const stored = await createAuthStore().findUserByEmail(input.email);
    expect(stored?.passwordHash).not.toBe(input.password);
    expect(stored?.passwordHash).toMatch(/^\$2[aby]\$/);

    const duplicate = await request(app).post('/api/auth/register').send(input);
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error).toMatch(/already exists/);
  });

  it('sets an HttpOnly, SameSite session cookie', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send(registration());

    const cookies = response.headers['set-cookie'] as unknown;
    const values = Array.isArray(cookies) ? cookies.map(String) : [];
    const session = values.find((value) => value.startsWith(`${SESSION_COOKIE}=`));
    expect(session).toMatch(/HttpOnly/i);
    expect(session).toMatch(/SameSite=Strict/i);
    expect(session).toMatch(/Path=\//);
    expect(session).not.toMatch(/movienote_session=correct-horse/);
  });

  it('logs in with valid credentials and rejects invalid ones', async () => {
    const input = registration();
    await request(app).post('/api/auth/register').send(input);

    const success = await request(app)
      .post('/api/auth/login')
      .send({ email: input.email.toUpperCase(), password: input.password });
    expect(success.status).toBe(200);
    expect(success.body.user.email).toBe(input.email);

    const wrongPassword = await request(app)
      .post('/api/auth/login')
      .send({ email: input.email, password: 'wrong-password' });
    expect(wrongPassword.status).toBe(401);

    const unknownEmail = await request(app)
      .post('/api/auth/login')
      .send({ email: uniqueEmail(), password: input.password });
    expect(unknownEmail.status).toBe(401);
  });

  it('restores a session from the cookie and invalidates it on logout', async () => {
    const agent = request.agent(app);
    const registered = await agent.post('/api/auth/register').send(registration());
    expect(registered.status).toBe(201);

    const before = await agent.get('/api/auth/me');
    expect(before.status).toBe(200);
    expect(before.body.user.email).toBe(registered.body.user.email);

    const loggedOut = await agent.post('/api/auth/logout');
    expect(loggedOut.status).toBe(204);

    const after = await request(app)
      .get('/api/auth/me')
      .set('Cookie', cookieHeader(registered));
    expect(after.status).toBe(401);
  });

  it('rejects unauthenticated private routes', async () => {
    const me = await request(app).get('/api/auth/me');
    expect(me.status).toBe(401);

    const library = await request(app).get('/api/library');
    expect(library.status).toBe(401);

    const write = await request(app).post('/api/library/watchlist').send({ movie });
    expect(write.status).toBe(401);
  });
});

describe('origin protection for state-changing requests', () => {
  const originalAppOrigin = process.env.APP_ORIGIN;

  afterEach(() => {
    if (originalAppOrigin === undefined) {
      delete process.env.APP_ORIGIN;
    } else {
      process.env.APP_ORIGIN = originalAppOrigin;
    }
  });

  it('rejects unsafe auth and library requests from an untrusted origin', async () => {
    const registrationResponse = await request(app)
      .post('/api/auth/register')
      .set('Origin', 'https://evil.example')
      .send(registration());
    expect(registrationResponse.status).toBe(403);
    expect(registrationResponse.body).toEqual({ error: 'Origin is not allowed' });

    const loginResponse = await request(app)
      .post('/api/auth/login')
      .set('Origin', 'https://evil.example')
      .send({ email: 'nobody@example.com', password: 'a-secure-password' });
    expect(loginResponse.status).toBe(403);

    const agent = request.agent(app);
    await agent.post('/api/auth/register').send(registration());

    const blockedWrite = await agent
      .post('/api/library/watchlist')
      .set('Origin', 'https://evil.example')
      .send({ movie });
    expect(blockedWrite.status).toBe(403);
    expect((await agent.get('/api/library')).body.watchlist).toEqual([]);

    const blockedLogout = await agent.post('/api/auth/logout').set('Origin', 'https://evil.example');
    expect(blockedLogout.status).toBe(403);
    const stillSignedIn = await agent.get('/api/auth/me');
    expect(stillSignedIn.status).toBe(200);
  });

  it('allows trusted same-origin requests and configured deployed origins', async () => {
    const trustedOrigin = 'https://movienote.example';

    const sameOrigin = await request(app)
      .post('/api/auth/register')
      .set('Host', 'movienote.example')
      .set('X-Forwarded-Proto', 'https')
      .set('Origin', trustedOrigin)
      .send(registration());
    expect(sameOrigin.status).toBe(201);

    process.env.APP_ORIGIN = trustedOrigin;
    const configuredOrigin = await request(app)
      .post('/api/auth/register')
      .set('Origin', trustedOrigin)
      .send(registration());
    expect(configuredOrigin.status).toBe(201);
  });

  it('allows requests without an Origin header to preserve legitimate non-browser calls', async () => {
    const response = await request(app).post('/api/auth/register').send(registration());
    expect(response.status).toBe(201);
  });
});

describe('user-scoped library API', () => {
  afterEach(() => {
    if (originalAppOrigin === undefined) {
      delete process.env.APP_ORIGIN;
    } else {
      process.env.APP_ORIGIN = originalAppOrigin;
    }
    if (originalNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = originalNodeEnv;
    }
  });

  it('stores library data for the signed-in user only', async () => {
    const first = request.agent(app);
    const second = request.agent(app);
    await first.post('/api/auth/register').send(registration());
    await second.post('/api/auth/register').send(registration());

    const added = await first.post('/api/library/watchlist').send({ movie });
    expect(added.status).toBe(201);
    expect(added.body.movieId).toBe(movie.id);

    const firstLibrary = await first.get('/api/library');
    expect(firstLibrary.body.watchlist).toHaveLength(1);
    expect(firstLibrary.body.watchlist[0].movie.title).toBe(movie.title);

    const secondLibrary = await second.get('/api/library');
    expect(secondLibrary.body).toEqual({ watchlist: [], watched: [], history: [] });

    const watched = await first.post('/api/library/watched').send({ movie });
    expect(watched.status).toBe(201);

    const afterWatched = await first.get('/api/library');
    expect(afterWatched.body.watchlist).toEqual([]);
    expect(afterWatched.body.watched).toHaveLength(1);
    expect(afterWatched.body.watched[0].watchedAt).toEqual(expect.any(String));

    const history = await first.post('/api/library/history').send({ movie });
    expect(history.status).toBe(201);
    expect((await first.get('/api/library')).body.history).toHaveLength(1);
    expect((await second.get('/api/library')).body.history).toEqual([]);
  });

  it('imports guest data without duplicating or overwriting account data', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send(registration());
    await agent.post('/api/library/watched').send({ movie });

    const guestMovie: Movie = {
      ...movie,
      id: 22,
      title: 'Imported Movie',
    };
    const importResponse = await agent.post('/api/library/import').send({
      watchlist: [{ movie: movie, addedAt: '2026-01-01T00:00:00.000Z' }],
      watched: [{ movie: guestMovie, watchedAt: '2026-01-02T00:00:00.000Z' }],
      history: [{ movie: guestMovie, viewedAt: '2026-01-03T00:00:00.000Z' }],
    });
    expect(importResponse.status).toBe(200);

    const library = await agent.get('/api/library');
    expect(library.body.watchlist).toEqual([]);
    expect(library.body.watched).toHaveLength(2);
    expect(library.body.watched.map((entry: { movieId: number }) => entry.movieId)).toEqual(
      expect.arrayContaining([movie.id, guestMovie.id]),
    );
    expect(library.body.history).toHaveLength(1);
    expect(library.body.history[0].movieId).toBe(guestMovie.id);
  });

  it('validates library payloads and ids', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send(registration());

    const invalidMovie = await agent.post('/api/library/watchlist').send({ movie: { id: 1 } });
    expect(invalidMovie.status).toBe(400);

    const invalidId = await agent.delete('/api/library/watchlist/movie/not-a-number');
    expect(invalidId.status).toBe(400);

    const invalidType = await agent.delete('/api/library/watched/cartoon/1');
    expect(invalidType.status).toBe(400);
  });

  it('sends a reset link and resets the password with a single-use token', async () => {
    const input = registration();
    await request(app).post('/api/auth/register').send(input);
    process.env.APP_ORIGIN = 'https://movienote.example';

    const seen: string[] = [];
    const originalInfo = console.info;
    console.info = (...args: unknown[]) => {
      seen.push(args.map(String).join(' '));
    };

    try {
      const resetRequest = await request(app)
        .post('/api/auth/password-reset/request')
        .send({ email: input.email });
      expect(resetRequest.status).toBe(202);
      expect(resetRequest.body.message).toMatch(/reset link/i);
    } finally {
      console.info = originalInfo;
    }

    const linkLine = seen.find((line) => line.includes('/reset-password?token='));
    expect(linkLine).toBeTruthy();
    const resetUrl = new URL(linkLine!.split(' ').at(-1) as string);
    expect(resetUrl.origin).toBe('https://movienote.example');
    expect(resetUrl.pathname).toBe('/reset-password');
    const token = resetUrl.searchParams.get('token');
    expect(token).toBeTruthy();

    const confirm = await request(app)
      .post('/api/auth/password-reset/confirm')
      .send({ token, newPassword: 'new-password-123' });
    expect(confirm.status).toBe(204);

    const oldPassword = await request(app)
      .post('/api/auth/login')
      .send({ email: input.email, password: input.password });
    expect(oldPassword.status).toBe(401);

    const newPassword = await request(app)
      .post('/api/auth/login')
      .send({ email: input.email, password: 'new-password-123' });
    expect(newPassword.status).toBe(200);

    const reused = await request(app)
      .post('/api/auth/password-reset/confirm')
      .send({ token, newPassword: 'another-password-123' });
    expect(reused.status).toBe(400);
    expect(reused.body.error).toMatch(/invalid|expired/i);
  });

  it('fails clearly in production when APP_ORIGIN is missing', async () => {
    const input = registration();
    await request(app).post('/api/auth/register').send(input);
    process.env.NODE_ENV = 'production';
    delete process.env.APP_ORIGIN;

    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    const response = await request(app)
      .post('/api/auth/password-reset/request')
      .send({ email: input.email });

    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      error:
        'Password reset is not configured: APP_ORIGIN must be set to the deployed MovieNote frontend URL.',
    });

    const configLog = consoleError.mock.calls.find(
      (call) => call[0] === '[auth] Password reset configuration error',
    );
    expect(configLog).toBeTruthy();
  });

  it('does not reveal whether a reset email exists', async () => {
    const response = await request(app)
      .post('/api/auth/password-reset/request')
      .send({ email: uniqueEmail() });
    expect(response.status).toBe(202);
    expect(response.body.message).toMatch(/reset link/i);
  });

  it('logs the failing reset operation with sanitized diagnostics and keeps the generic response', async () => {
    const input = registration();
    await request(app).post('/api/auth/register').send(input);

    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(emailModule, 'sendPasswordResetEmail').mockRejectedValueOnce(
      new Error(
        `Password reset email delivery failed (403): {"message":"bad sender ${input.email}","to":"${input.email}","endpoint":"https://api.resend.com/emails?token=secret-token"}`,
      ),
    );

    const response = await request(app)
      .post('/api/auth/password-reset/request')
      .send({ email: input.email });

    expect(response.status).toBe(500);
    expect(response.body).toEqual({ error: 'Authentication request failed' });

    const diagnosticCall = consoleError.mock.calls.find(
      (call) => call[0] === '[auth] Password reset request failed',
    );
    expect(diagnosticCall).toBeTruthy();

    const details = diagnosticCall?.[1] as Record<string, unknown>;
    expect(details).toMatchObject({
      operation: 'send_password_reset_email',
      errorName: 'Error',
    });
    expect(String(details.message)).toContain('Password reset email delivery failed');
    expect(String(details.message)).not.toContain(input.email);
    expect(String(details.message)).not.toContain('secret-token');
    expect(String(details.message)).toContain('[redacted-email]');
    expect(String(details.message)).toContain('[redacted-url]');

    const loggedText = consoleError.mock.calls
      .flatMap((call) => call.map((value) => (typeof value === 'string' ? value : JSON.stringify(value))))
      .join('\n');
    expect(loggedText).not.toContain(input.password);
    expect(loggedText).not.toContain(input.email);
    expect(loggedText).not.toContain('/reset-password?token=');
    expect(loggedText).not.toContain('Bearer ');
  });
});
