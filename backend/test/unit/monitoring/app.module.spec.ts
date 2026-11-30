import { DynamicModule } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppModule } from '../../../src/app.module';
import { HealthModule } from '../../../src/health/health.module';
import { MonitoringModule } from '../../../src/monitoring/monitoring.module';

describe('AppModule', () => {
  afterEach(() => jest.restoreAllMocks());

  it('registers health and functional monitoring modules', () => {
    jest
      .spyOn(ConfigModule, 'forRoot')
      .mockReturnValue({ module: ConfigModule } as DynamicModule);
    const definition = AppModule.register('.env.test');

    expect(definition.module).toBe(AppModule);
    expect(definition.imports).toContain(HealthModule);
    expect(definition.imports).toContain(MonitoringModule);

    const defaultDefinition = AppModule.register();
    expect(defaultDefinition.imports).toContain(MonitoringModule);
    expect(ConfigModule.forRoot).toHaveBeenLastCalledWith(
      expect.objectContaining({ envFilePath: '.env' }),
    );
  });
});
