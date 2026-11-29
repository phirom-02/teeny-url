import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

function readLocalTestDatabaseUrl(): string | undefined {
  try {
    const parsed = parseEnv(readFileSync('env/local.env', 'utf8'));
    return parsed.TEST_DATABASE_URL || undefined;
  } catch {
    return undefined;
  }
}

/** Environment for the test run. Applied by vitest (`test.env`) before any app module is imported. */
export const TEST_ENV = {
  NODE_ENV: 'test',
  DATABASE_URL:
    process.env.TEST_DATABASE_URL ??
    readLocalTestDatabaseUrl() ??
    'postgres://teeny:teeny@localhost:5432/teeny_url_test',
  BASE_URL: 'http://localhost:3000',
  LOG_LEVEL: 'silent',
} as const;
