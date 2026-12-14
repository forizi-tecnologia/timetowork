import { Router } from 'express';
import type { ITransactionManager } from '../../shared/database/transaction';
import { AuditLogRepository, type IAuditLogRepository } from '../audit/audit.repository';
import { WorkSessionRepository, type IWorkSessionRepository } from '../sessions/sessions.repository';
import { TimeOffController } from './time-off.controller';
import { TimeOffRepository, type ITimeOffRepository } from './time-off.repository';
import { TimeOffService } from './time-off.service';

export function createSessionTimeOffRouter(
  timeOffRepository?: ITimeOffRepository,
  sessionRepository?: IWorkSessionRepository,
  auditLogRepository?: IAuditLogRepository,
  transactionManager?: ITransactionManager,
): Router {
  const router = Router({ mergeParams: true });
  const resolvedTimeOffRepo = timeOffRepository ?? new TimeOffRepository();
  const resolvedSessionRepo = sessionRepository ?? new WorkSessionRepository();
  const resolvedAuditLogRepo = auditLogRepository ?? new AuditLogRepository();
  const service = new TimeOffService(
    resolvedTimeOffRepo,
    resolvedSessionRepo,
    resolvedAuditLogRepo,
    transactionManager,
  );
  const controller = new TimeOffController(service);

  router.post('/', controller.create);

  return router;
}

export function createTimeOffRouter(
  timeOffRepository?: ITimeOffRepository,
  sessionRepository?: IWorkSessionRepository,
  auditLogRepository?: IAuditLogRepository,
  transactionManager?: ITransactionManager,
): Router {
  const router = Router();
  const resolvedTimeOffRepo = timeOffRepository ?? new TimeOffRepository();
  const resolvedSessionRepo = sessionRepository ?? new WorkSessionRepository();
  const resolvedAuditLogRepo = auditLogRepository ?? new AuditLogRepository();
  const service = new TimeOffService(
    resolvedTimeOffRepo,
    resolvedSessionRepo,
    resolvedAuditLogRepo,
    transactionManager,
  );
  const controller = new TimeOffController(service);

  router.put('/:entryId', controller.update);
  router.patch('/:entryId', controller.update);
  router.delete('/:entryId', controller.remove);

  return router;
}
