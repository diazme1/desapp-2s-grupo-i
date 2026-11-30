import { Module } from '@nestjs/common';
import {
  DATABASE_DATA_SOURCE,
  DatabaseModule,
} from '../database/database.module';
import { MonitoringController } from './monitoring.controller';
import { MONITORING_REPOSITORY } from './monitoring.repository';
import { MonitoringService } from './monitoring.service';
import { TypeOrmMonitoringMetricsRepository } from './persistence/typeorm-monitoring-metrics.repository';

@Module({
  imports: [DatabaseModule],
  controllers: [MonitoringController],
  providers: [
    {
      provide: MONITORING_REPOSITORY,
      inject: [DATABASE_DATA_SOURCE],
      useFactory: (dataSource: import('typeorm').DataSource) =>
        new TypeOrmMonitoringMetricsRepository(dataSource),
    },
    MonitoringService,
  ],
})
export class MonitoringModule {}
