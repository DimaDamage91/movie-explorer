import { defineConfig, devices } from '@playwright/test';

const isCI = Boolean(process.env.CI);

// The E2E suite runs its own servers on separate ports, so it never reuses a
// development server that may talk to the real TMDB API. It also starts a local
// TMDB fixture, so no external requests are made while tests run.
const apiPort = Number(process.env.E2E_API_PORT) || 3101;
const webPort = Number(process.env.E2E_WEB_PORT) || 5174;
const tmdbFixturePort = Number(process.env.E2E_TMDB_PORT) || 3999;

// https://playwright.dev/docs/test-configuration
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${webPort}`,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  // Playwright starts the fixture, both apps and the TMDB mock before the tests
  // and stops them afterwards. Each server gets the ports and environment above.
  webServer: [
    {
      command: 'node e2e/fixtures/tmdbServer.ts',
      url: `http://127.0.0.1:${tmdbFixturePort}/health`,
      reuseExistingServer: !isCI,
      env: {
        E2E_TMDB_PORT: String(tmdbFixturePort),
      },
    },
    {
      command: 'npm run dev -w apps/api',
      url: `http://localhost:${apiPort}/api/version`,
      reuseExistingServer: !isCI,
      env: {
        API_PORT: String(apiPort),
        TMDB_ACCESS_TOKEN: 'e2e-test-token',
        TMDB_BASE_URL: `http://127.0.0.1:${tmdbFixturePort}/3`,
        TMDB_IMAGE_BASE_URL: `http://127.0.0.1:${tmdbFixturePort}/images`,
        // Account and library routes use the isolated in-memory adapter during
        // browser tests, so the suite needs no external PostgreSQL database.
        AUTH_STORE: 'memory',
        FRONTEND_URL: `http://localhost:${webPort}`,
        // Dev-only link log so browser tests can confirm emails without Brevo.
        AUTH_DEV_LINK_LOG: `${process.cwd()}/test-results/auth-links.log`,
      },
    },
    {
      command: 'npm run dev -w apps/web',
      url: `http://localhost:${webPort}`,
      reuseExistingServer: !isCI,
      env: {
        API_PORT: String(apiPort),
        WEB_PORT: String(webPort),
      },
    },
  ],
});
