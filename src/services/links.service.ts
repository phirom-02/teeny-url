import type { LinkRow } from '../db/schema.ts';
import { env } from '../env.ts';
import { AppError, ERROR_CODE } from '../lib/errors.ts';
import { generateShortCode } from '../lib/short-code.ts';
import { isSelfReferential } from '../lib/url.ts';
import {
  deleteOwnedLink,
  findLinksByApiKey,
  findOwnedLink,
  insertLink,
  updateOwnedLink,
} from '../repositories/links.repository.ts';
import {
  type CreateLinkBody,
  type Link,
  type ListLinksQuery,
  RESERVED_CODES,
  type UpdateLinkBody,
} from '../validations/links.validation.ts';

/** Generated-code collisions are astronomically rare; this only guards against a hot loop. */
const MAX_CODE_ATTEMPTS = 5;
const PG_UNIQUE_VIOLATION = '23505';

function propOf(value: unknown, key: 'code' | 'cause'): unknown {
  return typeof value === 'object' && value !== null && key in value
    ? (value as Record<typeof key, unknown>)[key]
    : undefined;
}

/** Detects a Postgres unique violation, whether raw from `pg` or wrapped by Drizzle (`.cause`). */
function isUniqueViolation(err: unknown): boolean {
  return (
    propOf(err, 'code') === PG_UNIQUE_VIOLATION ||
    propOf(propOf(err, 'cause'), 'code') === PG_UNIQUE_VIOLATION
  );
}

function linkNotFound(): AppError {
  return new AppError(ERROR_CODE.NOT_FOUND, 'Link not found');
}

/** Serializes a DB row into the public `Link` contract. */
export function toLink(row: LinkRow): Link {
  return {
    code: row.code,
    shortUrl: `${env.BASE_URL}/${row.code}`,
    targetUrl: row.targetUrl,
    isCustom: row.isCustom,
    isActive: row.isActive,
    clickCount: row.clickCount,
    lastClickedAt: row.lastClickedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function createLink(apiKeyId: string, input: CreateLinkBody): Promise<LinkRow> {
  if (isSelfReferential(input.url)) {
    throw new AppError(ERROR_CODE.VALIDATION_ERROR, 'Invalid request', [
      { path: 'url', message: 'URL must not point to this service' },
    ]);
  }

  if (input.alias !== undefined) {
    try {
      return await insertLink({
        apiKeyId,
        code: input.alias,
        targetUrl: input.url,
        isCustom: true,
      });
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new AppError(ERROR_CODE.ALIAS_TAKEN, `Alias "${input.alias}" is already taken`);
      }
      throw err;
    }
  }

  for (let attempt = 1; attempt <= MAX_CODE_ATTEMPTS; attempt++) {
    try {
      const code = generateShortCode();
      // A random code that spells a reserved word (e.g. "account") would be unreachable.
      if (RESERVED_CODES.includes(code.toLowerCase())) continue;
      return await insertLink({ apiKeyId, code, targetUrl: input.url });
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
    }
  }
  throw new AppError(ERROR_CODE.INTERNAL_ERROR, 'Could not allocate a short code');
}

/** The caller's links, newest first. */
export async function listLinks(
  apiKeyId: string,
  pagination: ListLinksQuery,
): Promise<{ rows: LinkRow[]; total: number }> {
  return findLinksByApiKey(apiKeyId, pagination);
}

/** A link owned by `apiKeyId`. Missing and foreign-owned links are both `NOT_FOUND`. */
export async function getOwnedLink(apiKeyId: string, code: string): Promise<LinkRow> {
  const row = await findOwnedLink(apiKeyId, code);
  if (!row) throw linkNotFound();
  return row;
}

/** Updates a link owned by `apiKeyId` (e.g. activate/deactivate). Same `NOT_FOUND` rules as above. */
export async function updateLink(
  apiKeyId: string,
  code: string,
  input: UpdateLinkBody,
): Promise<LinkRow> {
  const row = await updateOwnedLink(apiKeyId, code, { isActive: input.isActive });
  if (!row) throw linkNotFound();
  return row;
}

/** Deletes a link owned by `apiKeyId` (its clicks cascade). Same `NOT_FOUND` rules as above. */
export async function deleteLink(apiKeyId: string, code: string): Promise<void> {
  const deleted = await deleteOwnedLink(apiKeyId, code);
  if (!deleted) throw linkNotFound();
}
