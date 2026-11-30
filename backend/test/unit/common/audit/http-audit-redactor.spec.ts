import {
  REDACTED,
  redactBody,
  redactValue,
} from '../../../../src/common/audit/http-audit.event';

describe('redactor de auditoría HTTP', () => {
  it('redacta claves sensibles directas y anidadas sin perder datos seguros', () => {
    expect(
      redactValue({
        correo: 'user@example.com',
        password: 'secret123',
        nested: {
          apiKey: 'api-secret',
          authorization: 'Bearer jwt',
          visible: 'ok',
        },
        items: [{ token: 'token-secret', name: 'player' }],
      }),
    ).toEqual({
      correo: 'user@example.com',
      password: REDACTED,
      nested: {
        apiKey: REDACTED,
        authorization: REDACTED,
        visible: 'ok',
      },
      items: [{ token: REDACTED, name: 'player' }],
    });
  });

  it('reemplaza el body completo cuando todos sus campos son confidenciales', () => {
    expect(
      redactBody({ password: 'secret123', refreshToken: 'refresh-secret' }),
    ).toBe(REDACTED);
  });

  it('redacta solo valores sensibles cuando el body contiene datos mixtos', () => {
    expect(
      redactBody({ correo: 'user@example.com', password: 'secret123' }),
    ).toEqual({
      correo: 'user@example.com',
      password: REDACTED,
    });
  });

  it('omite bodies no seguros o no serializables', () => {
    expect(redactBody('password=secret123')).toBe(REDACTED);
    expect(redactBody(Buffer.from('secret123'))).toBe(REDACTED);
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(redactBody(circular)).toEqual({ self: REDACTED });
  });
});
