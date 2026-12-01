import type { Cache } from '@nestjs/cache-manager';
import type { ConfigService } from '@nestjs/config';
import { RankingCotizacionesService } from '../../../src/quotes/ranking-cotizaciones.service';
import type {
  QuoteRankingRepository,
  RankingCotizaciones,
} from '../../../src/quotes/quote-ranking.repository';

function ranking(estrategia: RankingCotizaciones['estrategia']): RankingCotizaciones {
  return {
    estrategia,
    idRecalculo: 'recalculo-1',
    fechaHora: new Date('2026-01-01T00:00:00.000Z'),
    jugadores: [
      {
        id: 'jugador-1',
        nombre: 'Jugador',
        equipo: 'Equipo',
        liga: 'PL',
        cotizacion: 82.5,
        tokensDisponibles: 100,
      },
    ],
  };
}

class FakeCache {
  readonly values = new Map<string, unknown>();
  readonly get = jest.fn(async (key: string) => this.values.get(key));
  readonly set = jest.fn(async (key: string, value: unknown) => {
    this.values.set(key, value);
    return value;
  });
  readonly clear = jest.fn(async () => {
    this.values.clear();
    return true;
  });
}

function createService(
  ttl = 30_000,
  repositoryResult = ranking('creacion_tecnica'),
) {
  const cache = new FakeCache();
  const repository: jest.Mocked<QuoteRankingRepository> = {
    listarRanking: jest.fn().mockResolvedValue(repositoryResult),
  };
  const metrics = {
    recordRankingCacheObservation: jest.fn(),
    recordRankingRepositoryRead: jest.fn(),
  };
  const config = {
    getOrThrow: jest.fn().mockReturnValue(ttl),
  } as unknown as ConfigService;
  const service = new RankingCotizacionesService(
    repository,
    cache as unknown as Cache,
    config,
    metrics as never,
  );
  return { service, cache, repository, metrics };
}

describe('RankingCotizacionesService', () => {
  it('resuelve el primer miss desde el repository y el segundo request como hit', async () => {
    const { service, cache, repository, metrics } = createService();

    const first = await service.listar('creacion_tecnica');
    expect(cache.values.get(service.construirClave('creacion_tecnica'))).toBeDefined();
    const second = await service.listar('creacion_tecnica');
    expect(second).toEqual(first);
    expect(repository.listarRanking).toHaveBeenCalledTimes(1);
    expect(metrics.recordRankingCacheObservation).toHaveBeenCalledWith(
      'hit',
      expect.objectContaining({ strategy: 'creacion_tecnica' }),
    );
  });

  it('vuelve al repository cuando la entrada ya expiró', async () => {
    const { service, cache, repository, metrics } = createService();

    await service.listar();
    cache.values.delete(service.construirClave());
    await service.listar();

    expect(repository.listarRanking).toHaveBeenCalledTimes(2);
    expect(metrics.recordRankingCacheObservation).toHaveBeenCalledWith(
      'expired',
      expect.anything(),
    );
  });

  it('conserva el snapshot y no permite mutar el valor cacheado', async () => {
    const { service, cache } = createService();

    const response = await service.listar();
    response.jugadores[0].nombre = 'mutado';
    const cached = cache.values.get(service.construirClave()) as RankingCotizaciones;

    expect(cached.jugadores[0].nombre).toBe('Jugador');
  });

  it('usa TTL positivo y deshabilita el cache con cero o negativo', async () => {
    const positive = createService(4500);
    await positive.service.listar();
    expect(positive.cache.set).toHaveBeenCalledWith(
      expect.any(String),
      expect.any(Object),
      4500,
    );

    const zero = createService(0);
    await zero.service.listar();
    await zero.service.listar();
    expect(zero.cache.get).not.toHaveBeenCalled();
    expect(zero.repository.listarRanking).toHaveBeenCalledTimes(2);

    const negative = createService(-1);
    await negative.service.listar();
    expect(negative.cache.get).not.toHaveBeenCalled();
  });

  it('genera claves independientes para estrategia, ámbito activo, generación y parámetros canónicos', async () => {
    const { service } = createService();

    const active = service.construirClave();
    const explicit = service.construirClave('ataque_decisivo');
    const firstOrder = service.construirClave('ataque_decisivo', {
      page: 1,
      filters: { sort: 'desc', limit: 10 },
    });
    const secondOrder = service.construirClave('ataque_decisivo', {
      filters: { limit: 10, sort: 'desc' },
      page: 1,
    });

    expect(active).not.toBe(explicit);
    expect(firstOrder).toBe(secondOrder);
    await service.invalidar('estrategia');
    expect(service.construirClave('ataque_decisivo')).not.toBe(explicit);
  });

  it('descarta entradas inválidas y consulta PostgreSQL', async () => {
    const { service, cache, repository, metrics } = createService();
    cache.values.set(service.construirClave(), { jugadores: 'inválidos' });

    const result = await service.listar();

    expect(result).toEqual(await repository.listarRanking.mock.results[0].value);
    expect(repository.listarRanking).toHaveBeenCalledTimes(1);
    expect(metrics.recordRankingCacheObservation).toHaveBeenCalledWith(
      'invalid',
      expect.anything(),
    );
  });

  it('hace fallback cuando fallan get y set, sin exponer errores', async () => {
    const getFailure = createService();
    getFailure.cache.get.mockRejectedValueOnce(new Error('cache down'));
    await expect(getFailure.service.listar()).resolves.toEqual(
      ranking('creacion_tecnica'),
    );
    expect(getFailure.metrics.recordRankingCacheObservation).toHaveBeenCalledWith(
      'fallback',
      expect.objectContaining({ reason: 'cache_error' }),
    );

    const setFailure = createService();
    setFailure.cache.set.mockRejectedValueOnce(new Error('cache write down'));
    await expect(setFailure.service.listar()).resolves.toEqual(
      ranking('creacion_tecnica'),
    );
    await setFailure.service.listar();
    expect(setFailure.repository.listarRanking).toHaveBeenCalledTimes(2);
  });

  it('permite dos misses concurrentes correctos sin garantizar single-flight', async () => {
    const { service, repository } = createService();

    const responses = await Promise.all([service.listar(), service.listar()]);

    expect(responses[0]).toEqual(ranking('creacion_tecnica'));
    expect(responses[1]).toEqual(ranking('creacion_tecnica'));
    expect(repository.listarRanking).toHaveBeenCalledTimes(2);
  });
});
