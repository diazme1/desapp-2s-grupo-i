import {
  buildAuditEvent,
  emitHttpAuditOnce,
  setHttpAuditStartTime,
  type AuditRequest,
} from '../../../../src/common/audit/http-audit.event';

function request(overrides: Partial<AuditRequest> = {}): AuditRequest {
  return {
    method: 'GET',
    params: { id: 'player-1' },
    query: { page: '1' },
    body: undefined,
    route: { path: '/players/:id' } as AuditRequest['route'],
    ...overrides,
  } as AuditRequest;
}

describe('evento de auditoría HTTP', () => {
  afterEach(() => jest.restoreAllMocks());

  it('construye un evento con campos obligatorios y usuario desde correo/rol', () => {
    const event = buildAuditEvent({
      request: request({
        user: { sub: 'user-1', correo: 'user@example.com', rol: 'usuario' },
      }),
      statusCode: 200,
      durationMs: 2.41,
      timestamp: '2026-11-30T15:04:05.123Z',
    });

    expect(event).toEqual({
      timestamp: '2026-11-30T15:04:05.123Z',
      user: { email: 'user@example.com', role: 'usuario' },
      route: '/players/:id',
      method: 'GET',
      pathParams: { id: 'player-1' },
      query: { page: '1' },
      statusCode: 200,
      durationMs: 2.41,
    });
    expect(Number.isNaN(Date.parse(event.timestamp))).toBe(false);
  });

  it('usa usuario anónimo y UNMATCHED_ROUTE cuando faltan identidad y ruta', () => {
    const event = buildAuditEvent({
      request: request({
        params: {},
        query: {},
        user: undefined,
        route: undefined,
      }),
      statusCode: 404,
      durationMs: 0,
    });

    expect(event).toEqual({
      timestamp: expect.any(String),
      user: 'anonymous',
      route: 'UNMATCHED_ROUTE',
      method: 'GET',
      statusCode: 404,
      durationMs: 0,
    });
  });

  it('emite una línea JSON y conserva el inicio temporal del middleware', () => {
    const write = jest
      .spyOn(process.stdout, 'write')
      .mockImplementation(() => true);
    const currentRequest = request();
    setHttpAuditStartTime(currentRequest, 1_000_000_000n);

    const event = emitHttpAuditOnce({
      request: currentRequest,
      statusCode: 201,
      now: 1_002_500_000n,
      timestamp: '2026-11-30T15:04:05.123Z',
    });

    expect(event?.durationMs).toBe(2.5);
    expect(write).toHaveBeenCalledTimes(1);
    const line = write.mock.calls[0][0];
    expect(typeof line).toBe('string');
    expect(() => JSON.parse((line as string).trim())).not.toThrow();
    expect(JSON.stringify(JSON.parse((line as string).trim()))).toBe(
      (line as string).trim(),
    );
  });

  it('no emite dos veces para el mismo objeto request', () => {
    const write = jest
      .spyOn(process.stdout, 'write')
      .mockImplementation(() => true);
    const currentRequest = request();

    emitHttpAuditOnce({ request: currentRequest, statusCode: 200 });
    emitHttpAuditOnce({ request: currentRequest, statusCode: 500 });

    expect(write).toHaveBeenCalledTimes(1);
  });
});
