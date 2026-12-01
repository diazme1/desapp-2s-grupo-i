import { FunctionalMarketMetricsDto } from '../../../src/monitoring/dto/functional-market-metrics.dto';
import { MonitoringController } from '../../../src/monitoring/monitoring.controller';
import { MonitoringService } from '../../../src/monitoring/monitoring.service';

describe('MonitoringController', () => {
  it('delegates functional metrics requests to its service', async () => {
    const metrics: FunctionalMarketMetricsDto = {
      estrategiaActiva: null,
      jugadoresCotizados: 0,
      ultimaActualizacion: null,
      tokensDisponibles: 0,
      operacionesRealizadas: 0,
    };
    const service = {
      getFunctionalMarketMetrics: jest.fn().mockResolvedValue(metrics),
    };
    const controller = new MonitoringController(
      service as unknown as MonitoringService,
    );

    await expect(controller.getFunctionalMarketMetrics()).resolves.toBe(
      metrics,
    );
    expect(service.getFunctionalMarketMetrics).toHaveBeenCalledTimes(1);
  });
});
