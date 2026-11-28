import { FunctionalMarketMetricsDto } from './dto/functional-market-metrics.dto';

export const MONITORING_REPOSITORY = Symbol('MONITORING_REPOSITORY');

export interface MonitoringRepository {
  getFunctionalMarketMetrics(): Promise<FunctionalMarketMetricsDto>;
}
