import { Router } from 'express';
import { AuditLogRepository, type IAuditLogRepository } from '../audit/audit.repository';
import { WorkScheduleRepository, type IWorkScheduleRepository } from '../schedules/schedules.repository';
import { WorkSessionRepository, type IWorkSessionRepository } from '../sessions/sessions.repository';
import { SnackBreakController } from './snack-breaks.controller';
import { SnackBreakRepository, type ISnackBreakRepository } from './snack-breaks.repository';
import { SnackBreakService } from './snack-breaks.service';

function buildController(
  snackBreakRepository?: ISnackBreakRepository,
  sessionRepository?: IWorkSessionRepository,
  scheduleRepository?: IWorkScheduleRepository,
  auditLogRepository?: IAuditLogRepository,
): SnackBreakController {
  const service = new SnackBreakService(
    snackBreakRepository ?? new SnackBreakRepository(),
    sessionRepository ?? new WorkSessionRepository(),
    scheduleRepository ?? new WorkScheduleRepository(),
    auditLogRepository ?? new AuditLogRepository(),
  );

  return new SnackBreakController(service);
}

export function createSessionSnackBreaksRouter(
  snackBreakRepository?: ISnackBreakRepository,
  sessionRepository?: IWorkSessionRepository,
  scheduleRepository?: IWorkScheduleRepository,
  auditLogRepository?: IAuditLogRepository,
): Router {
  const router = Router({ mergeParams: true });
  const controller = buildController(
    snackBreakRepository,
    sessionRepository,
    scheduleRepository,
    auditLogRepository,
  );

  router.post('/start', controller.start);
  router.post('/:id/stop', controller.stop);

  return router;
}

export function createSnackBreaksRouter(
  snackBreakRepository?: ISnackBreakRepository,
  sessionRepository?: IWorkSessionRepository,
  scheduleRepository?: IWorkScheduleRepository,
  auditLogRepository?: IAuditLogRepository,
): Router {
  const router = Router();
  const controller = buildController(
    snackBreakRepository,
    sessionRepository,
    scheduleRepository,
    auditLogRepository,
  );

  router.patch('/:id', controller.update);
  router.delete('/:id', controller.remove);

  return router;
}
