import { Router } from 'express';
import type { ITransactionManager } from '../../shared/database/transaction';
import { AuditLogRepository, type IAuditLogRepository } from '../audit/audit.repository';
import { WorkScheduleRepository, type IWorkScheduleRepository } from '../schedules/schedules.repository';
import { WorkSessionController } from './sessions.controller';
import { WorkSessionRepository, type IWorkSessionRepository } from './sessions.repository';
import { WorkSessionService } from './sessions.service';

export function createSessionsRouter(
  sessionRepository?: IWorkSessionRepository,
  scheduleRepository?: IWorkScheduleRepository,
  auditLogRepository?: IAuditLogRepository,
  transactionManager?: ITransactionManager,
): Router {
  const router = Router();
  const resolvedSessionRepo = sessionRepository ?? new WorkSessionRepository();
  const resolvedScheduleRepo = scheduleRepository ?? new WorkScheduleRepository();
  const resolvedAuditRepo = auditLogRepository ?? new AuditLogRepository();
  const service = new WorkSessionService(
    resolvedSessionRepo,
    resolvedScheduleRepo,
    resolvedAuditRepo,
    transactionManager,
  );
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
