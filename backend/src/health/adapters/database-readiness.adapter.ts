import { Inject, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { DATABASE_DATA_SOURCE } from '../../database/database.module';
import type { DatabaseReadiness } from '../readiness.repository';

@Injectable()
export class DatabaseReadinessAdapter implements DatabaseReadiness {
  constructor(
    @Inject(DATABASE_DATA_SOURCE) private readonly dataSource: DataSource,
  ) {}

  async isAvailable(): Promise<boolean> {
    try {
      await this.dataSource.query('SELECT 1');
      return true;
    } catch {
      return false;
    }
  }
}
