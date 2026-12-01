import { Controller, Get } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ReadinessResponseDto } from './dto/readiness-response.dto';
import { ReadinessService } from './readiness.service';

@ApiTags('Salud')
@Controller('health')
export class ReadinessController {
  constructor(private readonly readinessService: ReadinessService) {}

  @Get('readiness')
  @ApiOperation({
    operationId: 'consultarReadiness',
    summary: 'Comprobar que la API y PostgreSQL están disponibles',
  })
  @ApiOkResponse({
    description: 'La API está lista.',
    type: ReadinessResponseDto,
  })
  @ApiServiceUnavailableResponse({
    description: 'PostgreSQL no está disponible.',
    schema: {
      example: {
        statusCode: 503,
        message: 'La base de datos no está disponible.',
      },
    },
  })
  getReadiness(): Promise<ReadinessResponseDto> {
    return this.readinessService.getReadiness();
  }
}
