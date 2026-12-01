import {
  ArgumentsHost,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { HttpExceptionFilter } from '../../../../src/common/filters/http-exception.filter';
import {
  emitHttpAuditOnce,
  setHttpAuditStartTime,
  type AuditRequest,
} from '../../../../src/common/audit/http-audit.event';

function host(
  request: AuditRequest,
  responseBody: { status?: number; body?: unknown },
): ArgumentsHost {
  const response = {
    status: jest.fn().mockImplementation((status: number) => {
      responseBody.status = status;
      return response;
    }),
    json: jest.fn().mockImplementation((body: unknown) => {
      responseBody.body = body;
      return response;
    }),
  };
  return {
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => response,
    }),
  } as unknown as ArgumentsHost;
}

function requestWithRoute(): AuditRequest {
  return {
    method: 'GET',
    params: {},
    query: {},
    route: { path: '/auth/me' } as AuditRequest['route'],
  } as AuditRequest;
}

describe('HttpExceptionFilter y auditoría HTTP', () => {
  afterEach(() => jest.restoreAllMocks());

  it('audita el error de un guard con la duración iniciada antes del guard', () => {
    const write = jest
      .spyOn(process.stdout, 'write')
      .mockImplementation(() => true);
    const clock = jest
      .spyOn(process.hrtime, 'bigint')
      .mockReturnValue(1_005_000_000n);
    const currentRequest = requestWithRoute();
    setHttpAuditStartTime(currentRequest, 1_000_000_000n);
    const responseBody: { status?: number; body?: unknown } = {};

    new HttpExceptionFilter().catch(
      new UnauthorizedException(),
      host(currentRequest, responseBody),
    );

    expect(clock).toHaveBeenCalled();
    expect(JSON.parse((write.mock.calls[0][0] as string).trim())).toMatchObject(
      {
        route: '/auth/me',
        statusCode: 401,
        durationMs: 5,
      },
    );
    expect(responseBody).toEqual({
      status: 401,
      body: {
        statusCode: 401,
        message: 'Autenticación requerida o credenciales inválidas.',
      },
    });
  });

  it('no duplica un evento emitido previamente por el interceptor', () => {
    const write = jest
      .spyOn(process.stdout, 'write')
      .mockImplementation(() => true);
    const currentRequest = requestWithRoute();
    emitHttpAuditOnce({ request: currentRequest, statusCode: 200 });
    const responseBody: { status?: number; body?: unknown } = {};

    new HttpExceptionFilter().catch(
      new UnauthorizedException(),
      host(currentRequest, responseBody),
    );

    expect(write).toHaveBeenCalledTimes(1);
    expect(responseBody.status).toBe(401);
  });

  it('conserva el mensaje actual del filtro y el status de errores HTTP', () => {
    const write = jest
      .spyOn(process.stdout, 'write')
      .mockImplementation(() => true);
    const responseBody: { status?: number; body?: unknown } = {};

    new HttpExceptionFilter().catch(
      new ServiceUnavailableException('Proveedor temporalmente caído.'),
      host(requestWithRoute(), responseBody),
    );

    expect(write).toHaveBeenCalledTimes(1);
    expect(responseBody).toEqual({
      status: 503,
      body: {
        statusCode: 503,
        message: 'Proveedor temporalmente caído.',
      },
    });
  });
});
