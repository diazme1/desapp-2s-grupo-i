export const UNMATCHED_ROUTE = '/unmatched';

export interface RouteRequestMetadata {
  baseUrl?: unknown;
  path?: unknown;
  route?: { path?: unknown };
  url?: unknown;
  originalUrl?: unknown;
}

export function normalizeRoute(request: RouteRequestMetadata): string {
  const routePath = request.route?.path;
  if (typeof routePath !== 'string') return UNMATCHED_ROUTE;

  const baseUrl = typeof request.baseUrl === 'string' ? request.baseUrl : '';
  const normalized = normalizeSlashes(`${baseUrl}/${routePath}`);
  return isSafeRouteTemplate(normalized) ? normalized : UNMATCHED_ROUTE;
}

export function isMetricsRequest(request: Pick<RouteRequestMetadata, 'path'>): boolean {
  if (typeof request.path !== 'string') return false;
  return request.path === '/metrics' || request.path === '/metrics/';
}

function normalizeSlashes(path: string): string {
  const withLeadingSlash = `/${path.replace(/^\/+/, '').replace(/\/+/g, '/')}`;
  if (withLeadingSlash === '/') return withLeadingSlash;
  return withLeadingSlash.replace(/\/+$/, '');
}

function isSafeRouteTemplate(path: string): boolean {
  if (!path.startsWith('/') || /[#?=@%]/.test(path)) return false;
  if (path === '/') return true;

  return path.split('/').filter(Boolean).every((segment) => {
    if (/^[0-9]+$/.test(segment) || isUuid(segment)) return false;
    if (segment.startsWith(':')) return /^:[A-Za-z_][A-Za-z0-9_-]*$/.test(segment);
    return /^[A-Za-z0-9._~-]+$/.test(segment);
  });
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
}
