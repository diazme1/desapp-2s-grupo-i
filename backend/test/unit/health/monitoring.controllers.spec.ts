import { ApplicationInfoController } from '../../../src/health/application-info.controller';
import { ApplicationInfoService } from '../../../src/health/application-info.service';
import { ReadinessController } from '../../../src/health/readiness.controller';
import { ReadinessService } from '../../../src/health/readiness.service';

describe('health monitoring controllers', () => {
  it('delegates application info requests to its service', () => {
    const info = { name: 'Football Player Market API', version: '1.0.0' };
    const service = { getInfo: jest.fn().mockReturnValue(info) };
    const controller = new ApplicationInfoController(
      service as unknown as ApplicationInfoService,
    );

    expect(controller.getInfo()).toBe(info);
    expect(service.getInfo).toHaveBeenCalledTimes(1);
  });

  it('delegates readiness requests to its service', async () => {
    const response = { status: 'ready' as const };
    const service = { getReadiness: jest.fn().mockResolvedValue(response) };
    const controller = new ReadinessController(
      service as unknown as ReadinessService,
    );

    await expect(controller.getReadiness()).resolves.toBe(response);
    expect(service.getReadiness).toHaveBeenCalledTimes(1);
  });
});
