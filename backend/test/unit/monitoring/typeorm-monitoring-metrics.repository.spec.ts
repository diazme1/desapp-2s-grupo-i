import { DataSource } from 'typeorm';
import { TypeOrmMonitoringMetricsRepository } from '../../../src/monitoring/persistence/typeorm-monitoring-metrics.repository';

describe('TypeOrmMonitoringMetricsRepository', () => {
  it('maps active strategy, quote count, timestamp and independent counters', async () => {
    const query = jest.fn().mockResolvedValue([
      {
        estrategiaActiva: 'ataque_decisivo',
        jugadoresCotizados: '32',
        ultimaActualizacion: new Date('2026-11-28T15:30:00.000Z'),
        tokensDisponibles: '120',
        operacionesRealizadas: '47',
      },
    ]);
    const repository = new TypeOrmMonitoringMetricsRepository({
      query,
    } as unknown as DataSource);

    await expect(repository.getFunctionalMarketMetrics()).resolves.toEqual({
      estrategiaActiva: 'ataque_decisivo',
      jugadoresCotizados: 32,
      ultimaActualizacion: '2026-11-28T15:30:00.000Z',
      tokensDisponibles: 120,
      operacionesRealizadas: 47,
    });
    expect(query).toHaveBeenCalledTimes(1);
    expect(query.mock.calls[0][0]).toContain('FROM transacciones_mercado');
    expect(query.mock.calls[0][0]).toContain("propietario.rol = 'superadmin'");
  });

  it('returns null run fields and zero quoted players when there is no active run', async () => {
    const query = jest.fn().mockResolvedValue([
      {
        estrategiaActiva: null,
        jugadoresCotizados: 0,
        ultimaActualizacion: null,
        tokensDisponibles: 0,
        operacionesRealizadas: 3,
      },
    ]);
    const repository = new TypeOrmMonitoringMetricsRepository({
      query,
    } as unknown as DataSource);

    await expect(repository.getFunctionalMarketMetrics()).resolves.toEqual({
      estrategiaActiva: null,
      jugadoresCotizados: 0,
      ultimaActualizacion: null,
      tokensDisponibles: 0,
      operacionesRealizadas: 3,
    });
  });

  it('fails when the database query does not return its aggregate row', async () => {
    const query = jest.fn().mockResolvedValue([]);
    const repository = new TypeOrmMonitoringMetricsRepository({
      query,
    } as unknown as DataSource);

    await expect(repository.getFunctionalMarketMetrics()).rejects.toThrow(
      'La consulta no devolvió métricas.',
    );
  });
});
