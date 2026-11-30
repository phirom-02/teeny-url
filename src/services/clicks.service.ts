import type { LinkRow } from '../db/schema.ts';
import {
  findDailyClickCounts,
  findTopReferrers,
  recordClickTransaction,
} from '../repositories/clicks.repository.ts';
import { findActiveTargetByCode } from '../repositories/links.repository.ts';
import {
  DIRECT_REFERRER,
  type LinkStats,
  STATS_DAYS,
  TOP_REFERRERS_LIMIT,
} from '../validations/stats.validation.ts';

const MAX_USER_AGENT_LENGTH = 512;
/** Longest valid DNS name; caps what an arbitrary `Referer` header can make us store. */
const MAX_REFERRER_HOST_LENGTH = 253;

export interface ClickContext {
  referrer?: string;
  userAgent?: string;
}

/** Only the referrer's hostname is kept: privacy-friendly and aggregates well. */
function referrerHost(referrer: string | undefined): string | null {
  if (!referrer) return null;
  const host = URL.parse(referrer)?.hostname.toLowerCase();
  return host ? host.slice(0, MAX_REFERRER_HOST_LENGTH) : null;
}

function truncateUserAgent(userAgent: string | undefined): string | null {
  return userAgent ? userAgent.slice(0, MAX_USER_AGENT_LENGTH) : null;
}

/**
 * Counts a click and returns the link's target URL, or null when the code doesn't exist or is
 * inactive. The counter update and the click insert happen in one transaction.
 */
export async function recordClick(
  code: string,
  { referrer, userAgent }: ClickContext = {},
): Promise<string | null> {
  return recordClickTransaction(code, {
    referrer: referrerHost(referrer),
    userAgent: truncateUserAgent(userAgent),
  });
}

/** Resolves an active code to its target URL without recording a click (e.g. for `HEAD`). */
export async function findTarget(code: string): Promise<string | null> {
  return findActiveTargetByCode(code);
}

export async function getLinkStats(link: LinkRow): Promise<LinkStats> {
  const [byDay, referrers] = await Promise.all([
    findDailyClickCounts(link.id, STATS_DAYS),
    findTopReferrers(link.id, TOP_REFERRERS_LIMIT, DIRECT_REFERRER),
  ]);

  return {
    code: link.code,
    totalClicks: link.clickCount,
    lastClickedAt: link.lastClickedAt?.toISOString() ?? null,
    clicksByDay: byDay.map((r) => ({ date: r.date, clicks: Number(r.clicks) })),
    topReferrers: referrers.map((r) => ({ referrer: r.referrer, clicks: Number(r.clicks) })),
  };
}
