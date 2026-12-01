import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createE2eApp, type E2eApp } from '../helpers/e2e-app';
import type { AuditEvent } from '../../../src/common/audit/http-audit.event';

async function captureAudit<T>(
  operation: () => Promise<T>,
): Promise<{ result: T; events: AuditEvent[] }> {
  const lines: string[] = [];
  const write = jest
    .spyOn(process.stdout, 'write')
    .mockImplementation((chunk) => {
      lines.push(String(chunk).trim());
      return true;
    });
  try {
    const result = await operation();
    return {
      result,
      events: lines
        .filter((line) => line.startsWith('{'))
        .map((line) => JSON.parse(line) as AuditEvent),
    };
  } finally {
    write.mockRestore();
  }
}

function expectCommonEvent(event: AuditEvent, statusCode: number): void {
  expect(event.timestamp).toMatch(/Z$/);
  expect(event.route).toEqual(expect.any(String));
  expect(event.method).toEqual(expect.any(String));
  expect(event.statusCode).toBe(statusCode);
  expect(event.durationMs).toEqual(expect.any(Number));
  expect(event.durationMs).toBeGreaterThanOrEqual(0);
}

describe('auditoría HTTP: requests públicas, autenticadas y fallidas', () => {
  let app: INestApplication;
  let e2e: E2eApp;

  beforeAll(async () => {
    e2e = await createE2eApp();
    app = e2e.app;
  });

  afterEach(async () => e2e?.resetData());
  afterAll(async () => e2e?.close());

  it('audita una request pública exitosa con usuario anónimo', async () => {
    const { result, events } = await captureAudit(() =>
      request(app.getHttpServer()).get('/health').expect(200),
    );

    expect(result.body).toEqual({ status: 'ok' });
    expect(events).toHaveLength(1);
    expectCommonEvent(events[0], 200);
    expect(events[0]).toMatchObject({
      user: 'anonymous',
      route: '/health',
      method: 'GET',
    });
  });

  it('audita una request protegida con el correo y rol del JWT', async () => {
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({ correo: 'audit@example.com', password: 'secret123' })
      .expect(201);
    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ correo: 'audit@example.com', password: 'secret123' })
      .expect(200);

    const { result, events } = await captureAudit(() =>
      request(app.getHttpServer())
        .get('/auth/me')
        .set('Authorization', `Bearer ${login.body.accessToken}`)
        .expect(200),
    );

    expect(result.body.correo).toBe('audit@example.com');
    expect(events).toHaveLength(1);
    expectCommonEvent(events[0], 200);
    expect(events[0]).toMatchObject({
      route: '/auth/me',
      user: { email: result.body.correo, role: 'usuario' },
    });
  });

  it('audita el rechazo de un guard sin cambiar la respuesta', async () => {
    const { result, events } = await captureAudit(() =>
      request(app.getHttpServer()).get('/auth/me').expect(401),
    );

    expect(result.body).toEqual({
      statusCode: 401,
      message: 'Autenticación requerida o credenciales inválidas.',
    });
    expect(events).toHaveLength(1);
    expectCommonEvent(events[0], 401);
    expect(events[0].user).toBe('anonymous');
  });

  it('audita errores de una ruta declarada y requests sin ruta', async () => {
    const invalidId = await captureAudit(() =>
      request(app.getHttpServer()).get('/players/not-a-uuid').expect(422),
    );
    expect(invalidId.events).toHaveLength(1);
    expectCommonEvent(invalidId.events[0], 422);
    expect(invalidId.events[0].route).toBe('/players/:id');

    const unmatched = await captureAudit(() =>
      request(app.getHttpServer()).get('/ruta-inexistente').expect(404),
    );
    expect(unmatched.events).toHaveLength(1);
    expectCommonEvent(unmatched.events[0], 404);
    expect(unmatched.events[0].route).toBe('UNMATCHED_ROUTE');
  });
});
