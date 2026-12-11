import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import { fileURLToPath } from 'node:url';

// Node.js has no built-in .env loading for application code, so load the local
// files explicitly. Variables provided by the environment (CI, hosting) win,
// because process.loadEnvFile does not overwrite existing values.
for (const relativePath of ['../../../.env', '../.env']) {
  const envPath = fileURLToPath(new URL(relativePath, import.meta.url));
  if (existsSync(envPath)) loadEnvFile(envPath);
}
