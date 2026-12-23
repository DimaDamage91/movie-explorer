import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import path from 'node:path';
import { packageRoot } from './paths.ts';

// Node.js has no built-in .env loading for application code, so load the local
// files explicitly. Variables provided by the environment (CI, hosting) win,
// because process.loadEnvFile does not overwrite existing values.
for (const envPath of [path.resolve(packageRoot, '../../.env'), path.join(packageRoot, '.env')]) {
  if (existsSync(envPath)) loadEnvFile(envPath);
}
