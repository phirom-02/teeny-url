import { Router } from 'express';
import { createSessionHandler, deleteSessionHandler } from '../controllers/session.controller.ts';

/** Mounted at `/api`: browser UI session cookie lifecycle (`POST`/`DELETE /api/session`). */
export const sessionRouter = Router();

sessionRouter.post('/session', createSessionHandler);
sessionRouter.delete('/session', deleteSessionHandler);
