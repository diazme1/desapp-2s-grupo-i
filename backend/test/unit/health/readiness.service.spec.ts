import { ServiceUnavailableException } from '@nestjs/common';
import { ReadinessService } from '../../../src/health/readiness.service';

describe('ReadinessService', () => {
  it('returns ready when the database is available', async () => {
    const database = { isAvailable: jest.fn().mockResolvedValue(true) };
    const service = new ReadinessService(database);

    await expect(service.getReadiness()).resolves.toEqual({ status: 'ready' });
  });

  it('returns a controlled 503 when the database is unavailable', async () => {
    const database = { isAvailable: jest.fn().mockResolvedValue(false) };
    const service = new ReadinessService(database);

    await expect(service.getReadiness()).rejects.toMatchObject({
      status: 503,
      message: 'La base de datos no está disponible.',
    });
    await expect(service.getReadiness()).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
