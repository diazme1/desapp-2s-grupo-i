import { ApiProperty } from '@nestjs/swagger';

export class ApplicationInfoResponseDto {
  @ApiProperty({ example: 'Football Player Market API' })
  name!: string;

  @ApiProperty({ example: '1.0.0' })
  version!: string;
}
