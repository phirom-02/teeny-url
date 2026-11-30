import { Router } from 'express';
import {
  createLinkHandler,
  deleteLinkHandler,
  getLinkHandler,
  getLinkStatsHandler,
  listLinksHandler,
  updateLinkHandler,
} from '../controllers/links.controller.ts';
import { requireApiKey } from '../middleware/auth.ts';

/** Mounted at `/api`. Auth is scoped to `/links*` so unknown `/api/*` paths still 404. */
export const linksRouter = Router();

linksRouter.use('/links', requireApiKey);

linksRouter.post('/links', createLinkHandler);
linksRouter.get('/links', listLinksHandler);
linksRouter.get('/links/:code', getLinkHandler);
linksRouter.patch('/links/:code', updateLinkHandler);
linksRouter.delete('/links/:code', deleteLinkHandler);
linksRouter.get('/links/:code/stats', getLinkStatsHandler);
