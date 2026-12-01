import { ConfigService } from '@nestjs/config';
import { OrdersService } from '../../../../src/market/orders/orders.service';
import type { OrdersRepository } from '../../../../src/market/orders/orders.repository';
import { Cotizacion } from '../../../../src/quotes/domain/cotizacion';

function resultado(
  tipo: 'confirmada' | 'replay',
  orderType: 'COMPRA' | 'VENTA' = 'COMPRA',
) {
  return {
    tipo,
    orden: {
      idOperacion: 'operacion-1',
      tipo: orderType,
      claveIdempotencia: 'idempotency-1',
      compradorId: 'buyer-1',
      vendedorId: 'seller-1',
      jugadorId: 'player-1',
      cantidadTokens: 1,
      cotizacion: Cotizacion.fromDecimal('12.34'),
      importeCreditos: 1234n,
      estrategia: 'ataque_decisivo' as const,
      idVersionEstrategia: 'version-1',
      idRecalculo: 'recalculo-1',
      fechaHora: new Date('2026-01-01T00:00:00.000Z'),
    },
    auditoria: null,
    tokensTransferidos: [],
    saldoComprador: null,
    saldoVendedor: null,
    tenenciaComprador: null,
    tenenciaVendedor: null,
  };
}

function createService(orderResult: ReturnType<typeof resultado>) {
  const repository = {
    enTransaccion: jest.fn().mockResolvedValue(orderResult),
  } as unknown as jest.Mocked<OrdersRepository>;
  const config = {
    get: jest.fn().mockReturnValue('admin@example.com'),
  } as unknown as ConfigService;
  const ranking = { invalidar: jest.fn().mockResolvedValue(undefined) };
  return {
    service: new OrdersService(repository, config, ranking as never),
    repository,
    ranking,
  };
}

describe('Invalidación posterior a órdenes de mercado', () => {
  it('invalida después de una compra confirmada y venta confirmada', async () => {
    const buy = createService(resultado('confirmada'));
    await buy.service.comprar('buyer-1', { idJugador: 'player-1', cantidadTokens: 1 }, 'buy-1');
    expect(buy.ranking.invalidar).toHaveBeenCalledWith('compra');

    const sell = createService(resultado('confirmada', 'VENTA'));
    await sell.service.vender('seller-1', { idJugador: 'player-1', cantidadTokens: 1 }, 'sell-1');
    expect(sell.ranking.invalidar).toHaveBeenCalledWith('venta');
  });

  it('no invalida replay idempotente ni error de transacción', async () => {
    const replay = createService(resultado('replay'));
    await replay.service.comprar('buyer-1', { idJugador: 'player-1', cantidadTokens: 1 }, 'buy-1');
    expect(replay.ranking.invalidar).not.toHaveBeenCalled();

    const failure = createService(resultado('confirmada'));
    failure.repository.enTransaccion.mockRejectedValueOnce(new Error('rollback'));
    await expect(
      failure.service.comprar('buyer-1', { idJugador: 'player-1', cantidadTokens: 1 }, 'buy-1'),
    ).rejects.toThrow('rollback');
    expect(failure.ranking.invalidar).not.toHaveBeenCalled();
  });
});
