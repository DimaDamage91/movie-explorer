import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Express } from 'express';
import { registerAuthRoutes } from './features/auth/routes.ts';
import { registerLibraryRoutes } from './features/library/routes.ts';
import { registerMoviesRoutes } from './features/movies/routes.ts';
import { packageInfoPath, webDistDir } from './config/paths.ts';
import { runMigrations } from './db/migrate.ts';
import { requireTrustedOrigin } from './middleware/requireTrustedOrigin.ts';

interface PackageInfo {
  name: string;
  version: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isPackageInfo(value: unknown): value is PackageInfo {
  return (
    isRecord(value) &&
    typeof value.name === 'string' &&
    typeof value.version === 'string'
  );
}

// Read the name and version from apps/api/package.json.
// The relative URL works both from src/ (development) and dist/ (production build).
const packageInfoValue: unknown = JSON.parse(readFileSync(packageInfoPath, 'utf8'));
if (!isPackageInfo(packageInfoValue)) {
  throw new Error('Invalid apps/api/package.json: expected name and version');
}
const packageInfo = packageInfoValue;

// The Express app is exported so tests can call it without opening a network port.
export const app = express();

// Check state-changing requests before parsing their bodies. This protects
// every /api write endpoint, including future ones, from cross-site requests.
app.use('/api', requireTrustedOrigin);

// Parse JSON request bodies (needed as soon as you add POST/PUT endpoints).
app.use(express.json());

registerAuthRoutes(app);
registerLibraryRoutes(app);
registerMoviesRoutes(app);

app.get('/api/version', (_request, response) => {
  response.json({ name: packageInfo.name, version: packageInfo.version });
});

// Production: serve the built frontend (apps/web/dist) from Express, so the whole
// application runs as one service on one port. Unknown /api routes still return 404,
// every other GET request gets index.html (the React app decides what to show).
// In development Vite serves the frontend instead, so this is not used there.
export function serveFrontend(target: Express, distDir: string) {
  target.use(express.static(distDir));
  target.use((request, response, next) => {
    if (request.method !== 'GET' || request.path.startsWith('/api')) {
      next();
      return;
    }
    response.sendFile(path.join(distDir, 'index.html'));
  });
}

// Start the HTTP server only when this file is run directly
// (`npm run dev` / `npm start`), not when it is imported by tests.
if (import.meta.main) {
  // Hosting platforms usually pass the port in PORT. Locally API_PORT or 3001 is used.
  const port = Number(process.env.PORT) || Number(process.env.API_PORT) || 3001;

  // Serve the frontend only from the production build (`npm run build`, then `npm start`
  // runs dist/server.js). `npm run dev` runs src/server.ts and leaves the frontend to Vite.
  const runningBuild = path.basename(path.dirname(fileURLToPath(import.meta.url))) === 'dist';
  const webDist = webDistDir;
  if (runningBuild && existsSync(path.join(webDist, 'index.html'))) {
    serveFrontend(app, webDist);
    console.log(`Serving the frontend from ${webDist}`);
  }

  if (!process.env.DATABASE_URL) {
    console.warn(
      'DATABASE_URL is not set. Guest mode works, but account and personal-library routes will return 503 until PostgreSQL is configured.',
    );
  }

  // Idempotent migrations run before the server accepts requests when a real
  // PostgreSQL connection string is configured.
  runMigrations()
    .then(() => {
      app.listen(port, (error) => {
        // Express 5 reports startup problems here, for example "port already in use".
        if (error) throw error;

        console.log(`API server listening on http://localhost:${port}`);
      });
    })
    .catch((error: unknown) => {
      console.error('Database migration failed', error);
      process.exitCode = 1;
    });
}
