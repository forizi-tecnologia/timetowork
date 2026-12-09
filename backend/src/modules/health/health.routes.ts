import { Router } from 'express';
import { HealthController } from './health.controller';
import { HealthRepository, type IHealthRepository } from './health.repository';
import { HealthService } from './health.service';

export function createHealthRouter(repository?: IHealthRepository): Router {
  const router = Router();
  const healthRepository = repository ?? new HealthRepository();
  const healthService = new HealthService(healthRepository);
  const healthController = new HealthController(healthService);

  router.get('/', healthController.getHealth);

  return router;
}
