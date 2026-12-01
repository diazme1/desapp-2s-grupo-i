import type { Cache } from '@nestjs/cache-manager';
import type { ConfigService } from '@nestjs/config';
import { RankingCotizacionesService } from '../../../src/quotes/ranking-cotizaciones.service';
import type { QuoteRankingRepository, RankingCotizaciones } from '../../../src/quotes/quote-ranking.repository';

const currentRanking: RankingCotizaciones = {
  estrategia: 'ataque_decisivo',
  idRecalculo: 'recalculo-actual',
  fechaHora: new Date('2026-01-01T00:00:00.000Z'),
  jugadores: [],
};

function setup() {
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
    listarRanking: jest.fn().mockResolvedValue(currentRanking),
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

describe('Fallback seguro del cache del ranking', () => {
  it.each(['entrada inválida', 'error de get'])(
    'consulta PostgreSQL ante %s y no propaga error',
    async (failure) => {
      const { service, cache, repository, values, metrics } = setup();
      if (failure === 'entrada inválida') values.set(service.construirClave(), { old: true });
      else cache.get.mockRejectedValueOnce(new Error('cache down'));

      await expect(service.listar()).resolves.toEqual(currentRanking);

      expect(repository.listarRanking).toHaveBeenCalledTimes(1);
      expect(metrics.recordRankingCacheObservation).toHaveBeenCalledWith(
        'fallback',
        expect.anything(),
      );
    },
  );

  it('devuelve el resultado de PostgreSQL ante error de set y no usa la entrada anterior', async () => {
    const { service, cache, repository, metrics } = setup();
    cache.set.mockRejectedValueOnce(new Error('write down'));

    await expect(service.listar()).resolves.toEqual(currentRanking);
    await expect(service.listar()).resolves.toEqual(currentRanking);

    expect(repository.listarRanking).toHaveBeenCalledTimes(2);
    expect(metrics.recordRankingCacheObservation).toHaveBeenCalledWith(
      'error',
      expect.objectContaining({ operation: 'set' }),
    );
  });

  it('responde correctamente a dos misses concurrentes sin exigir single-flight', async () => {
    const { service, repository } = setup();

    await expect(Promise.all([service.listar(), service.listar()])).resolves.toEqual([
      currentRanking,
      currentRanking,
    ]);
    expect(repository.listarRanking).toHaveBeenCalledTimes(2);
  });
});
