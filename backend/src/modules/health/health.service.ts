import type { IHealthRepository } from './health.repository';

export interface HealthStatusDto {
  status: 'ok' | 'degraded';
  service: string;
  database: 'connected' | 'disconnected';
  timestamp: string;
}

export class HealthService {
  constructor(private readonly healthRepository: IHealthRepository) {}

  async getStatus(): Promise<HealthStatusDto> {
    const dbConnected = await this.healthRepository.ping();

    return {
      status: dbConnected ? 'ok' : 'degraded',
      service: 'timetowork-backend',
      database: dbConnected ? 'connected' : 'disconnected',
      timestamp: new Date().toISOString(),
    };
  }
}
