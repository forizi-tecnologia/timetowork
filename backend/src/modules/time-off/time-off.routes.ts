import { Router } from 'express';
import { WorkSessionRepository, type IWorkSessionRepository } from '../sessions/sessions.repository';
import { TimeOffController } from './time-off.controller';
import { TimeOffRepository, type ITimeOffRepository } from './time-off.repository';
import { TimeOffService } from './time-off.service';

export function createSessionTimeOffRouter(
  timeOffRepository?: ITimeOffRepository,
  sessionRepository?: IWorkSessionRepository,
): Router {
  const router = Router({ mergeParams: true });
  const resolvedTimeOffRepo = timeOffRepository ?? new TimeOffRepository();
  const resolvedSessionRepo = sessionRepository ?? new WorkSessionRepository();
  const service = new TimeOffService(resolvedTimeOffRepo, resolvedSessionRepo);
  const controller = new TimeOffController(service);

  router.post('/', controller.create);

  return router;
}

export function createTimeOffRouter(
  timeOffRepository?: ITimeOffRepository,
  sessionRepository?: IWorkSessionRepository,
): Router {
  const router = Router();
  const resolvedTimeOffRepo = timeOffRepository ?? new TimeOffRepository();
  const resolvedSessionRepo = sessionRepository ?? new WorkSessionRepository();
  const service = new TimeOffService(resolvedTimeOffRepo, resolvedSessionRepo);
  const controller = new TimeOffController(service);

  router.put('/:entryId', controller.update);
  router.delete('/:entryId', controller.remove);

  return router;
}
