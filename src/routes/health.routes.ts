import { Router } from 'express';
import { getHealthHandler } from '../controllers/health.controller.ts';
import { jsonCsp } from '../middleware/security.ts';

export const healthRouter = Router();

healthRouter.get('/health', jsonCsp, getHealthHandler);
