import { MetricsService } from '../../../src/metrics/metrics.service';

describe('Métricas de cache del ranking', () => {
  it('registra estados de cache y lecturas con labels de baja cardinalidad', async () => {
    const metrics = new MetricsService();

    metrics.recordRankingCacheObservation('hit', { strategy: 'activa' });
    metrics.recordRankingCacheObservation('miss', { strategy: 'ataque_decisivo' });
    metrics.recordRankingCacheObservation('expired', { strategy: 'activa' });
    metrics.recordRankingCacheObservation('invalid', { strategy: 'activa' });
    metrics.recordRankingCacheObservation('invalidation', { reason: 'compra' });
    metrics.recordRankingCacheObservation('error', { operation: 'get' });
    metrics.recordRankingCacheObservation('fallback', { reason: 'cache_error' });
    metrics.recordRankingRepositoryRead({ strategy: 'activa' });

    const output = await metrics.metrics();

    expect(output).toContain('ranking_cache_events_total');
    expect(output).toContain('ranking_repository_reads_total');
    expect(output).toContain('state="hit"');
    expect(output).toContain('state="fallback"');
    expect(output).toContain('operation="get"');
    expect(output).not.toContain('uuid');
  });
});
