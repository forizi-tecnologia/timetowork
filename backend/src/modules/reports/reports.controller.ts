import type { Request, Response } from 'express';
import { requireUserId } from '../../shared/middleware/userContext';
import type { ReportsService } from './reports.service';

export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  getMonthlyReport = async (req: Request, res: Response): Promise<void> => {
    const userId = requireUserId(req);
    const rawMonth =
      typeof req.query.month === 'string' && req.query.month.length > 0
        ? req.query.month
        : new Date().toISOString().slice(0, 7);
    const report = await this.reportsService.getMonthlyReport(userId, rawMonth);
    res.status(200).json(report);
  };
}
