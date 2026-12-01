import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { firstValueFrom, of, throwError } from 'rxjs';
import { HttpAuditInterceptor } from '../../../../src/common/audit/http-audit.interceptor';
import {
  setHttpAuditStartTime,
  type AuditRequest,
} from '../../../../src/common/audit/http-audit.event';

function context(
  request: AuditRequest,
  response: { statusCode: number },
): ExecutionContext {
  return {
    getType: () => 'http',
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => response,
    }),
  } as unknown as ExecutionContext;
}

function requestWithRoute(): AuditRequest {
  return {
    method: 'GET',
    params: {},
    query: {},
    body: undefined,
    route: { path: '/health' } as AuditRequest['route'],
    user: { sub: 'user-1', correo: 'user@example.com', rol: 'usuario' },
  } as AuditRequest;
}

describe('HttpAuditInterceptor', () => {
  afterEach(() => jest.restoreAllMocks());

  it('devuelve el mismo resultado y audita una request exitosa', async () => {
    const write = jest
      .spyOn(process.stdout, 'write')
      .mockImplementation(() => true);
    const request = requestWithRoute();
    const response = { statusCode: 200 };
    const result = HttpAuditInterceptor.prototype.intercept.call(
      new HttpAuditInterceptor(),
      context(request, response),
      { handle: () => of({ ok: true }) } as CallHandler,
    );

    await expect(firstValueFrom(result)).resolves.toEqual({ ok: true });
    expect(write).toHaveBeenCalledTimes(1);
    expect(JSON.parse((write.mock.calls[0][0] as string).trim())).toMatchObject(
      {
        route: '/health',
        statusCode: 200,
        user: { email: 'user@example.com', role: 'usuario' },
      },
    );
  });

  it('relanza la misma excepción y audita una request fallida', async () => {
    const write = jest
      .spyOn(process.stdout, 'write')
      .mockImplementation(() => true);
    const request = requestWithRoute();
    const response = { statusCode: 200 };
    const exception = new Error('boom');
    const result = new HttpAuditInterceptor().intercept(
      context(request, response),
      { handle: () => throwError(() => exception) } as CallHandler,
    );

    await expect(firstValueFrom(result)).rejects.toBe(exception);
    expect(write).toHaveBeenCalledTimes(1);
    expect(JSON.parse((write.mock.calls[0][0] as string).trim())).toMatchObject(
      {
        statusCode: 500,
      },
    );
  });

  it('usa el inicio pre-guard registrado por el middleware', async () => {
    const write = jest
      .spyOn(process.stdout, 'write')
      .mockImplementation(() => true);
    const clock = jest
      .spyOn(process.hrtime, 'bigint')
      .mockReturnValue(1_003_000_000n);
    const request = requestWithRoute();
    setHttpAuditStartTime(request, 1_000_000_000n);

    await firstValueFrom(
      new HttpAuditInterceptor().intercept(
        context(request, { statusCode: 200 }),
        { handle: () => of('ok') } as CallHandler,
      ),
    );

    expect(clock).toHaveBeenCalled();
    expect(
      JSON.parse((write.mock.calls[0][0] as string).trim()).durationMs,
    ).toBe(3);
  });
});
