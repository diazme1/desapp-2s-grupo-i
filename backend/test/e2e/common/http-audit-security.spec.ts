import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createE2eApp, type E2eApp } from '../helpers/e2e-app';
import type { AuditEvent } from '../../../src/common/audit/http-audit.event';

describe('auditoría HTTP: redacción de información sensible', () => {
  let app: INestApplication;
  let e2e: E2eApp;

  beforeAll(async () => {
    e2e = await createE2eApp();
    app = e2e.app;
  });

  afterEach(async () => e2e?.resetData());
  afterAll(async () => e2e?.close());

  it('no expone passwords, tokens ni headers sensibles y no registra response body', async () => {
    const lines: string[] = [];
    const write = jest
      .spyOn(process.stdout, 'write')
      .mockImplementation((chunk) => {
        lines.push(String(chunk).trim());
        return true;
      });
    const password = 'password-only-in-request';
    const jwt = 'jwt-only-in-header';
    const apiKey = 'api-key-only-in-header';

    try {
      const response = await request(app.getHttpServer())
        .post('/auth/register')
        .set('Authorization', `Bearer ${jwt}`)
        .set('X-API-Key', apiKey)
        .send({ correo: 'secure@example.com', password })
        .expect(201);

      expect(response.body.password).toBeUndefined();
      expect(lines).toHaveLength(1);
      const event = JSON.parse(lines[0]) as AuditEvent;
      expect(event.body).toEqual({
        correo: 'secure@example.com',
        password: '[REDACTED]',
      });
      expect(event).not.toHaveProperty('responseBody');
      expect(lines[0]).not.toContain(password);
      expect(lines[0]).not.toContain(jwt);
      expect(lines[0]).not.toContain(apiKey);
    } finally {
      write.mockRestore();
    }
  });
});
