import type { Request, Response } from 'express';
import { requireUserId } from '../../shared/middleware/userContext';
import type { AdminService } from './admin.service';

export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  listUsers = async (_req: Request, res: Response): Promise<void> => {
    const users = await this.adminService.listUsers();
    res.status(200).json({ users });
  };

  deleteUser = async (req: Request, res: Response): Promise<void> => {
    const actorUserId = requireUserId(req);
    const targetUserId = typeof req.params.userId === 'string' ? req.params.userId : '';

    await this.adminService.deleteUser(actorUserId, targetUserId, req.body ?? {});
    res.status(204).send();
  };

  listErrorLogs = async (req: Request, res: Response): Promise<void> => {
    const logs = await this.adminService.listErrorLogs({
      date: req.query.date,
      from: req.query.from,
      to: req.query.to,
      limit: req.query.limit,
    });
    res.status(200).json({ logs });
  };
}
