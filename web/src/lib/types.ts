/**
 * Type-only re-exports of the API's Zod contracts. Kept type-only so the web bundle never imports
 * server runtime code.
 */
export type { ValidationIssue } from '../../../src/middleware/error-handler.ts';
export type { ErrorResponse } from '../../../src/validations/common.validation.ts';
export type {
  CreateSessionBody,
  MeResponse as Me,
} from '../../../src/validations/keys.validation.ts';
export type {
  CreateLinkBody,
  Link,
  LinkList,
  UpdateLinkBody,
} from '../../../src/validations/links.validation.ts';
export type { LinkStats } from '../../../src/validations/stats.validation.ts';
