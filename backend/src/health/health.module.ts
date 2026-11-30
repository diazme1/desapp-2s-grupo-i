import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { ApplicationInfoController } from './application-info.controller';
import { ApplicationInfoService } from './application-info.service';
import { DatabaseReadinessAdapter } from './adapters/database-readiness.adapter';
import { HealthController } from './health.controller';
import { HealthService } from './health.service';
import { DATABASE_READINESS } from './readiness.repository';
import { ReadinessController } from './readiness.controller';
import { ReadinessService } from './readiness.service';

@Module({
  imports: [DatabaseModule],
  controllers: [
    HealthController,
    ReadinessController,
    ApplicationInfoController,
  ],
  providers: [
    HealthService,
    DatabaseReadinessAdapter,
    {
      provide: DATABASE_READINESS,
      useExisting: DatabaseReadinessAdapter,
    },
    ReadinessService,
    ApplicationInfoService,
  ],
})
export class HealthModule {}
