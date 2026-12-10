import { Router } from 'express';
import {
  WorkScheduleRepository,
  type IWorkScheduleRepository,
} from '../schedules/schedules.repository';
import {
  WorkSessionRepository,
  type IWorkSessionRepository,
} from '../sessions/sessions.repository';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';

export function createReportsRouter(
  sessionRepository?: IWorkSessionRepository,
  scheduleRepository?: IWorkScheduleRepository,
): Router {
  const router = Router();
  const resolvedSessionRepo = sessionRepository ?? new WorkSessionRepository();
  const resolvedScheduleRepo = scheduleRepository ?? new WorkScheduleRepository();
  const service = new ReportsService(resolvedSessionRepo, resolvedScheduleRepo);
  const controller = new ReportsController(service);

  router.get('/monthly', controller.getMonthlyReport);

  return router;
}
