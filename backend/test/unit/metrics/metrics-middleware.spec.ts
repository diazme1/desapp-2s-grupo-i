import { EventEmitter } from 'node:events';
import type { NextFunction, Request, Response } from 'express';
import { MetricsMiddleware } from '../../../src/metrics/metrics.middleware';
import type { MetricsService } from '../../../src/metrics/metrics.service';

function requestOf(overrides: Partial<Request> = {}): Request {
  return {
    method: 'GET',
    baseUrl: '',
    path: '/health',
    route: { path: '/health' },
    ...overrides,
  } as Request;
}

function responseOf(statusCode = 200): Response {
  const response = new EventEmitter() as Response;
  response.statusCode = statusCode;
  return response;
}

describe('MetricsMiddleware', () => {
  it('registra una request al finalizar y limpia ambos listeners', () => {
    const service = { recordObservation: jest.fn() } as unknown as MetricsService;
    const response = responseOf(200);
    const middleware = new MetricsMiddleware(service);
    const next = jest.fn() as NextFunction;

    middleware.use(requestOf(), response, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(response.listenerCount('finish')).toBe(1);
    expect(response.listenerCount('close')).toBe(1);

    response.emit('finish');

    expect(service.recordObservation).toHaveBeenCalledTimes(1);
    expect(service.recordObservation).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'GET',
        route: '/health',
        status: 200,
      }),
    );
    expect(response.listenerCount('finish')).toBe(0);
    expect(response.listenerCount('close')).toBe(0);
  });

  it('cierra sin observar si close ocurre antes de finish', () => {
    const service = { recordObservation: jest.fn() } as unknown as MetricsService;
    const response = responseOf(499);
    const middleware = new MetricsMiddleware(service);

    middleware.use(requestOf(), response, jest.fn() as NextFunction);
    response.emit('close');
    response.emit('finish');

    expect(service.recordObservation).not.toHaveBeenCalled();
    expect(response.listenerCount('finish')).toBe(0);
    expect(response.listenerCount('close')).toBe(0);
  });

  it('no duplica cuando close ocurre después de finish', () => {
    const service = { recordObservation: jest.fn() } as unknown as MetricsService;
    const response = responseOf(500);
    const middleware = new MetricsMiddleware(service);

    middleware.use(requestOf(), response, jest.fn() as NextFunction);
    response.emit('finish');
    response.emit('close');

    expect(service.recordObservation).toHaveBeenCalledTimes(1);
  });

  it('ignora eventos finish y close duplicados aunque los listeners no se eliminen', () => {
    const service = { recordObservation: jest.fn() } as unknown as MetricsService;
    const response = responseOf(200);
    jest.spyOn(response, 'removeListener').mockImplementation(() => response);
    const middleware = new MetricsMiddleware(service);

    middleware.use(requestOf(), response, jest.fn() as NextFunction);
    response.emit('finish');
    response.emit('finish');
    response.emit('close');

    expect(service.recordObservation).toHaveBeenCalledTimes(1);
  });

  it('absorbe errores internos y no modifica la respuesta original', () => {
    const service = {
      recordObservation: jest.fn(() => {
        throw new Error('metric failure');
      }),
    } as unknown as MetricsService;
    const response = responseOf(500);
    (response as Response & { body?: unknown }).body = {
      statusCode: 500,
      message: 'Error interno del servidor.',
    };
    const middleware = new MetricsMiddleware(service);

    expect(() => {
      middleware.use(requestOf(), response, jest.fn() as NextFunction);
      response.emit('finish');
    }).not.toThrow();
    expect(response.statusCode).toBe(500);
    expect((response as Response & { body?: unknown }).body).toEqual({
      statusCode: 500,
      message: 'Error interno del servidor.',
    });
  });

  it('excluye /metrics antes de instalar listeners', () => {
    const service = { recordObservation: jest.fn() } as unknown as MetricsService;
    const response = responseOf(200);
    const middleware = new MetricsMiddleware(service);
    const next = jest.fn() as NextFunction;

    middleware.use(
      requestOf({ path: '/metrics', route: { path: '/metrics' } }),
      response,
      next,
    );

    expect(next).toHaveBeenCalledTimes(1);
    expect(response.listenerCount('finish')).toBe(0);
    expect(response.listenerCount('close')).toBe(0);
  });
});
