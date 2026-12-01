import {
  EstrategiaCotizacion,
  type TipoEstrategiaCotizacion,
} from '../../../src/quotes/domain/estrategia-cotizacion';
import { RecalcularCotizacionesService } from '../../../src/quotes/recalcular-cotizaciones.service';
import type {
  QuoteRecalculationRepository,
  QuoteRecalculationUnitOfWork,
} from '../../../src/quotes/quote-recalculation.repository';

function preparar(fallar = false) {
  const version = (tipo: TipoEstrategiaCotizacion) => ({
    id: `version-${tipo}`,
    tipoEstrategia: tipo,
    numeroVersion: 1,
    pesos: EstrategiaCotizacion.versionInicial(tipo).pesos,
  });
  const unitOfWork = {
    contarJugadores: jest.fn().mockResolvedValue(1),
    listarUltimasEstadisticas: jest.fn().mockResolvedValue([
      {
        idEstadistica: 'stats-1',
        idJugador: 'player-1',
        goles: 1,
        asistencias: 1,
        tiros: 1,
        pasesClave: 1,
        regates: 1,
        faltasCometidas: 0,
        ratingWhoScored: 1,
      },
    ]),
    obtenerUltimaVersionEstrategia: jest.fn((tipo: TipoEstrategiaCotizacion) =>
      Promise.resolve(version(tipo))),
    crearVersionEstrategia: jest.fn(),
    guardarCorrida: jest.fn().mockResolvedValue(undefined),
    guardarCotizaciones: jest
      .fn()
      .mockRejectedValue(fallar ? new Error('rollback') : undefined),
    activarCorrida: jest.fn().mockResolvedValue(undefined),
  } as unknown as jest.Mocked<QuoteRecalculationUnitOfWork>;
  if (!fallar) unitOfWork.guardarCotizaciones.mockResolvedValue(undefined);
  const repository = {
    ejecutarEnTransaccion: jest.fn(async (operation) => operation(unitOfWork)),
  } as unknown as jest.Mocked<QuoteRecalculationRepository>;
  const ranking = { invalidar: jest.fn().mockResolvedValue(undefined) };
  return { repository, ranking, unitOfWork };
}

describe('Invalidación posterior al recálculo', () => {
  it('invalida sólo después de que la transacción confirma', async () => {
    const { repository, ranking } = preparar();
    const service = new RecalcularCotizacionesService(repository, ranking as never);

    await service.ejecutar('ataque_decisivo');

    expect(ranking.invalidar).toHaveBeenCalledWith('recalculo');
  });

  it('no invalida cuando la transacción falla y hace rollback', async () => {
    const { repository, ranking } = preparar(true);
    const service = new RecalcularCotizacionesService(repository, ranking as never);

    await expect(service.ejecutar('ataque_decisivo')).rejects.toThrow('rollback');
    expect(ranking.invalidar).not.toHaveBeenCalled();
  });
});
