import {
  CallHandler,
  ExecutionContext,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import type { Response } from 'express';
import { Observable, catchError, finalize, throwError } from 'rxjs';
import {
  emitHttpAuditOnce,
  httpStatusFromException,
  startHttpAuditRequest,
  type AuditRequest,
} from './http-audit.event';

@Injectable()
export class HttpAuditInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();

    const http = context.switchToHttp();
    const request = http.getRequest<AuditRequest>();
    const response = http.getResponse<Response>();
    startHttpAuditRequest(request);

    let failed = false;
    try {
      return next.handle().pipe(
        catchError((exception: unknown) => {
          failed = true;
          emitHttpAuditOnce({
            request,
            statusCode: httpStatusFromException(exception),
          });
          return throwError(() => exception);
        }),
        finalize(() => {
          if (!failed) {
            emitHttpAuditOnce({
              request,
              statusCode: response.statusCode,
            });
          }
        }),
      );
    } catch (exception) {
      emitHttpAuditOnce({
        request,
        statusCode: httpStatusFromException(exception),
      });
      throw exception;
    }
  }
}
