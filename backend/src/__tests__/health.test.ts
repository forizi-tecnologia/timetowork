import request from 'supertest';
import { createApp } from '../app';
import type { IHealthRepository } from '../modules/health/health.repository';

describe('GET /api/health', () => {
  it('should return 200 ok when database connection succeeds', async () => {
    const mockRepo: IHealthRepository = {
      ping: jest.fn().mockResolvedValue(true),
    };

    const app = createApp({ healthRepository: mockRepo });
    const response = await request(app).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      status: 'ok',
      service: 'timetowork-backend',
      database: 'connected',
    });
    expect(typeof response.body.timestamp).toBe('string');
  });

  it('should return 503 degraded when database connection fails', async () => {
    const mockRepo: IHealthRepository = {
      ping: jest.fn().mockResolvedValue(false),
    };

    const app = createApp({ healthRepository: mockRepo });
    const response = await request(app).get('/api/health');

    expect(response.status).toBe(503);
    expect(response.body).toMatchObject({
      status: 'degraded',
      service: 'timetowork-backend',
      database: 'disconnected',
    });
  });

  it('should return 404 for unknown routes', async () => {
    const app = createApp({
      healthRepository: { ping: jest.fn().mockResolvedValue(true) },
    });

    const response = await request(app).get('/api/unknown-route');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      message: 'Route not found.',
      code: 'ROUTE_NOT_FOUND',
    });
  });
});
