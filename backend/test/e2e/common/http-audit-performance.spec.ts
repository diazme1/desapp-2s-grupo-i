import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DATABASE_DATA_SOURCE } from '../../../src/database/database.module';
import { HealthModule } from '../../../src/health/health.module';
import { configureApp } from '../../../src/configure-app';

async function createBenchmarkApp(
  enableHttpAudit: boolean,
): Promise<INestApplication> {
  const testingModule = Test.createTestingModule({
    imports: [HealthModule],
  }).overrideProvider(DATABASE_DATA_SOURCE).useValue({
    isInitialized: false,
    query: jest.fn(),
  });
  const module = await testingModule.compile();
  const app = module.createNestApplication();
  configureApp(app, { enableHttpAudit });
  await app.init();
  return app;
}

async function measureP95(app: INestApplication): Promise<number> {
  for (let index = 0; index < 20; index += 1) {
    await request(app.getHttpServer()).get('/health').expect(200);
  }

  const durations: number[] = [];
  for (let index = 0; index < 100; index += 1) {
    const start = process.hrtime.bigint();
    await request(app.getHttpServer()).get('/health').expect(200);
    durations.push(Number(process.hrtime.bigint() - start) / 1_000_000);
  }
  durations.sort((left, right) => left - right);
  return durations[Math.ceil(durations.length * 0.95) - 1];
}

describe('auditoría HTTP: benchmark', () => {
  it('mantiene el overhead de auditoría dentro de 5 ms en p95', async () => {
    const write = jest
      .spyOn(process.stdout, 'write')
      .mockImplementation(() => true);
    let baseline: INestApplication | undefined;
    let audited: INestApplication | undefined;
    try {
      baseline = await createBenchmarkApp(false);
      audited = await createBenchmarkApp(true);
      const baselineP95 = await measureP95(baseline);
      const auditedP95 = await measureP95(audited);
      expect(auditedP95 - baselineP95).toBeLessThanOrEqual(5);
    } finally {
      write.mockRestore();
      await audited?.close();
      await baseline?.close();
    }
  }, 120_000);
});
