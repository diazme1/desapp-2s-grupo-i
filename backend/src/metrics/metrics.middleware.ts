import { Injectable, type NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { MetricsService } from './metrics.service';
import {
  isMetricsRequest,
  normalizeRoute,
} from './route-normalizer';

@Injectable()
export class MetricsMiddleware implements NestMiddleware {
  constructor(private readonly metricsService: MetricsService) {}

  use(request: Request, response: Response, next: NextFunction): void {
    if (isMetricsRequest(request)) {
      next();
      return;
    }

    const startedAt = process.hrtime.bigint();
    let settled = false;

    const cleanup = (): void => {
      response.removeListener('finish', onFinish);
      response.removeListener('close', onClose);
    };

    const onFinish = (): void => {
      if (settled) return;
      settled = true;
      cleanup();

      try {
        const durationSeconds =
          Number(process.hrtime.bigint() - startedAt) / 1_000_000_000;
        this.metricsService.recordObservation({
          method: request.method,
          route: normalizeRoute(request),
          status: response.statusCode,
          durationSeconds,
        });
      } catch {
        // La instrumentación nunca debe alterar la respuesta original.
      }
    };

    const onClose = (): void => {
      if (settled) return;
      settled = true;
      cleanup();
    };

    response.once('finish', onFinish);
    response.once('close', onClose);
    next();
  }
}
