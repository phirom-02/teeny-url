import { pingDatabaseQuery } from '../repositories/health.repository.ts';
import type { HealthResponse } from '../validations/common.validation.ts';

/** A health probe should answer fast even when the database hangs. */
const DB_PING_TIMEOUT_MS = 2_000;

export async function pingDatabase(): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error('Database ping timed out')), DB_PING_TIMEOUT_MS);
  });
  try {
    await Promise.race([pingDatabaseQuery(), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

export function buildHealthResponse(dbUp: boolean): HealthResponse {
  return dbUp
    ? { status: 'ok', db: 'up', uptime: process.uptime() }
    : { status: 'degraded', db: 'down', uptime: process.uptime() };
}
