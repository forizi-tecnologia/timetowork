import type { Request, Response } from 'express';
import { requireUserId } from '../../shared/middleware/userContext';
import type { SnackBreakService } from './snack-breaks.service';

export class SnackBreakController {
  constructor(private readonly snackBreakService: SnackBreakService) {}

  start = async (req: Request, res: Response): Promise<void> => {
    const userId = requireUserId(req);
    const workDate = String(req.params.workDate ?? '');
    const result = await this.snackBreakService.start(userId, workDate, req.body ?? {});
    res.status(201).json(result);
  };

  stop = async (req: Request, res: Response): Promise<void> => {
    const userId = requireUserId(req);
    const workDate = String(req.params.workDate ?? '');
    const id = String(req.params.id ?? '');
    const result = await this.snackBreakService.stop(userId, workDate, id, req.body ?? {});
    res.status(200).json(result);
  };

  update = async (req: Request, res: Response): Promise<void> => {
    const userId = requireUserId(req);
    const id = String(req.params.id ?? '');
    const result = await this.snackBreakService.update(userId, id, req.body ?? {});
    res.status(200).json(result);
  };

  remove = async (req: Request, res: Response): Promise<void> => {
    const userId = requireUserId(req);
    const id = String(req.params.id ?? '');
    await this.snackBreakService.remove(userId, id);
    res.status(204).send();
  };
}
