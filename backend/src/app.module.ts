import { DynamicModule, Module } from '@nestjs/common';
import { CacheModule } from '@nestjs/cache-manager';
import { ConfigModule } from '@nestjs/config';
import { ConfigService } from '@nestjs/config';
import { validateEnvironment } from './config/environment';
import { HealthModule } from './health/health.module';
import { AuthModule } from './auth/auth.module';
import { PlayersModule } from './players/players.module';
import { QuotesModule } from './quotes/quotes.module';
import { MarketModule } from './market/market.module';
import { MlPlayersModule } from './ml-players/ml-players.module';
import { MetricsModule } from './metrics/metrics.module';
import { MonitoringModule } from './monitoring/monitoring.module';

@Module({})
export class AppModule {
  static register(envFilePath = '.env'): DynamicModule {
    return {
      module: AppModule,
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          envFilePath,
          validate: validateEnvironment,
        }),
        CacheModule.registerAsync({
          isGlobal: true,
          imports: [ConfigModule],
          inject: [ConfigService],
          useFactory: (config: ConfigService) => ({
            ttl: Math.max(0, config.getOrThrow<number>('RANKING_CACHE_TTL_MS')),
          }),
        }),
        HealthModule,
        AuthModule,
        QuotesModule,
        PlayersModule,
        MarketModule,
        MlPlayersModule,
        MetricsModule,
        MonitoringModule,
      ],
    };
  }
}
