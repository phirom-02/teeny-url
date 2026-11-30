import { Router } from 'express';
import {
  docsCsp,
  getOpenApiHandler,
  OPENAPI_PATH,
  renderDocsHandler,
  setCspNonce,
} from '../controllers/docs.controller.ts';
import { jsonCsp } from '../middleware/security.ts';

export const docsRouter = Router();

docsRouter.get(OPENAPI_PATH, jsonCsp, getOpenApiHandler);
docsRouter.get('/docs', setCspNonce, docsCsp, renderDocsHandler);
