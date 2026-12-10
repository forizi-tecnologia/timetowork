import type { Request, Response } from 'express';
import { requireUserId } from '../../shared/middleware/userContext';
import type { TimeOffService } from './time-off.service';

export class TimeOffController {
  constructor(private readonly timeOffService: TimeOffService) {}

  create = async (req: Request, res: Response): Promise<void> => {
    const userId = requireUserId(req);
    const workDate = String(req.params.workDate ?? '');
    const created = await this.timeOffService.create(userId, workDate, req.body ?? {});
    res.status(201).json(created);
  };

  update = async (req: Request, res: Response): Promise<void> => {
    const userId = requireUserId(req);
    const entryId = String(req.params.entryId ?? '');
    const updated = await this.timeOffService.update(userId, entryId, req.body ?? {});
    res.status(200).json(updated);
  };

  remove = async (req: Request, res: Response): Promise<void> => {
    const userId = requireUserId(req);
    const entryId = String(req.params.entryId ?? '');
    await this.timeOffService.remove(userId, entryId);
    res.status(204).send();
  };
}
