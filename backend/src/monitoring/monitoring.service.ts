import {
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { FunctionalMarketMetricsDto } from './dto/functional-market-metrics.dto';
import { MONITORING_REPOSITORY } from './monitoring.repository';
import type { MonitoringRepository } from './monitoring.repository';

@Injectable()
export class MonitoringService {
  constructor(
    @Inject(MONITORING_REPOSITORY)
    private readonly monitoringRepository: MonitoringRepository,
  ) {}

  async getFunctionalMarketMetrics(): Promise<FunctionalMarketMetricsDto> {
    try {
      return await this.monitoringRepository.getFunctionalMarketMetrics();
    } catch {
      throw new ServiceUnavailableException(
        'Las métricas del mercado no están disponibles.',
      );
    }
  }
}
