import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createE2eApp, type E2eApp } from '../helpers/e2e-app';

describe('auditoría HTTP: preservación de comportamiento', () => {
  let app: INestApplication;
  let e2e: E2eApp;

  beforeAll(async () => {
    e2e = await createE2eApp();
    app = e2e.app;
  });

  afterEach(async () => e2e?.resetData());
  afterAll(async () => e2e?.close());

  it('mantiene respuestas y errores sin persistencia ni llamadas externas', async () => {
    const output: string[] = [];
    const write = jest
      .spyOn(process.stdout, 'write')
      .mockImplementation((chunk) => {
        output.push(String(chunk).trim());
        return true;
      });
    try {
      const health = await request(app.getHttpServer())
        .get('/health')
        .expect(200);
      const unauthorized = await request(app.getHttpServer())
        .get('/auth/me')
        .expect(401);

      expect(health.body).toEqual({ status: 'ok' });
      expect(unauthorized.body).toEqual({
        statusCode: 401,
        message: 'Autenticación requerida o credenciales inválidas.',
      });
      expect(output).toHaveLength(2);
      expect(output.every((line) => JSON.parse(line).statusCode)).toBe(true);
    } finally {
      write.mockRestore();
    }
  });
});
