import { Router } from 'express';
import { getMeHandler, getServiceInfoHandler } from '../controllers/meta.controller.ts';
import { requireApiKey } from '../middleware/auth.ts';

/** Mounted at `/api`: service info and the caller's own key. */
export const metaRouter = Router();

metaRouter.get('/', getServiceInfoHandler);
metaRouter.get('/me', requireApiKey, getMeHandler);
