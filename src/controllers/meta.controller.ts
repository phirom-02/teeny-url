import type { RequestHandler } from 'express';
import pkg from '../../package.json' with { type: 'json' };
import { currentKey } from '../middleware/auth.ts';
import type { RootResponse } from '../validations/common.validation.ts';
import type { MeResponse } from '../validations/keys.validation.ts';

/** `GET /api` — and `GET /` when the web UI isn't mounted. Public. */
export const getServiceInfoHandler: RequestHandler = (_req, res) => {
  const body: RootResponse = { name: 'Teeny-URL', version: pkg.version, docs: '/docs' };
  res.json(body);
};

export const getMeHandler: RequestHandler = (req, res) => {
  const { name, prefix } = currentKey(req);
  const body: MeResponse = { name, prefix };
  res.json(body);
};
