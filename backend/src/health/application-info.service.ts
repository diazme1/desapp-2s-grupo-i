import { Injectable } from '@nestjs/common';
import { ApplicationInfoResponseDto } from './dto/application-info-response.dto';

@Injectable()
export class ApplicationInfoService {
  getInfo(): ApplicationInfoResponseDto {
    return {
      name: 'Football Player Market API',
      version: '1.0.0',
    };
  }
}
