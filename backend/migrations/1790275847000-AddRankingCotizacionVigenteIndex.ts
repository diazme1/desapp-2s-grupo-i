import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddRankingCotizacionVigenteIndex1790275847000
  implements MigrationInterface
{
  name = 'AddRankingCotizacionVigenteIndex1790275847000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_cotizacion_vigente_tipo_recalculo
      ON cotizacion_vigente (tipo_estrategia, id_recalculo)
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'DROP INDEX IF EXISTS idx_cotizacion_vigente_tipo_recalculo',
    );
  }
}
