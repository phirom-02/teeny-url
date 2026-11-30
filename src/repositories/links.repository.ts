import { and, count, desc, eq } from 'drizzle-orm';
import { db } from '../db/client.ts';
import { type LinkRow, links } from '../db/schema.ts';

function ownedBy(apiKeyId: string, code: string) {
  return and(eq(links.code, code), eq(links.apiKeyId, apiKeyId));
}

export async function insertLink(values: typeof links.$inferInsert): Promise<LinkRow> {
  const [row] = await db.insert(links).values(values).returning();
  if (!row) throw new Error('INSERT ... RETURNING returned no row');
  return row;
}

export async function findLinksByApiKey(
  apiKeyId: string,
  { limit, offset }: { limit: number; offset: number },
): Promise<{ rows: LinkRow[]; total: number }> {
  const byKey = eq(links.apiKeyId, apiKeyId);
  const [rows, [totals]] = await Promise.all([
    db
      .select()
      .from(links)
      .where(byKey)
      .orderBy(desc(links.createdAt), desc(links.id))
      .limit(limit)
      .offset(offset),
    db.select({ total: count() }).from(links).where(byKey),
  ]);
  return { rows, total: totals?.total ?? 0 };
}

export async function findOwnedLink(apiKeyId: string, code: string): Promise<LinkRow | null> {
  const [row] = await db.select().from(links).where(ownedBy(apiKeyId, code)).limit(1);
  return row ?? null;
}

export async function updateOwnedLink(
  apiKeyId: string,
  code: string,
  values: { isActive: boolean },
): Promise<LinkRow | null> {
  const [row] = await db.update(links).set(values).where(ownedBy(apiKeyId, code)).returning();
  return row ?? null;
}

export async function deleteOwnedLink(apiKeyId: string, code: string): Promise<boolean> {
  const deleted = await db.delete(links).where(ownedBy(apiKeyId, code)).returning({ id: links.id });
  return deleted.length > 0;
}

export async function findActiveTargetByCode(code: string): Promise<string | null> {
  const [row] = await db
    .select({ targetUrl: links.targetUrl })
    .from(links)
    .where(and(eq(links.code, code), eq(links.isActive, true)))
    .limit(1);
  return row?.targetUrl ?? null;
}
