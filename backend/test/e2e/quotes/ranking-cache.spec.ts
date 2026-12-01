import { CACHE_MANAGER, type Cache } from '@nestjs/cache-manager';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { JwtTokenService } from '../../../src/auth/strategies/jwt-token.service';
import { TypeOrmQuotesRepository } from '../../../src/quotes/persistence/typeorm-quotes.repository';
import { UserRole } from '../../../src/users/domain/user';
import {
  createOrdersE2eApp,
  type OrdersE2eApp,
} from '../market/orders/orders-e2e-app';

const IDS = {
  admin: '30000000-0000-4000-8000-000000000001',
  buyer: '30000000-0000-4000-8000-000000000002',
  player: '30000000-0000-4000-8000-000000000003',
  team: '30000000-0000-4000-8000-000000000004',
  league: '30000000-0000-4000-8000-000000000005',
  stats: '30000000-0000-4000-8000-000000000006',
};

describe('GET /players/ranking con cache temporal', () => {
  let e2e: OrdersE2eApp;
  let adminToken: string;
  let buyerToken: string;
  let rankingRepositorySpy: jest.SpyInstance;
  const previousTtl = process.env.RANKING_CACHE_TTL_MS;

  beforeAll(async () => {
    process.env.RANKING_CACHE_TTL_MS = '30';
    e2e = await createOrdersE2eApp();
  });

  beforeEach(async () => {
    await e2e.resetData();
    await seedRankingAndMarket(e2e);
    adminToken = e2e.app.get(JwtTokenService).sign({
      sub: IDS.admin,
      correo: e2e.superadminEmail,
      rol: UserRole.SUPERADMIN,
    });
    buyerToken = e2e.app.get(JwtTokenService).sign({
      sub: IDS.buyer,
      correo: 'buyer@example.com',
      rol: UserRole.USER,
    });
    rankingRepositorySpy = jest.spyOn(
      e2e.app.get(TypeOrmQuotesRepository),
      'listarRanking',
    );
  });

  afterEach(() => rankingRepositorySpy?.mockRestore());

  afterAll(async () => {
    await e2e?.close();
    if (previousTtl === undefined) delete process.env.RANKING_CACHE_TTL_MS;
    else process.env.RANKING_CACHE_TTL_MS = previousTtl;
  });

  it('mantiene contrato HTTP, documenta la misma ruta y reutiliza un hit', async () => {
    const app = e2e.app.getHttpServer();
    const first = await request(app).get('/players/ranking').expect(200);
    const second = await request(app).get('/players/ranking').expect(200);

    expect(second.body).toEqual(first.body);
    expect(first.body).toEqual(
      expect.objectContaining({
        estrategia: 'ataque_decisivo',
        idRecalculo: expect.any(String),
        fechaHora: expect.any(String),
        jugadores: [
          expect.objectContaining({
            id: IDS.player,
            nombre: 'Ranking Player',
            equipo: 'Ranking FC',
            liga: 'RANK',
            cotizacion: expect.any(Number),
            tokensDisponibles: 100,
          }),
        ],
      }),
    );
    expect(rankingRepositorySpy).toHaveBeenCalledTimes(1);

    const docs = await request(app).get('/docs-json').expect(200);
    expect(docs.body.paths['/players/ranking'].get).toBeDefined();
  });

  it('separa estrategias y el ámbito activo en entradas independientes', async () => {
    const app = e2e.app.getHttpServer();
    const attack = await request(app)
      .get('/players/ranking?estrategia=ataque_decisivo')
      .expect(200);
    const creation = await request(app)
      .get('/players/ranking?estrategia=creacion_tecnica')
      .expect(200);
    await request(app).get('/players/ranking?estrategia=ataque_decisivo').expect(200);
    await request(app).get('/players/ranking?estrategia=creacion_tecnica').expect(200);

    expect(attack.body.estrategia).toBe('ataque_decisivo');
    expect(creation.body.estrategia).toBe('creacion_tecnica');
    expect(rankingRepositorySpy).toHaveBeenCalledTimes(2);
  });

  it('consulta PostgreSQL nuevamente al vencer el TTL', async () => {
    const app = e2e.app.getHttpServer();
    await request(app).get('/players/ranking').expect(200);
    await new Promise((resolve) => setTimeout(resolve, 50));
    await request(app).get('/players/ranking').expect(200);

    expect(rankingRepositorySpy).toHaveBeenCalledTimes(2);
  });

  it('invalida después de recálculo y cambio de estrategia activa', async () => {
    const app = e2e.app.getHttpServer();
    await request(app).get('/players/ranking').expect(200);
    await request(app)
      .post('/quotes/recalculate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ estrategia: 'creacion_tecnica' })
      .expect(200);
    const active = await request(app).get('/players/ranking').expect(200);

    expect(active.body.estrategia).toBe('creacion_tecnica');
    expect(rankingRepositorySpy).toHaveBeenCalledTimes(2);
  });

  it('invalida compra y venta confirmadas, pero no replay idempotente', async () => {
    const app = e2e.app.getHttpServer();
    await request(app).get('/players/ranking').expect(200);

    await request(app)
      .post('/orders/buy')
      .set('Authorization', `Bearer ${buyerToken}`)
      .set('Idempotency-Key', 'ranking-buy-1')
      .send({ idJugador: IDS.player, cantidadTokens: 1 })
      .expect(201);
    const afterBuy = await request(app).get('/players/ranking').expect(200);
    expect(afterBuy.body.jugadores[0].tokensDisponibles).toBe(99);

    await request(app)
      .post('/orders/buy')
      .set('Authorization', `Bearer ${buyerToken}`)
      .set('Idempotency-Key', 'ranking-buy-1')
      .send({ idJugador: IDS.player, cantidadTokens: 1 })
      .expect(201);
    await request(app).get('/players/ranking').expect(200);
    expect(rankingRepositorySpy).toHaveBeenCalledTimes(2);

    await request(app)
      .post('/orders/sell')
      .set('Authorization', `Bearer ${buyerToken}`)
      .set('Idempotency-Key', 'ranking-sell-1')
      .send({ idJugador: IDS.player, cantidadTokens: 1 })
      .expect(201);
    const afterSell = await request(app).get('/players/ranking').expect(200);
    expect(afterSell.body.jugadores[0].tokensDisponibles).toBe(100);
    expect(rankingRepositorySpy).toHaveBeenCalledTimes(3);
  });

  it('hace fallback a PostgreSQL si falla la lectura del cache', async () => {
    const app = e2e.app.getHttpServer();
    const cache = e2e.app.get<Cache>(CACHE_MANAGER);
    const getSpy = jest
      .spyOn(cache, 'get')
      .mockRejectedValueOnce(new Error('cache unavailable'));

    const response = await request(app).get('/players/ranking').expect(200);

    expect(response.body.estrategia).toBe('ataque_decisivo');
    expect(rankingRepositorySpy).toHaveBeenCalledTimes(1);
    getSpy.mockRestore();
    const metrics = await request(app).get('/metrics').expect(200);
    expect(metrics.text).toContain('ranking_cache_events_total');
    expect(metrics.text).toContain('state="fallback"');
  });
});

async function seedRankingAndMarket(e2e: OrdersE2eApp): Promise<void> {
  const db = e2e.dataSource;
  await db.query(
    `INSERT INTO usuarios (id, correo, password_hash, rol)
     VALUES ($1, $2, 'hash-admin', 'superadmin'),
            ($3, 'buyer@example.com', 'hash-buyer', 'usuario')`,
    [IDS.admin, e2e.superadminEmail, IDS.buyer],
  );
  await db.query(
    `INSERT INTO saldos_usuario (id_usuario, creditos_disponibles)
     VALUES ($1, 0), ($2, 100000)`,
    [IDS.admin, IDS.buyer],
  );
  await db.query(
    `INSERT INTO ligas (id, proveedor_id, codigo, nombre)
     VALUES ($1, 31, 'RANK', 'Ranking League')`,
    [IDS.league],
  );
  await db.query(
    `INSERT INTO equipos (id, proveedor_id, liga_id, nombre)
     VALUES ($1, 32, $2, 'Ranking FC')`,
    [IDS.team, IDS.league],
  );
  await db.query(
    `INSERT INTO jugadores (id, proveedor_id, equipo_id, nombre)
     VALUES ($1, 33, $2, 'Ranking Player')`,
    [IDS.player, IDS.team],
  );
  await db.query(
    `INSERT INTO estadisticas_jugadores
      (id, id_jugador, goles, asistencias, tiros, pases_clave, regates,
       faltas_cometidas, rating_whoscored)
     VALUES ($1, $2, 10, 5, 2, 1, 1, 1, 7.5)`,
    [IDS.stats, IDS.player],
  );

  const adminToken = e2e.app.get(JwtTokenService).sign({
    sub: IDS.admin,
    correo: e2e.superadminEmail,
    rol: UserRole.SUPERADMIN,
  });
  await request(e2e.app.getHttpServer())
    .post('/quotes/recalculate')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ estrategia: 'ataque_decisivo' })
    .expect(200);

  const [quote] = (await db.query(
    `SELECT id_recalculo AS "idRecalculo", id_version_estrategia AS "idVersionEstrategia",
            id_estadistica AS "idEstadistica"
     FROM cotizacion_vigente WHERE id_jugador = $1 AND tipo_estrategia = 'ataque_decisivo'`,
    [IDS.player],
  )) as Array<{ idRecalculo: string; idVersionEstrategia: string; idEstadistica: string }>;
  const lote = randomUUID();
  for (let numero = 1; numero <= 100; numero += 1) {
    await db.query(
      `INSERT INTO tokens
        (id_token, id_jugador, id_usuario_owner, numero_emision, id_lote_emision)
       VALUES ($1, $2, $3, $4, $5)`,
      [randomUUID(), IDS.player, IDS.admin, numero, lote],
    );
  }
  await db.query(
    `INSERT INTO tenencias_jugador
      (id_tenencia, id_usuario, id_jugador, cantidad_tokens)
     VALUES ($1, $2, $3, 100)`,
    [randomUUID(), IDS.admin, IDS.player],
  );
  expect(quote.idRecalculo).toEqual(expect.any(String));
}
