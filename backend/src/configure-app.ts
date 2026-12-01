import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { NextFunction, Request, Response } from 'express';
import { HttpAuditInterceptor } from './common/audit/http-audit.interceptor';
import { startHttpAuditRequest } from './common/audit/http-audit.event';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { MetricsMiddleware } from './metrics/metrics.middleware';

export interface ConfigureAppOptions {
  enableHttpAudit?: boolean;
}

export function configureApp(
  app: INestApplication,
  options: ConfigureAppOptions = {},
): void {
  const enableHttpAudit = options.enableHttpAudit !== false;
  try {
    const metricsMiddleware = app.get(MetricsMiddleware);
    app.use(metricsMiddleware.use.bind(metricsMiddleware));
  } catch {
    // Los módulos mínimos de algunos tests no importan MetricsModule.
  }
  app.useGlobalFilters(new HttpExceptionFilter(enableHttpAudit));
  if (enableHttpAudit) {
    app.use((request: Request, _response: Response, next: NextFunction) => {
      startHttpAuditRequest(request);
      next();
    });
    app.useGlobalInterceptors(new HttpAuditInterceptor());
  }
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      errorHttpStatusCode: 422,
    }),
  );
  const config = new DocumentBuilder()
    .setTitle('Football Player Market API')
    .setDescription(
      'API REST de Football Player Market: salud, monitoreo, autenticación, catálogo y pronóstico ML de estadísticas.',
    )
    .setVersion('1.0.0')
    .addBearerAuth(
      { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      'bearerAuth',
    )
    .addApiKey(
      { type: 'apiKey', in: 'header', name: 'X-API-Key' },
      'catalogRefreshApiKey',
    )
    .build();
  const document = SwaggerModule.createDocument(app, config);
  document.openapi = '3.0.3';
  document.security = [];
  const schema = document.components?.schemas?.HealthResponseDto;
  if (schema && !('$ref' in schema)) schema.additionalProperties = false;
  SwaggerModule.setup('docs', app, document, { jsonDocumentUrl: 'docs-json' });
}
