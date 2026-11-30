import { sql } from 'drizzle-orm';
import { db } from '../db/client.ts';

export async function pingDatabaseQuery(): Promise<void> {
  await db.execute(sql`select 1`);
}
