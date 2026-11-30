import { and, eq, sql } from 'drizzle-orm';
import { db } from '../db/client.ts';
import { clicks, links } from '../db/schema.ts';

type CountRow = { clicks: number | string };

/**
 * Atomically increments `links.click_count`, updates `last_clicked_at`, and inserts a click row.
 * Returns the target URL for active links, or null when missing or inactive.
 */
export async function recordClickTransaction(
  code: string,
  data: { referrer: string | null; userAgent: string | null },
): Promise<string | null> {
  return db.transaction(async (tx) => {
    const [link] = await tx
      .update(links)
      .set({ clickCount: sql`${links.clickCount} + 1`, lastClickedAt: sql`now()` })
      .where(and(eq(links.code, code), eq(links.isActive, true)))
      .returning({ id: links.id, targetUrl: links.targetUrl });
    if (!link) return null;

    await tx.insert(clicks).values({
      linkId: link.id,
      referrer: data.referrer,
      userAgent: data.userAgent,
    });
    return link.targetUrl;
  });
}

/** One row per UTC day for the last `days` days (today included), zero-filled, oldest first. */
export async function findDailyClickCounts(
  linkId: string,
  days: number,
): Promise<Array<CountRow & { date: string }>> {
  // Clicks are pre-filtered with a sargable range on (link_id, clicked_at) before bucketing.
  const result = await db.execute<CountRow & { date: string }>(sql`
    WITH bounds AS (
      SELECT (now() AT TIME ZONE 'UTC')::date AS today
    ),
    days AS (
      SELECT b.today - g.n AS day
      FROM bounds b, generate_series(${days - 1}::int, 0, -1) AS g(n)
    ),
    daily AS (
      SELECT (c.clicked_at AT TIME ZONE 'UTC')::date AS day, count(*) AS clicks
      FROM ${clicks} c, bounds b
      WHERE c.link_id = ${linkId}::uuid
        AND c.clicked_at >= ((b.today - ${days - 1}::int)::timestamp AT TIME ZONE 'UTC')
      GROUP BY 1
    )
    SELECT to_char(d.day, 'YYYY-MM-DD') AS date, coalesce(daily.clicks, 0) AS clicks
    FROM days d
    LEFT JOIN daily ON daily.day = d.day
    ORDER BY d.day
  `);
  return result.rows;
}

/** Top referrers across all time; NULL referrers merge with `directLabel`. */
export async function findTopReferrers(
  linkId: string,
  limit: number,
  directLabel: string,
): Promise<Array<CountRow & { referrer: string }>> {
  // Grouping by the coalesced label (ordinal 1) merges NULL with a literal "direct" host.
  // COLLATE "C" makes the tie-break a plain byte order, independent of the database locale.
  const result = await db.execute<CountRow & { referrer: string }>(sql`
    SELECT coalesce(referrer, ${directLabel}::text) COLLATE "C" AS referrer,
           count(*) AS clicks
    FROM ${clicks}
    WHERE link_id = ${linkId}::uuid
    GROUP BY 1
    ORDER BY 2 DESC, 1 ASC
    LIMIT ${limit}::int
  `);
  return result.rows;
}
