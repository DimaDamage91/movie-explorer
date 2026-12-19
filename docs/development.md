# Development Guide

Practical instructions for running, testing and debugging the project.

## Repository structure

```
.
├── apps/
│   ├── api/                    Express backend
│   │   ├── src/server.ts       the whole API (exports `app`)
│   │   ├── src/env.ts          loads local .env files
│   │   ├── src/db.ts           PostgreSQL pool and idempotent migrations
│   │   ├── src/auth/           accounts, bcrypt hashing, cookie sessions, stores
│   │   ├── src/library/        user-scoped Watchlist/Watched/history/import
│   │   ├── db/migrations/      SQL schema for users, sessions and libraries
│   │   ├── src/movies/         MovieRepository, TMDB repository, service and tests
│   │   ├── src/server.test.ts  API tests (Vitest + Supertest)
│   │   ├── tsconfig.json       type checking (source + tests)
│   │   ├── tsconfig.build.json production build (src → dist)
│   │   └── eslint.config.js
│   └── web/                    React frontend
│       ├── src/App.tsx         MovieNote UI (catalog, details, lists, auth state)
│       ├── src/AuthPage.tsx    Sign Up / Sign In form
│       ├── src/api.ts          functions that call the backend
│       ├── src/auth.ts         auth API client and AuthUser type
│       ├── src/library.ts      protected personal-library API client
│       ├── src/history.ts      guest viewing history in localStorage
│       ├── src/App.test.tsx    component tests (Vitest + React Testing Library)
│       ├── src/test/setup.ts   test setup (jest-dom matchers, cleanup)
│       ├── vite.config.ts      Vite, /api proxy and Vitest settings
│       └── eslint.config.js
├── e2e/                        Playwright tests
│   └── fixtures/               local TMDB fixture server and movie data
├── docs/                       requirements, architecture, this guide
├── .env.example                environment variable names (no secrets)
├── .opencode/                  OpenCode agents and commands
├── AGENTS.md                   instructions for AI agents
├── opencode.jsonc              OpenCode configuration
├── playwright.config.ts
└── package.json                workspace root and shared scripts
```

## Requirements

- Node.js **22.18 or newer** (an LTS version is recommended) and npm.
- Git.

Check your versions:

```bash
node --version
npm --version
```

## Install

Run once from the repository root. It installs the dependencies of both apps:

```bash
npm install
```

The root `package.json` contains `"allowScripts": { "fsevents": false }`. Newer npm versions ask you to review which packages may run install scripts; `fsevents` (macOS file watching used by Vite) ships a prebuilt binary and needs no install step, so its script is explicitly denied. Older npm versions ignore this field.

To add a dependency to one app, run from the root:

```bash
npm install <package> -w apps/web
npm install -D <package> -w apps/api
```

## Configure TMDB

Movie data comes from [The Movie Database (TMDB)](https://developer.themoviedb.org/docs). The backend calls TMDB; the React frontend only calls `/api/...`, so credentials never reach the browser.

1. Create a TMDB account and request API credentials: https://www.themoviedb.org/settings/api
2. Copy the example file once:
   ```bash
   cp .env.example .env
   ```
3. Fill in the credentials. The **v4 Read Access Token** is recommended:
   ```dotenv
   TMDB_ACCESS_TOKEN=your-read-access-token
   ```
   Alternatively use a v3 API key:
   ```dotenv
   TMDB_API_KEY=your-api-key
   ```
4. Restart `npm run dev` (or `npm start`) so the API reads the new values.

The API loads `.env` from the repository root, and `apps/api/.env` if it exists. Variables already set in the environment win, so hosting platforms and CI keep their own configuration. `.env` is ignored by Git; `.env.example` contains names only.

Optional overrides (defaults shown):

```dotenv
TMDB_BASE_URL=https://api.themoviedb.org/3
TMDB_IMAGE_BASE_URL=https://image.tmdb.org/t/p
TMDB_LANGUAGE=en-US
```

Without credentials the app still starts, but the movie list shows an error state and retry button. The API returns `503` for a missing configuration and `502` when TMDB cannot be reached.

## Configure PostgreSQL accounts

Guest mode needs no database. Registration, sign-in and personal libraries do. Add a PostgreSQL connection string to the same `.env` file:

```dotenv
DATABASE_URL=postgres://user:password@localhost:5432/movienote
```

Migrations are idempotent and run automatically when the API starts, so the first `npm run dev` or `npm start` creates the four tables. You can also run them explicitly:

```bash
npm run db:migrate
```

The session cookie is HttpOnly and SameSite=Strict. It gets the `Secure` flag automatically when `NODE_ENV=production`; set `SESSION_COOKIE_SECURE=true` only when a non-production environment is served over HTTPS. `AUTH_STORE=memory` is a test-only switch and is ignored in production.

Without `DATABASE_URL`, guests can still browse and use the Library, but `/api/auth/register`, `/api/auth/login` and other account routes return `503`.

## Run the application

```bash
npm run dev
```

This starts both apps together (output is prefixed with `[api]` and `[web]`):

- Frontend: http://localhost:5173
- Backend: http://localhost:3001 (try http://localhost:3001/api/version)

Both reload automatically when you save a file. Stop them with `Ctrl+C`.

Run only one app: `npm run dev -w apps/api` or `npm run dev -w apps/web`.

## Run the production build

```bash
npm run build
npm start
```

`npm start` runs the compiled API (`apps/api/dist/server.js`), which also serves the built frontend from `apps/web/dist`. Open http://localhost:3001: the whole app runs on one port, the same way it runs on a hosting platform. Set the port with `PORT` (hosting platforms do this for you) or `API_PORT`.

## Deploy to Render

MovieNote is one Node.js web service on Render. It uses your **existing
PostgreSQL database** through the `DATABASE_URL` environment variable. No new
database, no provider change and no repository-level Render configuration file
are needed.

**Registration fails with `Account storage is not configured` whenever
`DATABASE_URL` is missing or blank in the API process environment.** That is the
only condition that produces this error: `getPool()` throws
`DatabaseNotConfiguredError` before any query, and the auth/library routes
report `503` with that message. The API deliberately does this instead of
storing accounts in memory or in the browser. A local `.env` is gitignored, so
the value must be present in the deployed service's environment.

1. Keep the existing Render Web Service settings: build command
   `npm ci --include=dev && npm run build`, start command `npm start`, runtime
   Node.js 22.18 or newer. Render supplies `PORT`; do not set it manually.
2. Make sure `DATABASE_URL` in that service's Environment is the connection
   string of your existing Neon database (non-empty, no trailing whitespace).
   TLS with normal certificate verification is enabled automatically for Neon
   hosts; `DATABASE_SSL=true` can force it for other hosted providers. Keep
   `TMDB_ACCESS_TOKEN` (or `TMDB_API_KEY`) set as well. Never commit these values.
   The same service serves the frontend and `/api/*` on one origin, so no origin
   setting is needed. If a separate frontend origin is ever added, set
   `APP_ORIGIN` to its exact comma-separated origins to allow sign-in and
   Library writes from there.
3. Deploy. On startup the API runs the idempotent migrations automatically
   (`users`, `sessions`, `library_entries`, `viewing_history`). Check the logs
   for `API server listening on ...`. A migration failure is logged as
   `Database migration failed` and prevents the server from starting.
4. Verify by signing up in the deployed app, then redeploy and confirm the
   account and saved Library are still there. The same service serves the
   frontend and `/api/*` on one origin, so no CORS or separate frontend
   deployment is needed.

If registration still fails, open the service logs: the `503` response body
contains the actionable configuration error, and connection/SSL failures are
logged as migration or request errors.

## How the frontend talks to the backend

1. The React code calls `fetch('/api/version')` with a relative URL.
2. The request goes to the Vite dev server on port 5173.
3. Vite's proxy (`server.proxy` in `apps/web/vite.config.ts`) forwards everything under `/api` to `http://localhost:3001`.
4. Express answers and Vite passes the response back to the browser.

Because the browser only talks to one origin, you do not need CORS. **Rule:** every backend route must start with `/api`.

In production there is no Vite: Express serves the frontend itself, so the same relative URLs reach the API directly.

## All scripts

Run from the repository root.

| Command | What it does |
| --- | --- |
| `npm run dev` | Start backend and frontend in development mode |
| `npm run build` | Type check and build both apps (`apps/*/dist`) |
| `npm start` | Run the production build: API + built frontend on one port |
| `npm run lint` | Run ESLint in both apps |
| `npm run typecheck` | Run TypeScript checks in both apps and `e2e/` |
| `npm run test` | Run Vitest unit tests in both apps |
| `npm run test:e2e` | Run Playwright end-to-end tests |
| `npm run test:e2e:install` | Download the Chromium browser for Playwright (once) |
| `npm run db:migrate` | Create/update PostgreSQL account and library tables |
| `npm run verify` | lint + typecheck + test + build |

Per app: add `-w apps/web` or `-w apps/api`, for example `npm run test -w apps/api`.

Other app scripts: `npm run test:watch -w apps/web` (re-run tests on save), `npm run preview -w apps/web` (serve the built frontend), `npm run start -w apps/api` (run the built API from `dist/`).

## Unit tests (Vitest)

```bash
npm run test                        # both apps, once
npm run test -w apps/web            # frontend only
npm run test:watch -w apps/api      # backend, re-run on every save
```

- Test files live next to the code and end with `.test.ts` or `.test.tsx`.
- Backend example: `apps/api/src/server.test.ts` sends requests to the exported `app` with Supertest. No server is started. `apps/api/src/movies/tmdbMovieRepository.test.ts` injects a fake `fetch`, so the TMDB repository is tested without external requests. `apps/api/src/auth/auth.test.ts` uses the in-memory adapter for fast auth/library tests; `apps/api/src/auth/postgres.test.ts` runs the same flows against a real database when `DATABASE_URL` is set and is skipped otherwise.
- Frontend example: `apps/web/src/App.test.tsx` renders the component in a simulated browser (jsdom), replaces `fetch` with a mock and checks what the user sees.

To add a test, copy the structure of an existing test: `describe` → `it` → arrange, act, assert.

## End-to-end tests (Playwright)

Playwright opens a real browser and clicks through the running application.

```bash
npm run test:e2e:install   # once: downloads Chromium
npm run test:e2e
```

- `playwright.config.ts` starts a local TMDB fixture, the API and the frontend automatically and stops them afterwards. The fixture makes the suite deterministic and means no real TMDB request is made. The API also gets `AUTH_STORE=memory`, so auth/library browser tests are isolated from any local database. The servers use ports 3101 (API), 5174 (frontend) and 3999 (TMDB fixture); override them with `E2E_API_PORT`, `E2E_WEB_PORT` and `E2E_TMDB_PORT`.
- On Linux you may also need system libraries: `npx playwright install --with-deps chromium`.
- After a run, open the HTML report with `npx playwright show-report`. Failed tests keep a trace (`test-results/`) that you can open in the report.
- Debug interactively: `npx playwright test --ui` or `npx playwright test --headed`.
- Tests live in `e2e/*.spec.ts`. Keep E2E tests for important user flows; test details with unit tests.

## Troubleshooting

### `npm install` fails

- Check `node --version`. Node.js older than 22.18 is not supported; install the current LTS.
- Run the command from the repository root (the folder with the root `package.json`).
- Delete installed files and try again:
  ```bash
  rm -rf node_modules apps/*/node_modules
  npm install
  ```
  On Windows (PowerShell): `Remove-Item -Recurse -Force node_modules, apps/web/node_modules, apps/api/node_modules`. The `apps/*/node_modules` folders may not exist; that is fine.
- Behind a company or university proxy, npm may need proxy settings (`npm config set proxy ...`).

### A port is already in use

Errors such as `EADDRINUSE: address already in use :::3001` or `Port 5173 is already in use` mean another program uses the port — often an old `npm run dev` in another terminal or a different project.

- Stop the other process (`Ctrl+C` in its terminal), or find it:
  ```bash
  # macOS / Linux
  lsof -i :3001
  # Windows (PowerShell)
  Get-NetTCPConnection -LocalPort 3001 | Select-Object OwningProcess
  ```
- Or use other ports. Set the same variables for `dev` and `test:e2e`:
  ```bash
  API_PORT=4001 WEB_PORT=5174 npm run dev
  ```
  PowerShell: `$env:API_PORT=4001; $env:WEB_PORT=5174; npm run dev`

### "Account storage is not configured" when creating an account

This is a configuration error, not a bug in the account form. The API returns
`503` because `DATABASE_URL` is missing or blank in the **API process
environment**. Guest browsing still works.

1. Local: check that the repository-root `.env` (created from `.env.example`)
   contains a non-empty `DATABASE_URL` and that PostgreSQL is running. Restart
   `npm run dev` or `npm start` after changing it. Run `npm run db:migrate` to
   create the tables.
2. Render: set `DATABASE_URL` on the **web service** to the connection string of
   the existing Neon database, and leave the rest of the service configuration
   as it is. Redeploy.
3. If the value is set but requests fail differently, check the service logs for
   connection or SSL errors. Hosted connection strings that require TLS are
   detected automatically; `DATABASE_SSL=true` can force it.

### The page says "Cannot reach the API"

- Is the backend running? Look for `[api] API server listening on http://localhost:3001` in the terminal. Start everything with `npm run dev`, not only the frontend.
- Open http://localhost:3001/api/version directly. If it fails, the problem is in the backend: read the `[api]` output.
- If the backend works but the page does not, check that your route starts with `/api` and that the frontend uses a relative URL (`/api/...`, not `http://localhost:3001/...`).
- Open the browser DevTools → Network tab and inspect the failing request (status code and response).

### Changes do not appear

- Frontend changes appear on save. Try a hard reload (`Ctrl+Shift+R` / `Cmd+Shift+R`).
- After changing `vite.config.ts`, `package.json` or installing a package, restart `npm run dev`.

### Tests fail

- Read the first error message: it shows the expected and the actual value.
- Run one app or one file: `npm run test -w apps/web -- App.test.tsx`.
- Use watch mode while fixing: `npm run test:watch -w apps/web`.
- A frontend test cannot find an element: use `await screen.findBy...` for content that appears after a request, and check the exact text or role.

### Playwright fails

- `Executable doesn't exist` → run `npm run test:e2e:install`.
- `Timed out waiting ... from config.webServer` → a server did not start. Run `npm run dev` and read the errors, and check that no other project is using the E2E ports 3101/5174/3999.
- Tests run against the wrong application → another project's server is running on the same port and Playwright reused it. Stop it, or use different ports (see above).

### Type or lint errors

- `npm run typecheck` and `npm run lint` print the file and line. Fix the first error first; later ones are often caused by it.
- Backend import errors (`Cannot find module './routes'`): relative imports in `apps/api` need the `.ts` extension, e.g. `./routes.ts`.

### OpenCode cannot use a model

- Run `/connect` and check that a provider is connected, then pick a model with `/models`.
- `Model unavailable` or a payment request: the free model was removed, is not available in your region, or is no longer free. Pick another one.
- Check `opencode --version` and your internet connection.
- Logs: `~/.local/share/opencode/log/opencode.log`.

### A free model hit its limit

- Wait (limits are often daily) or switch to another free model with `/models`.
- Save requests: start a new session (`/new`) for each task, write specific prompts, attach only the files that matter (`@file`).

### The agent wrote broken or incomplete code

This is normal. Run the checks, give the agent the **exact** error, make the step smaller, undo with `/undo` or `git restore .`, start a fresh session with `/new`, or try another model. More tips: [docs/guide/06-build-the-mvp.md](guide/06-build-the-mvp.md#64-when-the-agent-gets-stuck).
