import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { app } from '../../server.ts';
import type { Movie } from '../movies/types.ts';
import { SESSION_COOKIE } from '../../config/constants.ts';
import { createAuthStore } from './repositories/store.ts';
import * as emailModule from './email.ts';
import { clientIp } from './rateLimit.ts';

const originalAppOrigin = process.env.APP_ORIGIN;
const originalFrontendUrl = process.env.FRONTEND_URL;
const originalNodeEnv = process.env.NODE_ENV;
const originalTrustCf = process.env.TRUST_CF_CONNECTING_IP;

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

/** Captures the token from a dev console.info link line. */
async function captureLink(
  needle: string,
  action: () => Promise<unknown>,
): Promise<URL> {
  const seen: string[] = [];
  const originalInfo = console.info;
  console.info = (...args: unknown[]) => {
    seen.push(args.map(String).join(' '));
  };
  try {
    await action();
  } finally {
    console.info = originalInfo;
  }
  const line = seen.find((entry) => entry.includes(needle));
  if (!line) throw new Error(`No link logged containing ${needle}`);
  return new URL(line.split(' ').at(-1) as string);
}

async function registerAndVerify(input = registration()) {
  const verifyUrl = await captureLink('/verify-email?token=', () =>
    request(app).post('/api/auth/register').send(input),
  );
  const confirm = await request(app)
    .post('/api/auth/email-verification/confirm')
    .send({ token: verifyUrl.searchParams.get('token') });
  expect(confirm.status).toBe(204);
  return input;
}

function restoreEnv(): void {
  for (const [name, value] of [
    ['APP_ORIGIN', originalAppOrigin],
    ['FRONTEND_URL', originalFrontendUrl],
    ['NODE_ENV', originalNodeEnv],
    ['TRUST_CF_CONNECTING_IP', originalTrustCf],
  ] as const) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
}

describe('authentication', () => {
  afterEach(restoreEnv);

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

  it('hashes the password, rejects duplicate emails and requires confirmation', async () => {
    const input = registration();
    const first = await request(app).post('/api/auth/register').send(input);
    expect(first.status).toBe(201);
    expect(first.body.user).toEqual({
      id: expect.any(Number),
      firstName: input.firstName,
      lastName: input.lastName,
      email: input.email,
      emailVerified: false,
      avatarDataUrl: null,
    });
    expect(first.body.message).toMatch(/confirm your address/i);

    const stored = await createAuthStore().findUserByEmail(input.email);
    expect(stored?.passwordHash).not.toBe(input.password);
    expect(stored?.passwordHash).toMatch(/^\$2[aby]\$/);

    const unverifiedLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: input.email, password: input.password });
    expect(unverifiedLogin.status).toBe(403);
    expect(unverifiedLogin.body.code).toBe('EMAIL_NOT_VERIFIED');

    const duplicate = await request(app).post('/api/auth/register').send(input);
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error).toMatch(/already exists/);
  });

  it('does not set a session cookie until the email is confirmed', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send(registration());

    const cookies = response.headers['set-cookie'] as unknown;
    const values = Array.isArray(cookies) ? cookies.map(String) : [];
    expect(values.some((value) => value.startsWith(`${SESSION_COOKIE}=`))).toBe(false);
  });

  it('confirms email only via the token and rejects reuse or invalid tokens', async () => {
    const input = registration();
    const verifyUrl = await captureLink('/verify-email?token=', () =>
      request(app).post('/api/auth/register').send(input),
    );
    const token = verifyUrl.searchParams.get('token');
    expect(token).toBeTruthy();
    expect(verifyUrl.pathname).toBe('/verify-email');

    const bad = await request(app)
      .post('/api/auth/email-verification/confirm')
      .send({ token: 'not-a-real-token-at-all-12345' });
    expect(bad.status).toBe(400);

    const confirmed = await request(app)
      .post('/api/auth/email-verification/confirm')
      .send({ token });
    expect(confirmed.status).toBe(204);

    const reused = await request(app)
      .post('/api/auth/email-verification/confirm')
      .send({ token });
    expect(reused.status).toBe(400);
    expect(reused.body.error).toMatch(/invalid or has expired/i);

    expect((await createAuthStore().findUserByEmail(input.email))?.emailVerified).toBe(true);
  });

  it('resends verification email for unverified accounts without revealing existence', async () => {
    const input = registration();
    await request(app).post('/api/auth/register').send(input);

    const resentUrl = await captureLink('/verify-email?token=', () =>
      request(app)
        .post('/api/auth/email-verification/resend')
        .send({ email: input.email }),
    );
    expect(resentUrl.searchParams.get('token')).toBeTruthy();

    const unknown = await request(app)
      .post('/api/auth/email-verification/resend')
      .send({ email: uniqueEmail() });
    expect(unknown.status).toBe(202);
    expect(unknown.body.message).toMatch(/new verification link/i);

    const confirm = await request(app)
      .post('/api/auth/email-verification/confirm')
      .send({ token: resentUrl.searchParams.get('token') });
    expect(confirm.status).toBe(204);
  });

  it('sets an HttpOnly, SameSite session cookie and logs in verified users only', async () => {
    const input = await registerAndVerify();

    const success = await request(app)
      .post('/api/auth/login')
      .send({ email: input.email.toUpperCase(), password: input.password });
    expect(success.status).toBe(200);
    expect(success.body.user.email).toBe(input.email);
    expect(success.body.user.emailVerified).toBe(true);

    const cookies = success.headers['set-cookie'] as unknown;
    const values = Array.isArray(cookies) ? cookies.map(String) : [];
    const session = values.find((value) => value.startsWith(`${SESSION_COOKIE}=`));
    expect(session).toMatch(/HttpOnly/i);
    expect(session).toMatch(/SameSite=Strict/i);
    expect(session).toMatch(/Path=\//);
    expect(session).not.toMatch(/movienote_session=correct-horse/);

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
    const input = registration();
    const verifyUrl = await captureLink('/verify-email?token=', () =>
      agent.post('/api/auth/register').send(input),
    );
    await request(app)
      .post('/api/auth/email-verification/confirm')
      .send({ token: verifyUrl.searchParams.get('token') });

    const login = await agent
      .post('/api/auth/login')
      .send({ email: input.email, password: input.password });
    expect(login.status).toBe(200);

    const before = await agent.get('/api/auth/me');
    expect(before.status).toBe(200);
    expect(before.body.user.email).toBe(input.email);

    const loggedOut = await agent.post('/api/auth/logout');
    expect(loggedOut.status).toBe(204);

    const after = await request(app)
      .get('/api/auth/me')
      .set('Cookie', cookieHeader(login));
    expect(after.status).toBe(401);
  });

  it('rejects unauthenticated private routes', async () => {
    const me = await request(app).get('/api/auth/me');
    expect(me.status).toBe(401);

    const library = await request(app).get('/api/library');
    expect(library.status).toBe(401);

    const write = await request(app).post('/api/library/watchlist').send({ movie });
    expect(write.status).toBe(401);

    const watched = await request(app).post('/api/library/watched').send({ movie });
    expect(watched.status).toBe(401);

    const remove = await request(app).delete(`/api/library/watchlist/movie/${movie.id}`);
    expect(remove.status).toBe(401);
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
    const input = await registerAndVerify();
    await agent.post('/api/auth/login').send({ email: input.email, password: input.password });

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
  afterEach(restoreEnv);

  it('stores library data for the signed-in user only', async () => {
    const first = request.agent(app);
    const second = request.agent(app);
    const firstInput = await registerAndVerify();
    const secondInput = await registerAndVerify();
    await first.post('/api/auth/login').send({ email: firstInput.email, password: firstInput.password });
    await second.post('/api/auth/login').send({ email: secondInput.email, password: secondInput.password });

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

  it('does not offer a guest library import endpoint', async () => {
    const agent = request.agent(app);
    const input = await registerAndVerify();
    await agent.post('/api/auth/login').send({ email: input.email, password: input.password });
    await agent.post('/api/library/watched').send({ movie });

    const importResponse = await agent.post('/api/library/import').send({
      watchlist: [{ movie, addedAt: '2026-01-01T00:00:00.000Z' }],
    });
    expect(importResponse.status).toBe(404);

    // An existing account library is not modified by the rejected request.
    const library = await agent.get('/api/library');
    expect(library.body.watchlist).toEqual([]);
    expect(library.body.watched).toHaveLength(1);
    expect(library.body.watched[0].movieId).toBe(movie.id);
    expect(library.body.history).toEqual([]);
  });

  it('validates library payloads and ids', async () => {
    const agent = request.agent(app);
    const input = await registerAndVerify();
    await agent.post('/api/auth/login').send({ email: input.email, password: input.password });

    const invalidMovie = await agent.post('/api/library/watchlist').send({ movie: { id: 1 } });
    expect(invalidMovie.status).toBe(400);

    const invalidId = await agent.delete('/api/library/watchlist/movie/not-a-number');
    expect(invalidId.status).toBe(400);

    const invalidType = await agent.delete('/api/library/watched/cartoon/1');
    expect(invalidType.status).toBe(400);
  });

  it('sends a reset link and resets the password with a single-use token', async () => {
    const input = await registerAndVerify();
    process.env.APP_ORIGIN = 'https://movienote.example';

    const resetUrl = await captureLink('/reset-password?token=', () =>
      request(app).post('/api/auth/password-reset/request').send({ email: input.email }),
    );
    expect(resetUrl.origin).toBe('https://movienote.example');
    expect(resetUrl.pathname).toBe('/reset-password');
    const token = resetUrl.searchParams.get('token');
    expect(token).toBeTruthy();

    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({ email: input.email, password: input.password });

    const confirm = await request(app)
      .post('/api/auth/password-reset/confirm')
      .send({ token, newPassword: 'new-password-123' });
    expect(confirm.status).toBe(204);

    // Resetting the password invalidates existing sessions.
    expect((await agent.get('/api/auth/me')).status).toBe(401);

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

  it('requires a configured frontend origin in production for email links', async () => {
    const input = await registerAndVerify();
    process.env.NODE_ENV = 'production';
    delete process.env.APP_ORIGIN;
    delete process.env.FRONTEND_URL;

    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    const response = await request(app)
      .post('/api/auth/password-reset/request')
      .send({ email: input.email });

    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      error:
        'Email links are not configured: set FRONTEND_URL to the deployed MovieNote frontend URL.',
    });

    const configLog = consoleError.mock.calls.find(
      (call) => call[0] === '[auth] Email configuration error',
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
    const input = await registerAndVerify();

    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(emailModule, 'sendPasswordResetEmail').mockRejectedValueOnce(
      new Error(
        `Brevo email delivery failed (403): {"message":"bad sender ${input.email}","to":"${input.email}","endpoint":"https://api.brevo.com/v3/smtp/email?token=secret-token"}`,
      ),
    );

    const response = await request(app)
      .post('/api/auth/password-reset/request')
      .send({ email: input.email });

    expect(response.status).toBe(202);
    expect(response.body.message).toMatch(/reset link/i);

    const diagnosticCall = consoleError.mock.calls.find(
      (call) => call[0] === '[auth] Password reset request failed',
    );
    expect(diagnosticCall).toBeTruthy();

    const details = diagnosticCall?.[1] as Record<string, unknown>;
    expect(details).toMatchObject({
      operation: 'send_password_reset_email',
      errorName: 'Error',
    });
    expect(String(details.message)).toContain('Brevo email delivery failed');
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

describe('two-step email change', () => {
  afterEach(restoreEnv);

  it('requires current password and confirms via single-use token without changing email first', async () => {
    const input = await registerAndVerify();
    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({ email: input.email, password: input.password });
    const newEmail = uniqueEmail();

    const wrongPassword = await agent
      .patch('/api/auth/email')
      .send({ email: newEmail, password: 'wrong-password' });
    expect(wrongPassword.status).toBe(400);
    expect(wrongPassword.body.error).toMatch(/Current password/i);
    expect((await agent.get('/api/auth/me')).body.user.email).toBe(input.email);

    const confirmUrl = await captureLink('/confirm-email-change?token=', () =>
      agent.patch('/api/auth/email').send({ email: newEmail, password: input.password }),
    );
    expect(confirmUrl.searchParams.get('token')).toBeTruthy();
    // Current email remains active and verified until confirmation.
    expect((await agent.get('/api/auth/me')).body.user.email).toBe(input.email);

    const confirmed = await request(app)
      .post('/api/auth/email/change-confirm')
      .send({ token: confirmUrl.searchParams.get('token') });
    expect(confirmed.status).toBe(204);

    expect((await agent.get('/api/auth/me')).body.user.email).toBe(newEmail);
    expect((await agent.get('/api/auth/me')).body.user.emailVerified).toBe(true);

    const reused = await request(app)
      .post('/api/auth/email/change-confirm')
      .send({ token: confirmUrl.searchParams.get('token') });
    expect(reused.status).toBe(400);
  });

  it('rejects duplicate new email addresses', async () => {
    const first = await registerAndVerify();
    const second = await registerAndVerify();
    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({ email: first.email, password: first.password });

    const duplicate = await agent
      .patch('/api/auth/email')
      .send({ email: second.email, password: first.password });
    expect(duplicate.status).toBe(409);
  });
});

describe('rate limiting and client IP extraction', () => {
  afterEach(restoreEnv);

  it('ignores a spoofable leftmost X-Forwarded-For by default', () => {
    delete process.env.TRUST_CF_CONNECTING_IP;
    const requestLike = {
      header: (name: string) =>
        name === 'cf-connecting-ip'
          ? '203.0.113.9'
          : name === 'x-forwarded-for'
            ? '1.2.3.4, 203.0.113.9'
            : undefined,
      socket: { remoteAddress: '127.0.0.1' },
    } as never;
    expect(clientIp(requestLike)).toBe('127.0.0.1');
  });

  it('uses Cloudflare/Render CF-Connecting-IP only when explicitly trusted', () => {
    process.env.TRUST_CF_CONNECTING_IP = 'true';
    const requestLike = {
      header: (name: string) =>
        name === 'cf-connecting-ip' ? '203.0.113.9' : undefined,
      socket: { remoteAddress: '127.0.0.1' },
    } as never;
    expect(clientIp(requestLike)).toBe('203.0.113.9');
  });

  it('rate-limits email-sending endpoints by email and by IP with Retry-After', async () => {
    process.env.TRUST_CF_CONNECTING_IP = 'true';
    const ip = `198.51.100.${Math.floor(Math.random() * 200) + 1}`;
    const sameEmail = uniqueEmail();
    const emailResponses = [];
    for (let index = 0; index < 6; index++) {
      emailResponses.push(
        await request(app)
          .post('/api/auth/password-reset/request')
          .set('CF-Connecting-IP', ip)
          .send({ email: sameEmail }),
      );
    }
    expect(emailResponses.slice(0, 5).every((item) => item.status === 202)).toBe(true);
    expect(emailResponses[5].status).toBe(429);
    expect(Number(emailResponses[5].headers['retry-after'])).toBeGreaterThan(0);

    const otherIp = `198.51.101.${Math.floor(Math.random() * 200) + 1}`;
    const ipResponses = [];
    for (let index = 0; index < 61; index++) {
      ipResponses.push(
        await request(app)
          .post('/api/auth/password-reset/request')
          .set('CF-Connecting-IP', otherIp)
          .send({ email: uniqueEmail() }),
      );
    }
    expect(ipResponses.slice(0, 60).every((item) => item.status === 202)).toBe(true);
    expect(ipResponses[60].status).toBe(429);
    expect(Number(ipResponses[60].headers['retry-after'])).toBeGreaterThan(0);
  });
});
