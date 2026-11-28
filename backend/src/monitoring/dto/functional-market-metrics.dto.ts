import { ApiProperty } from '@nestjs/swagger';

export class FunctionalMarketMetricsDto {
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'ataque_decisivo',
    description: 'Estrategia asociada a la corrida activa.',
  })
  estrategiaActiva!: string | null;

  @ApiProperty({
    example: 32,
    minimum: 0,
    description: 'Jugadores incluidos en la corrida activa.',
  })
  jugadoresCotizados!: number;

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    example: '2026-11-28T15:30:00.000Z',
    description: 'Fecha de activación de la corrida, en UTC.',
  })
  ultimaActualizacion!: string | null;

  @ApiProperty({
    example: 120,
    minimum: 0,
    description: 'Tokens cuyo propietario actual es superadmin.',
  })
  tokensDisponibles!: number;

  @ApiProperty({
    example: 47,
    minimum: 0,
    description: 'Total de transacciones de compra y venta persistidas.',
  })
  operacionesRealizadas!: number;
}
