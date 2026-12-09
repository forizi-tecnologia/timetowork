import type { Request, Response } from 'express';
import { requireUserId } from '../../shared/middleware/userContext';
import type { WorkScheduleService } from './schedules.service';

export class WorkScheduleController {
  constructor(private readonly scheduleService: WorkScheduleService) {}

  getSchedule = async (req: Request, res: Response): Promise<void> => {
    const userId = requireUserId(req);
    const schedule = await this.scheduleService.getForUser(userId);
    res.status(200).json(schedule);
  };

  updateSchedule = async (req: Request, res: Response): Promise<void> => {
    const userId = requireUserId(req);
    const schedule = await this.scheduleService.updateForUser(userId, req.body ?? {});
    res.status(200).json(schedule);
  };
}
