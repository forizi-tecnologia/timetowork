import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { createHealthRouter } from './modules/health/health.routes';
import type { IHealthRepository } from './modules/health/health.repository';
import { createScheduleRouter } from './modules/schedules/schedules.routes';
import type { IWorkScheduleRepository } from './modules/schedules/schedules.repository';
import { createSessionsRouter } from './modules/sessions/sessions.routes';
import type { IWorkSessionRepository } from './modules/sessions/sessions.repository';
import {
  createSessionTimeOffRouter,
  createTimeOffRouter,
} from './modules/time-off/time-off.routes';
import type { ITimeOffRepository } from './modules/time-off/time-off.repository';
import { env } from './shared/config/env';
import { errorHandler, notFoundHandler } from './shared/middleware/errorHandler';
import { createUserContextMiddleware } from './shared/middleware/userContext';

export interface AppDependencies {
  healthRepository?: IHealthRepository;
  scheduleRepository?: IWorkScheduleRepository;
  sessionRepository?: IWorkSessionRepository;
  timeOffRepository?: ITimeOffRepository;
  resolveDefaultUserId?: () => Promise<string>;
}

export function createApp(deps: AppDependencies = {}): Express {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.corsOrigin,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.use('/api/health', createHealthRouter(deps.healthRepository));

  const userContext = createUserContextMiddleware(deps.resolveDefaultUserId);
  app.use('/api/schedule', userContext, createScheduleRouter(deps.scheduleRepository));
  app.use(
    '/api/sessions/:workDate/time-off',
    userContext,
    createSessionTimeOffRouter(deps.timeOffRepository, deps.sessionRepository),
  );
  app.use(
    '/api/sessions',
    userContext,
    createSessionsRouter(deps.sessionRepository, deps.scheduleRepository),
  );
  app.use(
    '/api/time-off',
    userContext,
    createTimeOffRouter(deps.timeOffRepository, deps.sessionRepository),
  );

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
