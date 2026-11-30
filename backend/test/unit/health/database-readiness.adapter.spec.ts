import { DataSource } from 'typeorm';
import { DatabaseReadinessAdapter } from '../../../src/health/adapters/database-readiness.adapter';

describe('DatabaseReadinessAdapter', () => {
  it('returns true when PostgreSQL answers the probe', async () => {
    const query = jest.fn().mockResolvedValue([{ '?column?': 1 }]);
    const adapter = new DatabaseReadinessAdapter({
      query,
    } as unknown as DataSource);

    await expect(adapter.isAvailable()).resolves.toBe(true);
    expect(query).toHaveBeenCalledWith('SELECT 1');
  });

  it('returns false when PostgreSQL rejects the probe', async () => {
    const query = jest.fn().mockRejectedValue(new Error('connection refused'));
    const adapter = new DatabaseReadinessAdapter({
      query,
    } as unknown as DataSource);

    await expect(adapter.isAvailable()).resolves.toBe(false);
  });
});
