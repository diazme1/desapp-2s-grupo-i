import type { Cache } from '@nestjs/cache-manager';
import type { ConfigService } from '@nestjs/config';
import { RankingCotizacionesService } from '../../../src/quotes/ranking-cotizaciones.service';
import type { QuoteRankingRepository } from '../../../src/quotes/quote-ranking.repository';

function createService() {
  const values = new Map<string, unknown>();
  const cache = {
    get: jest.fn(async (key: string) => values.get(key)),
    set: jest.fn(async (key: string, value: unknown) => {
      values.set(key, value);
      return value;
    }),
    clear: jest.fn(async () => {
      values.clear();
      return true;
    }),
  };
  const repository: jest.Mocked<QuoteRankingRepository> = {
    listarRanking: jest.fn().mockResolvedValue({
      estrategia: 'creacion_tecnica',
      idRecalculo: 'recalculo-1',
      fechaHora: new Date('2026-01-01T00:00:00.000Z'),
      jugadores: [],
    }),
  };
  const metrics = {
    recordRankingCacheObservation: jest.fn(),
    recordRankingRepositoryRead: jest.fn(),
  };
  const config = {
    getOrThrow: jest.fn().mockReturnValue(30_000),
  } as unknown as ConfigService;
  const service = new RankingCotizacionesService(
    repository,
    cache as unknown as Cache,
    config,
    metrics as never,
  );
  return { service, cache, values, repository, metrics };
}

describe('Invalidación lógica del ranking', () => {
  it('deja inutilizables las claves de la generación anterior aunque clear falle', async () => {
    const { service, cache, values, repository, metrics } = createService();

    await service.listar();
    const previousKey = service.construirClave();
    cache.clear.mockRejectedValueOnce(new Error('store unavailable'));
    await service.invalidar('compra');

    expect(values.has(previousKey)).toBe(true);
    await service.listar();
    expect(repository.listarRanking).toHaveBeenCalledTimes(2);
    expect(metrics.recordRankingCacheObservation).toHaveBeenCalledWith(
      'invalidation',
      { reason: 'compra' },
    );
    expect(metrics.recordRankingCacheObservation).toHaveBeenCalledWith(
      'error',
      expect.objectContaining({ operation: 'clear' }),
    );
  });

  it('no sirve cache cuando la generación queda en estado desconocido', async () => {
    const { service, cache, repository, metrics } = createService();
    (service as unknown as { generation: number }).generation = Number.MAX_SAFE_INTEGER;

    await service.invalidar('recalculo');
    await service.listar();

    expect(cache.get).not.toHaveBeenCalled();
    expect(repository.listarRanking).toHaveBeenCalledTimes(1);
    expect(metrics.recordRankingCacheObservation).toHaveBeenCalledWith(
      'fallback',
      expect.objectContaining({ reason: 'generation_unavailable' }),
    );
  });
});
