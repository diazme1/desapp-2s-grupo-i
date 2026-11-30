import { ServiceUnavailableException } from '@nestjs/common';
import { FunctionalMarketMetricsDto } from '../../../src/monitoring/dto/functional-market-metrics.dto';
import { MonitoringRepository } from '../../../src/monitoring/monitoring.repository';
import { MonitoringService } from '../../../src/monitoring/monitoring.service';

describe('MonitoringService', () => {
  const metrics: FunctionalMarketMetricsDto = {
    estrategiaActiva: 'ataque_decisivo',
    jugadoresCotizados: 32,
    ultimaActualizacion: '2026-11-28T15:30:00.000Z',
    tokensDisponibles: 120,
    operacionesRealizadas: 47,
  };

  it('returns the aggregated metrics from the repository', async () => {
    const repository = {
      getFunctionalMarketMetrics: jest.fn().mockResolvedValue(metrics),
    };
    const service = new MonitoringService(
      repository as unknown as MonitoringRepository,
    );

    await expect(service.getFunctionalMarketMetrics()).resolves.toBe(metrics);
    expect(repository.getFunctionalMarketMetrics).toHaveBeenCalledTimes(1);
  });

  it('maps repository failures to a controlled 503', async () => {
    const repository = {
      getFunctionalMarketMetrics: jest
        .fn()
        .mockRejectedValue(new Error('database details')),
    };
    const service = new MonitoringService(
      repository as unknown as MonitoringRepository,
    );

    await expect(service.getFunctionalMarketMetrics()).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    await expect(service.getFunctionalMarketMetrics()).rejects.toMatchObject({
      status: 503,
      message: 'Las métricas del mercado no están disponibles.',
    });
  });
});
