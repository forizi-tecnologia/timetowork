import type { Request, Response } from 'express';
import { requireUserId } from '../../shared/middleware/userContext';
import type { WorkSessionService } from './sessions.service';

export class WorkSessionController {
  constructor(private readonly sessionService: WorkSessionService) {}

  getBalance = async (req: Request, res: Response): Promise<void> => {
    const userId = requireUserId(req);
    const rawMonth =
      typeof req.query.month === 'string' && req.query.month.length > 0
        ? req.query.month
        : new Date().toISOString().slice(0, 7);
    const balance = await this.sessionService.getMonthlyBalance(userId, rawMonth);
    res.status(200).json(balance);
  };

  getByDate = async (req: Request, res: Response): Promise<void> => {
    const userId = requireUserId(req);
    const workDate = String(req.params.workDate ?? '');
    const session = await this.sessionService.getByDate(userId, workDate);
    res.status(200).json(session);
  };

  upsertByDate = async (req: Request, res: Response): Promise<void> => {
    const userId = requireUserId(req);
    const workDate = String(req.params.workDate ?? '');
    const session = await this.sessionService.upsertByDate(userId, workDate, req.body ?? {});
    res.status(200).json(session);
  };

  clearEventCascade = async (req: Request, res: Response): Promise<void> => {
    const userId = requireUserId(req);
    const workDate = String(req.params.workDate ?? '');
    const eventKey = String(req.params.eventKey ?? '');
    const session = await this.sessionService.clearEventCascade(userId, workDate, eventKey);
    res.status(200).json(session);
  };
}
