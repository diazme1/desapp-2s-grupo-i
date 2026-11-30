import {
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ReadinessResponseDto } from './dto/readiness-response.dto';
import { DATABASE_READINESS } from './readiness.repository';
import type { DatabaseReadiness } from './readiness.repository';

@Injectable()
export class ReadinessService {
  constructor(
    @Inject(DATABASE_READINESS) private readonly database: DatabaseReadiness,
  ) {}

  async getReadiness(): Promise<ReadinessResponseDto> {
    if (!(await this.database.isAvailable())) {
      throw new ServiceUnavailableException(
        'La base de datos no está disponible.',
      );
    }
    return { status: 'ready' };
  }
}
