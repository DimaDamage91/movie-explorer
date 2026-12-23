import express from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { requireTrustedOrigin } from './middleware/requireTrustedOrigin.ts';

const testApp = express();
testApp.use(requireTrustedOrigin);
for (const method of ['post', 'put', 'patch', 'delete'] as const) {
  testApp[method]('/write', (_request, response) => {
    response.json({ ok: true });
  });
}
testApp.get('/read', (_request, response) => {
  response.json({ ok: true });
});

const originalEnv = {
  APP_ORIGIN: process.env.APP_ORIGIN,
  NODE_ENV: process.env.NODE_ENV,
  WEB_PORT: process.env.WEB_PORT,
  E2E_WEB_PORT: process.env.E2E_WEB_PORT,
};

function restore(name: keyof typeof originalEnv, value: string | undefined): void {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}

beforeEach(() => {
  restore('APP_ORIGIN', undefined);
  restore('WEB_PORT', undefined);
  restore('E2E_WEB_PORT', undefined);
  process.env.NODE_ENV = 'test';
});

afterEach(() => {
  for (const [name, value] of Object.entries(originalEnv)) {
    restore(name as keyof typeof originalEnv, value);
  }
});

describe('state-changing origin protection', () => {
  it.each(['post', 'put', 'patch', 'delete'] as const)(
    'rejects an untrusted Origin on %s',
    async (method) => {
      const response = await request(testApp)[method]('/write')
        .set('Origin', 'https://evil.example')
        .set('Host', 'movienote.example');

      expect(response.status).toBe(403);
      expect(response.body).toEqual({ error: 'Origin is not allowed' });
    },
  );

  it.each(['post', 'put', 'patch', 'delete'] as const)(
    'allows a same-host Origin on %s',
    async (method) => {
      const response = await request(testApp)[method]('/write')
        .set('Origin', 'https://movienote.example')
        .set('Host', 'movienote.example');

      expect(response.status).toBe(200);
    },
  );

  it('allows an Origin configured for the deployed frontend', async () => {
    process.env.APP_ORIGIN = 'https://one.example, https://two.example/';

    const response = await request(testApp)
      .post('/write')
      .set('Host', 'api.example')
      .set('Origin', 'https://two.example');

    expect(response.status).toBe(200);
  });

  it('allows only the local Vite dev origins outside production', async () => {
    const allowed = await request(testApp)
      .post('/write')
      .set('Host', 'localhost:3101')
      .set('Origin', 'http://localhost:5173');
    expect(allowed.status).toBe(200);

    const wrongPort = await request(testApp)
      .post('/write')
      .set('Host', 'localhost:3101')
      .set('Origin', 'http://localhost:9999');
    expect(wrongPort.status).toBe(403);

    process.env.NODE_ENV = 'production';
    const production = await request(testApp)
      .post('/write')
      .set('Host', 'localhost:3101')
      .set('Origin', 'http://localhost:5173');
    expect(production.status).toBe(403);
  });

  it('rejects malformed and null origins', async () => {
    for (const origin of ['not-a-url', 'null', 'https://evil.example/path']) {
      const response = await request(testApp)
        .post('/write')
        .set('Host', 'movienote.example')
        .set('Origin', origin);
      expect(response.status).toBe(403);
    }
  });

  it('does not trust a client-supplied forwarded host', async () => {
    const response = await request(testApp)
      .post('/write')
      .set('Host', 'movienote.example')
      .set('X-Forwarded-Host', 'evil.example')
      .set('Origin', 'https://evil.example');

    expect(response.status).toBe(403);
  });

  it('allows requests without an Origin header and read requests', async () => {
    const withoutOrigin = await request(testApp).post('/write').set('Host', 'movienote.example');
    expect(withoutOrigin.status).toBe(200);

    const read = await request(testApp)
      .get('/read')
      .set('Host', 'movienote.example')
      .set('Origin', 'https://evil.example');
    expect(read.status).toBe(200);
  });
});
