import { register as globalRegistry } from '@prometheus-io/client';
import {
  classifyError,
  formatStatus,
  MetricsService,
  REQUEST_DURATION_BUCKETS,
} from '../../../src/metrics/metrics.service';

describe('MetricsService', () => {
  it('declara las tres familias con sus labels y buckets', async () => {
    const service = new MetricsService();
    const metrics = await service.registry.getMetricsAsJSON();

    expect(metrics).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'api_http_requests_total',
          type: 'counter',
        }),
        expect.objectContaining({
          name: 'api_http_request_errors_total',
          type: 'counter',
        }),
        expect.objectContaining({
          name: 'api_http_request_duration_seconds',
          type: 'histogram',
        }),
      ]),
    );

    service.recordObservation({
      method: 'get',
      route: '/health',
      status: 200,
      durationSeconds: 0.02,
    });
    const output = await service.metrics();
    expect(output).toContain('api_http_request_duration_seconds_bucket');
    expect(output).toContain(`le="${REQUEST_DURATION_BUCKETS[0]}"`);
    expect(service.contentType).toContain('text/plain');
  });

  it('normaliza method y status y registra la observación en el registry propio', async () => {
    const service = new MetricsService();
    service.recordObservation({
      method: 'get',
      route: '/health',
      status: 200,
      durationSeconds: 0.02,
    });

    const metric = await service.registry.getSingleMetricAsString(
      'api_http_requests_total',
    );
    expect(metric).toContain('method="GET"');
    expect(metric).toContain('route="/health"');
    expect(metric).toContain('status="200"');
    expect(metric).toContain(' 1');
    expect(formatStatus(4)).toBe('004');
  });

  it('usa /unmatched cuando la ruta recibida está vacía', async () => {
    const service = new MetricsService();
    service.recordObservation({
      method: 'get',
      route: '',
      status: 200,
      durationSeconds: 0.01,
    });

    const output = await service.registry.getSingleMetricAsString(
      'api_http_requests_total',
    );
    expect(output).toContain('route="/unmatched"');
  });

  it('clasifica errores y no registra 2xx/3xx en el contador de errores', async () => {
    const service = new MetricsService();
    service.recordObservation({
      method: 'get',
      route: '/ok',
      status: 200,
      durationSeconds: 0.01,
    });
    service.recordObservation({
      method: 'get',
      route: '/redirect',
      status: 302,
      durationSeconds: 0.01,
    });
    service.recordObservation({
      method: 'post',
      route: '/invalid',
      status: 422,
      durationSeconds: 0.03,
    });
    service.recordObservation({
      method: 'get',
      route: '/broken',
      status: 500,
      durationSeconds: 0.04,
    });

    const output = await service.registry.getSingleMetricAsString(
      'api_http_request_errors_total',
    );
    expect(output).toContain('error_class="4xx"');
    expect(output).toContain('error_class="5xx"');
    expect(output).not.toContain('route="/ok"');
    expect(output).not.toContain('route="/redirect"');
    expect(classifyError(200)).toBeUndefined();
    expect(classifyError(302)).toBeUndefined();
    expect(classifyError(422)).toBe('4xx');
    expect(classifyError(500)).toBe('5xx');
  });

  it('mantiene el registry aislado y no registra métricas en el global', async () => {
    const service = new MetricsService();
    service.recordObservation({
      method: 'get',
      route: '/isolated',
      status: 200,
      durationSeconds: 0.01,
    });

    const globalMetrics = await globalRegistry.getMetricsAsJSON();
    expect(globalMetrics.some(({ name }) => name.startsWith('api_http_'))).toBe(
      false,
    );
    expect(await service.registry.getSingleMetric('api_http_requests_total')).toBeDefined();

    service.resetMetrics();
    expect(await service.registry.getMetricsAsJSON()).toHaveLength(3);
  });
});
