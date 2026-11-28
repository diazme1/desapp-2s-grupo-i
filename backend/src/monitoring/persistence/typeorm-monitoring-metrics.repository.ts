import { DataSource } from 'typeorm';
import { FunctionalMarketMetricsDto } from '../dto/functional-market-metrics.dto';
import { MonitoringRepository } from '../monitoring.repository';

interface FunctionalMarketMetricsRow {
  estrategiaActiva: string | null;
  jugadoresCotizados: number | string;
  ultimaActualizacion: Date | string | null;
  tokensDisponibles: number | string;
  operacionesRealizadas: number | string;
}

export class TypeOrmMonitoringMetricsRepository implements MonitoringRepository {
  constructor(private readonly dataSource: DataSource) {}

  async getFunctionalMarketMetrics(): Promise<FunctionalMarketMetricsDto> {
    const rows = (await this.dataSource.query(`
      WITH corrida_activa AS (
        SELECT
          activo.id_recalculo,
          activo.tipo_estrategia,
          activo.actualizado_en,
          recalculo.jugadores_cotizados
        FROM recalculo_cotizacion_activo activo
        LEFT JOIN recalculos_cotizacion recalculo
          ON recalculo.id = activo.id_recalculo
        WHERE activo.id = 1
      )
      SELECT
        CASE WHEN corrida_activa.id_recalculo IS NULL
          THEN NULL ELSE corrida_activa.tipo_estrategia END AS "estrategiaActiva",
        CASE WHEN corrida_activa.id_recalculo IS NULL
          THEN 0 ELSE COALESCE(corrida_activa.jugadores_cotizados, 0) END::int AS "jugadoresCotizados",
        CASE WHEN corrida_activa.id_recalculo IS NULL
          THEN NULL ELSE corrida_activa.actualizado_en END AS "ultimaActualizacion",
        (
          SELECT COUNT(*)::int
          FROM tokens token
          INNER JOIN usuarios propietario
            ON propietario.id = token.id_usuario_owner
          WHERE propietario.rol = 'superadmin'
        ) AS "tokensDisponibles",
        (SELECT COUNT(*)::int FROM transacciones_mercado) AS "operacionesRealizadas"
      FROM (VALUES (1)) AS base(fila)
      LEFT JOIN corrida_activa ON TRUE
    `)) as FunctionalMarketMetricsRow[];

    const row = rows[0];
    if (!row) throw new Error('La consulta no devolvió métricas.');

    return {
      estrategiaActiva: row.estrategiaActiva,
      jugadoresCotizados: Number(row.jugadoresCotizados),
      ultimaActualizacion: row.ultimaActualizacion
        ? new Date(row.ultimaActualizacion).toISOString()
        : null,
      tokensDisponibles: Number(row.tokensDisponibles),
      operacionesRealizadas: Number(row.operacionesRealizadas),
    };
  }
}
