import {
  isMetricsRequest,
  normalizeRoute,
  UNMATCHED_ROUTE,
} from '../../../src/metrics/route-normalizer';

describe('route-normalizer', () => {
  it('combina metadata Express y conserva placeholders declarados', () => {
    expect(normalizeRoute({ route: { path: '/health' } })).toBe('/health');
    expect(
      normalizeRoute({ baseUrl: '/api', route: { path: '/players/:id/' } }),
    ).toBe('/api/players/:id');
  });

  it('ignora query params, fragmentos y valores variables de url/originalUrl', () => {
    expect(
      normalizeRoute({
        route: { path: '/players/:id' },
        url: '/players/550e8400-e29b-41d4-a716-446655440000?token=secreto#secreto',
        originalUrl:
          '/players/usuario@example.com?correo=usuario@example.com#secreto',
      }),
    ).toBe('/players/:id');
  });

  it('rechaza correos, UUIDs e IDs incluidos en metadata variable', () => {
    expect(
      normalizeRoute({ route: { path: '/users/usuario@example.com' } }),
    ).toBe(UNMATCHED_ROUTE);
    expect(
      normalizeRoute({
        route: { path: '/players/550e8400-e29b-41d4-a716-446655440000' },
      }),
    ).toBe(UNMATCHED_ROUTE);
    expect(normalizeRoute({ route: { path: '/players/12345' } })).toBe(
      UNMATCHED_ROUTE,
    );
  });

  it('usa /unmatched para rutas ausentes o plantillas inseguras', () => {
    expect(normalizeRoute({})).toBe(UNMATCHED_ROUTE);
    expect(normalizeRoute({ route: { path: '/players/:id?token=secret' } })).toBe(
      UNMATCHED_ROUTE,
    );
    expect(normalizeRoute({ route: { path: /players/ } })).toBe(UNMATCHED_ROUTE);
  });

  it('excluye solo /metrics y /metrics/', () => {
    expect(isMetricsRequest({ path: '/metrics' })).toBe(true);
    expect(isMetricsRequest({ path: '/metrics/' })).toBe(true);
    expect(isMetricsRequest({ path: '/metrics-extra' })).toBe(false);
    expect(isMetricsRequest({ path: '/metrics?token=secret' })).toBe(false);
  });
});
