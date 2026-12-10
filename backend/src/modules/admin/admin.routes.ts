import { Router } from 'express';
import { AdminController } from './admin.controller';
import { AdminRepository, type IAdminRepository } from './admin.repository';
import { AdminService } from './admin.service';
import { ErrorLogRepository, type IErrorLogRepository } from './errorLog.repository';

export function createAdminRouter(
  adminRepository?: IAdminRepository,
  errorLogRepository?: IErrorLogRepository,
): Router {
  const router = Router();
  const resolvedAdminRepo = adminRepository ?? new AdminRepository();
  const resolvedErrorLogRepo = errorLogRepository ?? new ErrorLogRepository();
  const service = new AdminService(resolvedAdminRepo, resolvedErrorLogRepo);
  const controller = new AdminController(service);

  router.get('/users', controller.listUsers);
  router.delete('/users/:userId', controller.deleteUser);
  router.get('/error-logs', controller.listErrorLogs);

  return router;
}
