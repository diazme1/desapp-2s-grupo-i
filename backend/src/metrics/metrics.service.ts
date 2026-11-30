import { Counter, Histogram, Registry } from '@prometheus-io/client';
import { Injectable } from '@nestjs/common';

export const REQUEST_METRIC_LABELS = ['method', 'route', 'status'] as const;
export const ERROR_METRIC_LABELS = [
  'method',
  'route',
  'status',
  'error_class',
] as const;

export type HttpMetricObservation = {
  method: string;
  route: string;
  status: number;
  durationSeconds: number;
};

type RequestMetricLabel = (typeof REQUEST_METRIC_LABELS)[number];
type ErrorMetricLabel = (typeof ERROR_METRIC_LABELS)[number];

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

  get contentType(): string {
    return this.registry.contentType;
  }

  metrics(): Promise<string> {
    return this.registry.metrics();
  }

  resetMetrics(): void {
    this.registry.resetMetrics();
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
