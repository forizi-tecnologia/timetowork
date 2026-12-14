import { Router } from 'express';
import { WorkScheduleRepository, type IWorkScheduleRepository } from '../schedules/schedules.repository';
import { WorkSessionController } from './sessions.controller';
import { WorkSessionRepository, type IWorkSessionRepository } from './sessions.repository';
import { WorkSessionService } from './sessions.service';

export function createSessionsRouter(
  sessionRepository?: IWorkSessionRepository,
  scheduleRepository?: IWorkScheduleRepository,
): Router {
  const router = Router();
  const resolvedSessionRepo = sessionRepository ?? new WorkSessionRepository();
  const resolvedScheduleRepo = scheduleRepository ?? new WorkScheduleRepository();
  const service = new WorkSessionService(resolvedSessionRepo, resolvedScheduleRepo);
  const controller = new WorkSessionController(service);

  router.get('/balance', controller.getBalance);
  router.post('/auto-end/reconcile', controller.reconcileAutoEnd);
  router.post('/:workDate/activity', controller.recordActivity);
  router.post('/:workDate/auto-end/confirm', controller.confirmAutoEnd);
  router.get('/:workDate', controller.getByDate);
  router.put('/:workDate', controller.upsertByDate);
  router.delete('/:workDate/events/:eventKey', controller.clearEventCascade);

  return router;
}
