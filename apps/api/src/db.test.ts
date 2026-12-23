import { afterEach, describe, expect, it } from 'vitest';
import { postgresSslOptions } from './db/pool.ts';

const originalEnv = {
  NODE_ENV: process.env.NODE_ENV,
  DATABASE_SSL: process.env.DATABASE_SSL,
};

afterEach(() => {
  for (const [name, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
});

describe('PostgreSQL TLS options', () => {
  it('enables verified TLS for Neon hosts', () => {
    delete process.env.DATABASE_SSL;
    const options = postgresSslOptions(
      'postgresql://user:password@ep-example.us-east-1.neon.tech/movienote',
    );

    expect(options).toEqual({ ssl: true });
    expect(options).not.toHaveProperty('rejectUnauthorized', false);
  });

  it('keeps local development connections without TLS', () => {
    const options = postgresSslOptions('postgresql://user:password@localhost:5432/movienote');
    expect(options).toEqual({});
  });

  it('respects an explicit sslmode=disable override', () => {
    const options = postgresSslOptions(
      'postgresql://user:password@ep-example.neon.tech/movienote?sslmode=disable',
    );
    expect(options).toEqual({});
  });
});
