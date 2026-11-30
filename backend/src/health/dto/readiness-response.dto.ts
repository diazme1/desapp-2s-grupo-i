import { ApiProperty } from '@nestjs/swagger';

export class ReadinessResponseDto {
  @ApiProperty({ enum: ['ready'], example: 'ready' })
  status!: 'ready';
}
