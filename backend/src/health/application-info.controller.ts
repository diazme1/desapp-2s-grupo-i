import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApplicationInfoResponseDto } from './dto/application-info-response.dto';
import { ApplicationInfoService } from './application-info.service';

@ApiTags('Salud')
@Controller('info')
export class ApplicationInfoController {
  constructor(private readonly applicationInfo: ApplicationInfoService) {}

  @Get()
  @ApiOperation({
    operationId: 'consultarInformacionAplicacion',
    summary: 'Consultar nombre y versión de la aplicación',
  })
  @ApiOkResponse({
    description: 'Información pública de la aplicación.',
    type: ApplicationInfoResponseDto,
  })
  getInfo(): ApplicationInfoResponseDto {
    return this.applicationInfo.getInfo();
  }
}
