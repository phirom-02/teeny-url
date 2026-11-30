import { Router } from 'express';
import {
  followLinkHandler,
  linkNotFoundHandler,
  passOptionsThrough,
  skipNonCodes,
} from '../controllers/redirect.controller.ts';
import { redirectRateLimit } from '../middleware/rate-limit.ts';
import { jsonCsp } from '../middleware/security.ts';

/** Mounted after the API and docs: `GET /:code` matches any single path segment. */
export const redirectRouter = Router();

redirectRouter
  .route('/:code')
  .options(passOptionsThrough)
  .get(skipNonCodes, redirectRateLimit, followLinkHandler, jsonCsp, linkNotFoundHandler);
