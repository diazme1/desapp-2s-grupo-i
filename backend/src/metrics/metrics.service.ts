import { Counter, Histogram, Registry } from '@prometheus-io/client';
import { Injectable } from '@nestjs/common';

export const REQUEST_METRIC_LABELS = ['method', 'route', 'status'] as const;
export const ERROR_METRIC_LABELS = [
  'method',
  'route',
  'status',
  'error_class',
] as const;
export const RANKING_CACHE_METRIC_LABELS = [
  'state',
  'strategy',
  'reason',
  'operation',
] as const;
export const RANKING_REPOSITORY_METRIC_LABELS = ['strategy'] as const;

export type HttpMetricObservation = {
  method: string;
  route: string;
  status: number;
  durationSeconds: number;
};

type RequestMetricLabel = (typeof REQUEST_METRIC_LABELS)[number];
type ErrorMetricLabel = (typeof ERROR_METRIC_LABELS)[number];
type RankingCacheMetricLabel = (typeof RANKING_CACHE_METRIC_LABELS)[number];
type RankingRepositoryMetricLabel =
  (typeof RANKING_REPOSITORY_METRIC_LABELS)[number];

export type RankingCacheState =
  | 'hit'
  | 'miss'
  | 'expired'
  | 'invalid'
  | 'invalidation'
  | 'error'
  | 'fallback';

export type RankingCacheMetricObservation = {
  state: RankingCacheState;
  strategy?: string;
  reason?: string;
  operation?: string;
};

export const REQUEST_DURATION_BUCKETS = [
  0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 30, 60, 120,
  300, 600,
];

@Injectable()
export class MetricsService {
  readonly registry = new Registry(Registry.PROMETHEUS_CONTENT_TYPE);

  readonly requestsTotal = new Counter<RequestMetricLabel>({
    name: 'api_http_requests_total',
    help: 'Total de requests HTTP finalizadas.',
    labelNames: REQUEST_METRIC_LABELS,
    registers: [this.registry],
  });

  readonly errorsTotal = new Counter<ErrorMetricLabel>({
    name: 'api_http_request_errors_total',
    help: 'Total de respuestas HTTP con errores 4xx o 5xx.',
    labelNames: ERROR_METRIC_LABELS,
    registers: [this.registry],
  });

  readonly requestDuration = new Histogram<RequestMetricLabel>({
    name: 'api_http_request_duration_seconds',
    help: 'Duración de requests HTTP finalizadas en segundos.',
    labelNames: REQUEST_METRIC_LABELS,
    buckets: REQUEST_DURATION_BUCKETS,
    registers: [this.registry],
  });

  private rankingCacheEvents?: Counter<RankingCacheMetricLabel>;
  private rankingRepositoryReads?: Counter<RankingRepositoryMetricLabel>;

  recordObservation(observation: HttpMetricObservation): void {
    const labels = {
      method: observation.method.toUpperCase(),
      route: observation.route || '/unmatched',
      status: formatStatus(observation.status),
    };
    const durationSeconds = Math.max(0, observation.durationSeconds);

    this.requestsTotal.inc(labels);
    this.requestDuration.observe(labels, durationSeconds);

    const errorClass = classifyError(observation.status);
    if (errorClass) this.errorsTotal.inc({ ...labels, error_class: errorClass });
  }

  recordRankingCacheObservation(
    observation: RankingCacheState,
    labels: Omit<RankingCacheMetricObservation, 'state'> = {},
  ): void {
    this.obtenerRankingCacheEvents().inc({
      state: observation,
      strategy: normalizeStrategy(labels.strategy),
      reason: normalizeCacheReason(labels.reason),
      operation: normalizeCacheOperation(labels.operation),
    });
  }

  recordRankingRepositoryRead(labels: { strategy?: string } = {}): void {
    this.obtenerRankingRepositoryReads().inc({
      strategy: normalizeStrategy(labels.strategy),
    });
  }

  get contentType(): string {
    return this.registry.contentType;
  }

  metrics(): Promise<string> {
    return this.registry.metrics();
  }

  resetMetrics(): void {
    this.registry.resetMetrics();
  }

  private obtenerRankingCacheEvents(): Counter<RankingCacheMetricLabel> {
    return (this.rankingCacheEvents ??= new Counter<RankingCacheMetricLabel>({
      name: 'ranking_cache_events_total',
      help: 'Eventos observados en el cache temporal del ranking.',
      labelNames: RANKING_CACHE_METRIC_LABELS,
      registers: [this.registry],
    }));
  }

  private obtenerRankingRepositoryReads(): Counter<RankingRepositoryMetricLabel> {
    return (this.rankingRepositoryReads ??= new Counter<RankingRepositoryMetricLabel>({
      name: 'ranking_repository_reads_total',
      help: 'Lecturas del repository para obtener el ranking.',
      labelNames: RANKING_REPOSITORY_METRIC_LABELS,
      registers: [this.registry],
    }));
  }
}

export function formatStatus(status: number): string {
  return String(Math.trunc(status)).padStart(3, '0');
}

export function classifyError(status: number): '4xx' | '5xx' | undefined {
  if (status >= 400 && status <= 499) return '4xx';
  if (status >= 500 && status <= 599) return '5xx';
  return undefined;
}

function normalizeStrategy(value?: string): string {
  return value === 'activa' ||
    value === 'ataque_decisivo' ||
    value === 'creacion_tecnica'
    ? value
    : 'unknown';
}

function normalizeCacheReason(value?: string): string {
  const allowed = new Set([
    'compra',
    'venta',
    'recalculo',
    'estrategia',
    'cache_error',
    'expired',
    'invalid',
    'generation_unavailable',
  ]);
  return value && allowed.has(value) ? value : 'none';
}

function normalizeCacheOperation(value?: string): string {
  return value === 'get' ||
    value === 'set' ||
    value === 'clear' ||
    value === 'generation'
    ? value
    : 'none';
}
