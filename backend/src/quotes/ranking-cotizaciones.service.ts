import { CACHE_MANAGER, Cache } from '@nestjs/cache-manager';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { MetricsService } from '../metrics/metrics.service';
import type { TipoEstrategiaCotizacion } from './domain/estrategia-cotizacion';
import {
  QUOTE_RANKING_REPOSITORY,
  type JugadorRankingCotizacion,
  type QuoteRankingRepository,
  type RankingCotizaciones,
} from './quote-ranking.repository';

type CacheInvalidationReason =
  | 'recalculo'
  | 'compra'
  | 'venta'
  | 'estrategia';

type CacheGenerationState = 'safe' | 'unknown';

const CACHE_KEY_PREFIX = 'ranking-cotizaciones:v1';
const RANKING_STRATEGIES = new Set<TipoEstrategiaCotizacion>([
  'ataque_decisivo',
  'creacion_tecnica',
]);

@Injectable()
export class RankingCotizacionesService {
  private readonly namespace = randomUUID();
  private readonly knownKeys = new Set<string>();
  private generation = 0;
  private generationState: CacheGenerationState = 'safe';

  constructor(
    @Inject(QUOTE_RANKING_REPOSITORY)
    private readonly ranking: QuoteRankingRepository,
    @Inject(CACHE_MANAGER) private readonly cache: Cache,
    private readonly config: ConfigService,
    private readonly metrics: MetricsService,
  ) {}

  async listar(
    estrategia?: TipoEstrategiaCotizacion,
  ): Promise<RankingCotizaciones> {
    const ttl = this.config.getOrThrow<number>('RANKING_CACHE_TTL_MS');
    const strategyLabel = estrategia ?? 'activa';

    if (ttl <= 0) {
      return this.consultarRepository(estrategia, strategyLabel);
    }

    if (this.generationState === 'unknown') {
      this.metrics.recordRankingCacheObservation('error', {
        strategy: strategyLabel,
        reason: 'generation_unavailable',
        operation: 'generation',
      });
      this.metrics.recordRankingCacheObservation('fallback', {
        strategy: strategyLabel,
        reason: 'generation_unavailable',
      });
      return this.consultarRepository(estrategia, strategyLabel);
    }

    const key = this.construirClave(estrategia);
    try {
      const cached = await this.cache.get<unknown>(key);
      if (cached === undefined) {
        this.metrics.recordRankingCacheObservation(
          this.knownKeys.delete(key) ? 'expired' : 'miss',
          { strategy: strategyLabel, operation: 'get' },
        );
        return this.consultarYGuardar(
          estrategia,
          ttl,
          strategyLabel,
          key,
        );
      }

      if (!esRankingCotizaciones(cached)) {
        this.metrics.recordRankingCacheObservation('invalid', {
          strategy: strategyLabel,
          reason: 'invalid',
          operation: 'get',
        });
        this.metrics.recordRankingCacheObservation('fallback', {
          strategy: strategyLabel,
          reason: 'invalid',
        });
        return this.consultarYGuardar(
          estrategia,
          ttl,
          strategyLabel,
          key,
        );
      }

      this.metrics.recordRankingCacheObservation('hit', {
        strategy: strategyLabel,
        operation: 'get',
      });
      return snapshotRanking(cached);
    } catch {
      this.metrics.recordRankingCacheObservation('error', {
        strategy: strategyLabel,
        reason: 'cache_error',
        operation: 'get',
      });
      this.metrics.recordRankingCacheObservation('fallback', {
        strategy: strategyLabel,
        reason: 'cache_error',
      });
      return this.consultarYGuardar(estrategia, ttl, strategyLabel, key);
    }
  }

  construirClave(
    estrategia?: TipoEstrategiaCotizacion,
    parametros: Record<string, unknown> = {},
  ): string {
    const scope = estrategia ?? 'activa';
    return [
      CACHE_KEY_PREFIX,
      this.namespace,
      `generation=${this.generation}`,
      `strategy=${scope}`,
      `params=${JSON.stringify(canonicalize(parametros))}`,
    ].join('|');
  }

  async invalidar(reason: CacheInvalidationReason): Promise<void> {
    try {
      this.actualizarGeneracion();
      this.generationState = 'safe';
      this.knownKeys.clear();
      this.metrics.recordRankingCacheObservation('invalidation', { reason });
    } catch {
      this.generationState = 'unknown';
      this.metrics.recordRankingCacheObservation('error', {
        reason: 'generation_unavailable',
        operation: 'generation',
      });
      this.metrics.recordRankingCacheObservation('fallback', {
        reason: 'generation_unavailable',
      });
      console.warn(
        'No se pudo actualizar la generación del cache del ranking; se usará PostgreSQL.',
      );
      return;
    }

    try {
      await this.cache.clear();
    } catch {
      this.metrics.recordRankingCacheObservation('error', {
        reason: 'cache_error',
        operation: 'clear',
      });
      console.warn(
        'No se pudo limpiar físicamente el cache del ranking; la generación lógica mantiene la invalidación.',
      );
    }
  }

  private actualizarGeneracion(): void {
    if (
      !Number.isSafeInteger(this.generation) ||
      this.generation >= Number.MAX_SAFE_INTEGER
    ) {
      throw new Error('La generación del cache no es segura.');
    }
    this.generation += 1;
  }

  private async consultarYGuardar(
    estrategia: TipoEstrategiaCotizacion | undefined,
    ttl: number,
    strategyLabel: string,
    key: string,
  ): Promise<RankingCotizaciones> {
    const ranking = await this.consultarRepository(estrategia, strategyLabel);
    if (ttl > 0 && this.generationState !== 'unknown') {
      try {
        await this.cache.set(key, snapshotRanking(ranking), ttl);
        this.knownKeys.add(key);
      } catch {
        this.metrics.recordRankingCacheObservation('error', {
          strategy: strategyLabel,
          reason: 'cache_error',
          operation: 'set',
        });
        this.metrics.recordRankingCacheObservation('fallback', {
          strategy: strategyLabel,
          reason: 'cache_error',
        });
      }
    }
    return ranking;
  }

  private async consultarRepository(
    estrategia: TipoEstrategiaCotizacion | undefined,
    strategyLabel: string,
  ): Promise<RankingCotizaciones> {
    this.metrics.recordRankingRepositoryRead({ strategy: strategyLabel });
    return this.ranking.listarRanking(estrategia);
  }
}

function esRankingCotizaciones(value: unknown): value is RankingCotizaciones {
  if (!value || typeof value !== 'object') return false;
  const ranking = value as Partial<RankingCotizaciones>;
  return (
    (ranking.estrategia === null ||
      (typeof ranking.estrategia === 'string' &&
        RANKING_STRATEGIES.has(ranking.estrategia))) &&
    (ranking.idRecalculo === null || typeof ranking.idRecalculo === 'string') &&
    (ranking.fechaHora === null || esFechaValida(ranking.fechaHora)) &&
    Array.isArray(ranking.jugadores) &&
    ranking.jugadores.every(esJugadorRankingCotizacion)
  );
}

function esFechaValida(value: unknown): boolean {
  if (Object.prototype.toString.call(value) === '[object Date]') {
    return !Number.isNaN((value as Date).getTime());
  }
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

function esJugadorRankingCotizacion(
  value: unknown,
): value is JugadorRankingCotizacion {
  if (!value || typeof value !== 'object') return false;
  const jugador = value as Partial<JugadorRankingCotizacion>;
  return (
    typeof jugador.id === 'string' &&
    typeof jugador.nombre === 'string' &&
    typeof jugador.equipo === 'string' &&
    typeof jugador.liga === 'string' &&
    typeof jugador.cotizacion === 'number' &&
    Number.isFinite(jugador.cotizacion) &&
    typeof jugador.tokensDisponibles === 'number' &&
    Number.isFinite(jugador.tokensDisponibles)
  );
}

function snapshotRanking(ranking: RankingCotizaciones): RankingCotizaciones {
  return structuredClone(ranking);
}

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, nested]) => [key, canonicalize(nested)]),
  );
}
