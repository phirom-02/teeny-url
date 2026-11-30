import type { RequestHandler } from 'express';
import { logger } from '../lib/logger.ts';
import { buildHealthResponse, pingDatabase } from '../services/health.service.ts';

export const getHealthHandler: RequestHandler = async (req, res) => {
  let dbUp = true;
  try {
    await pingDatabase();
  } catch (err) {
    dbUp = false;
    (req.log ?? logger).warn({ err }, 'Health check: database unreachable');
  }

  const body = buildHealthResponse(dbUp);
  res
    .status(dbUp ? 200 : 503)
    .set('Cache-Control', 'no-store')
    .json(body);
};
