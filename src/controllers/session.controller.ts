import type { RequestHandler } from 'express';
import { assertSameOrigin, clearSessionCookie, setSessionCookie } from '../lib/cookies.ts';
import { AppError, ERROR_CODE } from '../lib/errors.ts';
import { authenticate } from '../services/api-keys.service.ts';
import { CreateSessionBody, type MeResponse } from '../validations/keys.validation.ts';

export const createSessionHandler: RequestHandler = async (req, res) => {
  assertSameOrigin(req);

  const { key } = CreateSessionBody.parse(req.body);
  const authenticated = await authenticate(key);
  if (!authenticated) {
    res.set('WWW-Authenticate', 'Bearer error="invalid_token"');
    throw new AppError(
      ERROR_CODE.UNAUTHORIZED,
      'That API key wasn’t recognized or has been revoked.',
    );
  }

  setSessionCookie(req, res, key);
  res.set('Cache-Control', 'private, no-store');
  const body: MeResponse = { name: authenticated.name, prefix: authenticated.prefix };
  res.status(200).json(body);
};

export const deleteSessionHandler: RequestHandler = (req, res) => {
  assertSameOrigin(req);
  clearSessionCookie(req, res);
  res.set('Cache-Control', 'private, no-store');
  res.status(204).end();
};
