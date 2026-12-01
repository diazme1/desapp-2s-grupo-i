import { getCatalogRefreshApiKeyConfigurationIssue } from '../auth/catalog-refresh-api-key';

export function validateEnvironment(config: Record<string, unknown>): {
  PORT: number;
  DATABASE_URL: string;
  CATALOG_REFRESH_API_KEY?: string;
  JWT_SECRET?: string;
  JWT_EXPIRES_IN?: string;
  JWT_ALGORITHM?: string;
  SUPERADMIN_EMAIL?: string;
  SUPERADMIN_PASSWORD?: string;
  MARKET_TOKENIZATION_REQUIRE_STATS: boolean;
  FOOTBALL_DATA_API_URL?: string;
  FOOTBALL_DATA_API_TOKEN?: string;
  FOOTBALL_DATA_COMPETITIONS?: string;
  FOOTBALL_DATA_MAX_TEAMS?: number;
  FOOTBALL_DATA_REQUEST_DELAY_MS?: number;
  RANKING_CACHE_TTL_MS: number;
} {
  const databaseUrl = config.DATABASE_URL;
  if (typeof databaseUrl !== 'string' || databaseUrl.trim() === '') {
    throw new Error('DATABASE_URL es obligatoria y debe apuntar a PostgreSQL.');
  }

  const raw = config.PORT;
  let port = 3000;
  if (raw !== undefined) {
    if (typeof raw !== 'string' || !/^[0-9]+$/.test(raw)) {
      throw new Error('PORT debe ser un entero entre 1 y 65535.');
    }
    port = Number(raw);
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT debe ser un entero entre 1 y 65535.');
  }

  const jwtSecret = config.JWT_SECRET;
  const isTest = process.env.NODE_ENV === 'test';
  if (!isTest && (typeof jwtSecret !== 'string' || jwtSecret.length < 32)) {
    throw new Error('JWT_SECRET debe tener al menos 32 caracteres.');
  }

  const jwtExpiresIn = config.JWT_EXPIRES_IN;
  if (
    jwtExpiresIn !== undefined &&
    (typeof jwtExpiresIn !== 'string' || !/^\d+(s|m|h|d)$/.test(jwtExpiresIn))
  ) {
    throw new Error('JWT_EXPIRES_IN debe usar un formato como 15m, 1h o 1d.');
  }

  const algorithm = config.JWT_ALGORITHM;
  if (
    algorithm !== undefined &&
    !['HS256', 'HS384', 'HS512'].includes(String(algorithm))
  ) {
    throw new Error('JWT_ALGORITHM debe ser HS256, HS384 o HS512.');
  }

  const superadminEmail = optionalTrimmedString(config.SUPERADMIN_EMAIL);
  const superadminPassword = optionalPasswordString(config.SUPERADMIN_PASSWORD);
  if ((superadminEmail === undefined) !== (superadminPassword === undefined)) {
    throw new Error(
      'SUPERADMIN_EMAIL y SUPERADMIN_PASSWORD deben configurarse juntos.',
    );
  }
  if (superadminEmail !== undefined) {
    const atIndex = superadminEmail.indexOf('@');
    const domainDotIndex = superadminEmail.indexOf('.', atIndex + 1);
    if (
      atIndex <= 0 ||
      atIndex !== superadminEmail.lastIndexOf('@') ||
      /\s/.test(superadminEmail) ||
      domainDotIndex <= atIndex + 1 ||
      domainDotIndex === superadminEmail.length - 1
    ) {
      throw new Error('SUPERADMIN_EMAIL debe ser un correo válido.');
    }
  }
  const isSharedSuperadminCredential =
    superadminEmail?.toLowerCase() === 'admin@gmail.com' &&
    superadminPassword === 'admin';
  if (
    superadminPassword !== undefined &&
    superadminPassword.length < 8 &&
    !isSharedSuperadminCredential
  ) {
    throw new Error('SUPERADMIN_PASSWORD debe tener al menos 8 caracteres.');
  }

  const requirePlayerStats = parseBooleanConfig(
    config.MARKET_TOKENIZATION_REQUIRE_STATS,
    false,
    'MARKET_TOKENIZATION_REQUIRE_STATS',
  );

  const rankingCacheTtlMs = parseRankingCacheTtl(config.RANKING_CACHE_TTL_MS);

  const catalogRefreshApiKey = config.CATALOG_REFRESH_API_KEY;
  const catalogRefreshApiKeyIssue =
    getCatalogRefreshApiKeyConfigurationIssue(catalogRefreshApiKey);
  if (
    catalogRefreshApiKeyIssue !== undefined &&
    !(isTest && catalogRefreshApiKey === undefined)
  ) {
    throw new Error(
      catalogRefreshApiKeyConfigurationError(catalogRefreshApiKeyIssue),
    );
  }

  const rawMaxTeams = config.FOOTBALL_DATA_MAX_TEAMS;
  const maxTeamsValue =
    typeof rawMaxTeams === 'string' && rawMaxTeams.trim() !== ''
      ? rawMaxTeams.trim()
      : undefined;
  let maxTeams: number | undefined;
  if (maxTeamsValue !== undefined) {
    if (!/^\d+$/.test(maxTeamsValue) || Number(maxTeamsValue) < 1) {
      throw new Error('FOOTBALL_DATA_MAX_TEAMS debe ser un entero positivo.');
    }
    maxTeams = Number(maxTeamsValue);
  }

  const rawRequestDelay = config.FOOTBALL_DATA_REQUEST_DELAY_MS;
  const requestDelayValue =
    typeof rawRequestDelay === 'string' && rawRequestDelay.trim() !== ''
      ? rawRequestDelay.trim()
      : undefined;
  let requestDelayMs: number | undefined;
  if (requestDelayValue !== undefined) {
    if (!/^\d+$/.test(requestDelayValue) || Number(requestDelayValue) < 0) {
      throw new Error(
        'FOOTBALL_DATA_REQUEST_DELAY_MS debe ser un entero mayor o igual a cero.',
      );
    }
    requestDelayMs = Number(requestDelayValue);
  }

  return {
    PORT: port,
    DATABASE_URL: databaseUrl,
    ...(typeof catalogRefreshApiKey === 'string' && {
      CATALOG_REFRESH_API_KEY: catalogRefreshApiKey,
    }),
    ...(typeof jwtSecret === 'string' && { JWT_SECRET: jwtSecret }),
    ...(superadminEmail !== undefined && {
      SUPERADMIN_EMAIL: superadminEmail.toLowerCase(),
    }),
    ...(superadminPassword !== undefined && {
      SUPERADMIN_PASSWORD: superadminPassword,
    }),
    MARKET_TOKENIZATION_REQUIRE_STATS: requirePlayerStats,
    RANKING_CACHE_TTL_MS: rankingCacheTtlMs,
    JWT_EXPIRES_IN: typeof jwtExpiresIn === 'string' ? jwtExpiresIn : '15m',
    JWT_ALGORITHM: typeof algorithm === 'string' ? algorithm : 'HS256',
    ...(typeof config.FOOTBALL_DATA_API_URL === 'string' && {
      FOOTBALL_DATA_API_URL: config.FOOTBALL_DATA_API_URL,
    }),
    ...(typeof config.FOOTBALL_DATA_API_TOKEN === 'string' && {
      FOOTBALL_DATA_API_TOKEN: config.FOOTBALL_DATA_API_TOKEN,
    }),
    ...(typeof config.FOOTBALL_DATA_COMPETITIONS === 'string' && {
      FOOTBALL_DATA_COMPETITIONS: config.FOOTBALL_DATA_COMPETITIONS,
    }),
    ...(maxTeams !== undefined && { FOOTBALL_DATA_MAX_TEAMS: maxTeams }),
    ...(requestDelayMs !== undefined && {
      FOOTBALL_DATA_REQUEST_DELAY_MS: requestDelayMs,
    }),
  };
}

function parseRankingCacheTtl(value: unknown): number {
  if (value === undefined || (typeof value === 'string' && value.trim() === '')) {
    console.warn(
      'RANKING_CACHE_TTL_MS ausente o vacío; se usará el valor predeterminado de 30000 ms.',
    );
    return 30_000;
  }

  const normalized = String(value).trim();
  if (!/^-?\d+$/.test(normalized) || !Number.isSafeInteger(Number(normalized))) {
    console.warn(
      'RANKING_CACHE_TTL_MS no es numérico; se usará el valor predeterminado de 30000 ms.',
    );
    return 30_000;
  }

  return Number(normalized);
}

function parseBooleanConfig(
  value: unknown,
  defaultValue: boolean,
  name: string,
): boolean {
  if (value === undefined || (typeof value === 'string' && value.trim() === ''))
    return defaultValue;
  const normalized = String(value).trim().toLowerCase();
  if (normalized === 'true') return true;
  if (normalized === 'false') return false;
  throw new Error(`${name} debe ser true o false.`);
}

function optionalTrimmedString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
}

function optionalPasswordString(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.trim() === '') return undefined;
  return value;
}

function catalogRefreshApiKeyConfigurationError(
  issue: NonNullable<
    ReturnType<typeof getCatalogRefreshApiKeyConfigurationIssue>
  >,
): string {
  const descriptions = {
    missing: 'es obligatoria fuera del ambiente de tests',
    empty: 'no puede estar vacía',
    'only-spaces': 'no puede estar compuesta solo por espacios',
    'lateral-spaces': 'no puede contener espacios laterales',
    'too-short': 'no cumple el mínimo operativo de bytes UTF-8',
    placeholder: 'no puede utilizar un placeholder conocido',
  } as const;
  return `CATALOG_REFRESH_API_KEY ${descriptions[issue]}.`;
}
