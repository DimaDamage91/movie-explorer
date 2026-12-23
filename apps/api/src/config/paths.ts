import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Resolved relative to this file so the same paths work when Node runs src/*.ts
// directly in development and when the compiled dist/*.js runs in production.
export const packageRoot = fileURLToPath(new URL('../../', import.meta.url));
export const migrationsDir = path.join(packageRoot, 'db', 'migrations');
export const webDistDir = fileURLToPath(new URL('../../../web/dist', import.meta.url));
export const packageInfoPath = path.join(packageRoot, 'package.json');
