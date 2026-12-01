import { Controller, Get, Res } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { MetricsService } from './metrics.service';

@ApiTags('Observabilidad')
@Controller()
export class MetricsController {
  constructor(private readonly metricsService: MetricsService) {}

  @Get('metrics')
  @ApiOperation({
    operationId: 'consultarMetricas',
    summary: 'Consultar métricas Prometheus de la API',
  })
  @ApiProduces('text/plain')
  @ApiOkResponse({
    description: 'Familias de métricas en formato de texto Prometheus.',
    content: {
      'text/plain': {
        schema: { type: 'string' },
      },
    },
  })
  async getMetrics(@Res({ passthrough: true }) response: Response): Promise<string> {
    response.setHeader('Content-Type', this.metricsService.contentType);
    return this.metricsService.metrics();
  }
}
