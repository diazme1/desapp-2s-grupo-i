import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createE2eApp, E2eApp } from '../helpers/e2e-app';
import { configureApp } from '../../../src/configure-app';
import { HealthModule } from '../../../src/health/health.module';
import { MetricsModule } from '../../../src/metrics/metrics.module';
import { MetricsErrorFixtureController } from './metrics-error.fixture';

describe('GET /metrics', () => {
  let e2e: E2eApp;
  let fixtureApp: INestApplication;

  beforeAll(async () => {
    e2e = await createE2eApp();
    const fixtureModule = await Test.createTestingModule({
      imports: [MetricsModule, HealthModule],
      controllers: [MetricsErrorFixtureController],
    }).compile();
    fixtureApp = fixtureModule.createNestApplication({ logger: false });
    configureApp(fixtureApp);
    await fixtureApp.init();
  });

  afterAll(async () => {
    await fixtureApp?.close();
    await e2e?.close();
  });

  it('responde en formato Prometheus con las tres familias', async () => {
    const response = await request(e2e.app.getHttpServer())
      .get('/metrics')
      .expect(200);

    expect(response.headers['content-type']).toContain('text/plain');
    expect(response.text).toContain('# TYPE api_http_requests_total counter');
    expect(response.text).toContain(
      '# TYPE api_http_request_errors_total counter',
    );
    expect(response.text).toContain(
      '# TYPE api_http_request_duration_seconds histogram',
    );
  });

  it('no genera una observación de la propia ruta /metrics', async () => {
    await request(e2e.app.getHttpServer()).get('/metrics').expect(200);
    const response = await request(e2e.app.getHttpServer())
      .get('/metrics')
      .expect(200);

    expect(response.text).not.toContain('route="/metrics"');
  });

  it('registra health, 404, 422, rutas parametrizadas y sus duraciones', async () => {
    await request(e2e.app.getHttpServer()).get('/health').expect(200);
    await request(e2e.app.getHttpServer()).get('/ruta-inexistente').expect(404);
    await request(e2e.app.getHttpServer())
      .post('/auth/register')
      .send({})
      .expect(422);
    await request(e2e.app.getHttpServer())
      .get('/players/550e8400-e29b-41d4-a716-446655440000')
      .expect(404);

    const metrics = await request(e2e.app.getHttpServer())
      .get('/metrics')
      .expect(200);

    expect(metrics.text).toContain(
      'api_http_requests_total{method="GET",route="/health",status="200"}',
    );
    expect(metrics.text).toContain(
      'api_http_request_errors_total{method="GET",route="/unmatched",status="404",error_class="4xx"}',
    );
    expect(metrics.text).toContain(
      'api_http_request_errors_total{method="POST",route="/auth/register",status="422",error_class="4xx"}',
    );
    expect(metrics.text).toContain(
      'api_http_requests_total{method="GET",route="/players/:id",status="404"}',
    );
    expect(metrics.text).toContain('api_http_request_duration_seconds_count');
    expect(metrics.text).not.toContain(
      '550e8400-e29b-41d4-a716-446655440000',
    );
  });

  it('registra el 500 del controller exclusivo del fixture', async () => {
    const consoleError = jest
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    try {
      await request(fixtureApp.getHttpServer())
        .get('/__metrics-test/error')
        .expect(500);
      const metrics = await request(fixtureApp.getHttpServer())
        .get('/metrics')
        .expect(200);

      expect(metrics.text).toContain(
        'api_http_requests_total{method="GET",route="/__metrics-test/error",status="500"}',
      );
      expect(metrics.text).toContain(
        'api_http_request_errors_total{method="GET",route="/__metrics-test/error",status="500",error_class="5xx"}',
      );
      expect(metrics.text).toContain('api_http_request_duration_seconds_count');
      expect(metrics.text).not.toContain('Error');
    } finally {
      consoleError.mockRestore();
    }
  });

  it('no expone valores variables de requests en las métricas', async () => {
    const ids = Array.from(
      { length: 10 },
      (_, index) => `550e8400-e29b-41d4-a716-44665544${String(index).padStart(4, '0')}`,
    );
    const queryValues = Array.from(
      { length: 5 },
      (_, index) => `query-secret-${index}`,
    );
    const tokenValues = Array.from(
      { length: 5 },
      (_, index) => `token-secret-${index}`,
    );
    const messageValues = Array.from(
      { length: 5 },
      (_, index) => `mensaje-error-${index}`,
    );

    for (const [index, id] of ids.entries()) {
      await request(e2e.app.getHttpServer()).get(
        `/players/${id}?filtro=${queryValues[index % queryValues.length]}`,
      );
    }
    for (const token of tokenValues) {
      await request(e2e.app.getHttpServer())
        .get('/health')
        .set('Authorization', `Bearer ${token}`);
    }
    for (const message of messageValues) {
      await request(e2e.app.getHttpServer())
        .post('/auth/register')
        .send({ email: `${message}@example.com`, password: 'short' });
    }

    const metrics = await request(e2e.app.getHttpServer())
      .get('/metrics')
      .expect(200);
    const exposed = metrics.text;
    for (const value of [
      ...ids,
      ...queryValues,
      ...tokenValues,
      ...messageValues,
    ]) {
      expect(exposed).not.toContain(value);
    }
    expect(exposed).toContain('route="/players/:id"');
  });

  it('documenta /metrics en Swagger/OpenAPI', async () => {
    const response = await request(e2e.app.getHttpServer())
      .get('/docs-json')
      .expect(200);
    expect(response.body.paths['/metrics'].get).toEqual(
      expect.objectContaining({
        responses: expect.objectContaining({ '200': expect.anything() }),
      }),
    );
  });
});
