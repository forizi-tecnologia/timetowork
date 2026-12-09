import { Router } from 'express';
import { WorkScheduleController } from './schedules.controller';
import { WorkScheduleRepository, type IWorkScheduleRepository } from './schedules.repository';
import { WorkScheduleService } from './schedules.service';

export function createScheduleRouter(repository?: IWorkScheduleRepository): Router {
  const router = Router();
  const scheduleRepository = repository ?? new WorkScheduleRepository();
  const scheduleService = new WorkScheduleService(scheduleRepository);
  const controller = new WorkScheduleController(scheduleService);

  router.get('/', controller.getSchedule);
  router.put('/', controller.updateSchedule);

  return router;
}
