import { validateEnvironment } from '../../src/config/environment';

const validDatabaseConfig = {
  DATABASE_URL: 'postgres://postgres:postgres@localhost:5432/football_market_test',
};

describe('Configuración de RANKING_CACHE_TTL_MS', () => {
  let warnSpy: jest.SpyInstance;

  beforeEach(() => {
    warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    warnSpy.mockRestore();
  });

  it.each([
    ['ausente', undefined],
    ['vacío', ''],
    ['no numérico', 'mucho'],
  ])('usa 30.000 ms y emite warning cuando el valor está %s', (_case, value) => {
    const result = validateEnvironment({
      ...validDatabaseConfig,
      ...(value === undefined ? {} : { RANKING_CACHE_TTL_MS: value }),
    });

    expect(result.RANKING_CACHE_TTL_MS).toBe(30_000);
    expect(warnSpy).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['cero', '0', 0],
    ['negativo', '-1', -1],
  ])('deshabilita cache con valor %s sin warning inválido', (_case, value, expected) => {
    const result = validateEnvironment({
      ...validDatabaseConfig,
      RANKING_CACHE_TTL_MS: value,
    });

    expect(result.RANKING_CACHE_TTL_MS).toBe(expected);
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it('usa un entero positivo sin emitir warning', () => {
    const result = validateEnvironment({
      ...validDatabaseConfig,
      RANKING_CACHE_TTL_MS: '4500',
    });

    expect(result.RANKING_CACHE_TTL_MS).toBe(4500);
    expect(warnSpy).not.toHaveBeenCalled();
  });
});
