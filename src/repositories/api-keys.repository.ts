import { and, desc, eq, isNull, lt, or, sql } from 'drizzle-orm';
import { db } from '../db/client.ts';
import { type ApiKeyRow, apiKeys } from '../db/schema.ts';
import type { AuthenticatedKey } from '../types/express.d.ts';

export async function insertApiKey(values: {
  name: string;
  prefix: string;
  keyHash: string;
}): Promise<ApiKeyRow> {
  const [apiKey] = await db.insert(apiKeys).values(values).returning();
  if (!apiKey) throw new Error('Insert into api_keys returned no row');
  return apiKey;
}

export async function findAllApiKeys(): Promise<ApiKeyRow[]> {
  return db.select().from(apiKeys).orderBy(desc(apiKeys.createdAt), desc(apiKeys.id));
}

export async function findActiveApiKeyIdsByPrefix(
  prefix: string,
  limit: number,
): Promise<Array<{ id: string }>> {
  return db
    .select({ id: apiKeys.id })
    .from(apiKeys)
    .where(and(eq(apiKeys.prefix, prefix), isNull(apiKeys.revokedAt)))
    .limit(limit);
}

export async function revokeActiveApiKeyById(id: string): Promise<ApiKeyRow | null> {
  const [revoked] = await db
    .update(apiKeys)
    .set({ revokedAt: sql`now()` })
    .where(and(eq(apiKeys.id, id), isNull(apiKeys.revokedAt)))
    .returning();
  return revoked ?? null;
}

export async function findActiveApiKeyByHash(keyHash: string): Promise<AuthenticatedKey | null> {
  const [key] = await db
    .select({ id: apiKeys.id, name: apiKeys.name, prefix: apiKeys.prefix })
    .from(apiKeys)
    .where(and(eq(apiKeys.keyHash, keyHash), isNull(apiKeys.revokedAt)))
    .limit(1);
  return key ?? null;
}

/** Throttled to once a minute so concurrent requests with one key don't queue on the row lock. */
export function touchApiKeyLastUsed(id: string): Promise<unknown> {
  return db
    .update(apiKeys)
    .set({ lastUsedAt: sql`now()` })
    .where(
      and(
        eq(apiKeys.id, id),
        or(isNull(apiKeys.lastUsedAt), lt(apiKeys.lastUsedAt, sql`now() - interval '1 minute'`)),
      ),
    );
}
