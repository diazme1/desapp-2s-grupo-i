import { Controller, Get } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { FunctionalMarketMetricsDto } from './dto/functional-market-metrics.dto';
import { MonitoringService } from './monitoring.service';

@ApiTags('Monitoreo')
@Controller('monitoring')
export class MonitoringController {
  constructor(private readonly monitoringService: MonitoringService) {}

  @Get('metrics')
  @ApiOperation({
    operationId: 'consultarMetricasFuncionales',
    summary: 'Consultar métricas funcionales agregadas del mercado',
  })
  @ApiOkResponse({
    description: 'Resumen agregado del estado actual del mercado.',
    type: FunctionalMarketMetricsDto,
  })
  @ApiServiceUnavailableResponse({
    description: 'No se pudo consultar PostgreSQL para obtener las métricas.',
    schema: {
      example: {
        statusCode: 503,
        message: 'Las métricas del mercado no están disponibles.',
      },
    },
  })
  getFunctionalMarketMetrics(): Promise<FunctionalMarketMetricsDto> {
    return this.monitoringService.getFunctionalMarketMetrics();
  }
}
