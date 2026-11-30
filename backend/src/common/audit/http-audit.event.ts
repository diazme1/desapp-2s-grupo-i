import type { Request } from 'express';

export const UNMATCHED_ROUTE = 'UNMATCHED_ROUTE';
export const REDACTED = '[REDACTED]';

type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonObject | JsonValue[];
export interface JsonObject {
  [key: string]: JsonValue;
}

export interface AuditUser {
  email: string;
  role: string;
}

export interface AuditEvent {
  timestamp: string;
  user: AuditUser | 'anonymous';
  route: string;
  method: string;
  pathParams?: JsonValue;
  query?: JsonValue;
  body?: JsonValue | typeof REDACTED;
  statusCode: number;
  durationMs: number;
}

export type AuditRequest = Request & {
  user?: unknown;
};

export interface BuildAuditEventOptions {
  request: AuditRequest;
  statusCode: number;
  durationMs: number;
  timestamp?: string;
}

export interface EmitHttpAuditOptions {
  request: AuditRequest;
  statusCode: number;
  now?: bigint;
  timestamp?: string;
}

const requestStartTimes = new WeakMap<object, bigint>();
const emittedRequests = new WeakSet<object>();

export function startHttpAuditRequest(
  request: object,
  now: bigint = process.hrtime.bigint(),
): void {
  if (!requestStartTimes.has(request)) requestStartTimes.set(request, now);
}

export function setHttpAuditStartTime(request: object, start: bigint): void {
  requestStartTimes.set(request, start);
}

export function getHttpAuditStartTime(request: object): bigint {
  const existing = requestStartTimes.get(request);
  if (existing !== undefined) return existing;
  const current = process.hrtime.bigint();
  requestStartTimes.set(request, current);
  return current;
}

export function getHttpAuditDurationMs(
  request: object,
  now: bigint = process.hrtime.bigint(),
): number {
  const elapsed = now - getHttpAuditStartTime(request);
  if (elapsed <= 0n) return 0;
  return Math.round((Number(elapsed) / 1_000_000) * 1000) / 1000;
}

export function buildAuditEvent({
  request,
  statusCode,
  durationMs,
  timestamp = new Date().toISOString(),
}: BuildAuditEventOptions): AuditEvent {
  const event: AuditEvent = {
    timestamp,
    user: resolveAuditUser(request.user),
    route: resolveRoute(request),
    method: request.method,
    statusCode,
    durationMs: Math.max(0, durationMs),
  };

  const pathParams = redactValue(request.params);
  if (hasAuditableValue(request.params)) event.pathParams = pathParams;

  const query = redactValue(request.query);
  if (hasAuditableValue(request.query)) event.query = query;

  if (request.body !== undefined) event.body = redactBody(request.body);

  return event;
}

export function emitHttpAuditOnce({
  request,
  statusCode,
  now,
  timestamp,
}: EmitHttpAuditOptions): AuditEvent | undefined {
  if (emittedRequests.has(request)) return undefined;
  emittedRequests.add(request);

  try {
    const event = buildAuditEvent({
      request,
      statusCode,
      durationMs: getHttpAuditDurationMs(request, now),
      timestamp,
    });
    process.stdout.write(`${JSON.stringify(event)}\n`);
    return event;
  } catch {
    return undefined;
  }
}

export function isSensitiveKey(key: string): boolean {
  const normalized = key.replace(/[\s_-]/g, '').toLowerCase();
  return (
    normalized.includes('password') ||
    normalized.includes('token') ||
    normalized.includes('jwt') ||
    normalized.includes('secret') ||
    normalized.includes('apikey') ||
    normalized.includes('authorization') ||
    normalized.includes('cookie')
  );
}

export function redactBody(value: unknown): JsonValue | typeof REDACTED {
  if (value === null) return null;
  if (!isPlainObject(value) && !Array.isArray(value)) return REDACTED;

  if (isPlainObject(value)) {
    const keys = Object.keys(value);
    if (keys.length > 0 && keys.every(isSensitiveKey)) return REDACTED;
  }

  return redactValue(value);
}

export function redactValue(value: unknown): JsonValue {
  return redactValueInternal(value, new WeakSet<object>()) as JsonValue;
}

export function httpStatusFromException(exception: unknown): number {
  if (
    typeof exception === 'object' &&
    exception !== null &&
    'getStatus' in exception
  ) {
    const getStatus = exception.getStatus;
    if (typeof getStatus === 'function') {
      const status = getStatus.call(exception);
      if (typeof status === 'number' && Number.isInteger(status)) return status;
    }
  }
  return 500;
}

function redactValueInternal(value: unknown, seen: WeakSet<object>): unknown {
  if (value === null) return null;
  if (typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number')
    return Number.isFinite(value) ? value : REDACTED;
  if (typeof value !== 'object') return REDACTED;

  if (seen.has(value)) return REDACTED;
  seen.add(value);

  try {
    if (Array.isArray(value)) {
      return value.map((item) => redactValueInternal(item, seen));
    }
    if (!isPlainObject(value)) return REDACTED;

    const result: JsonObject = {};
    for (const [key, child] of Object.entries(value)) {
      result[key] = isSensitiveKey(key)
        ? REDACTED
        : (redactValueInternal(child, seen) as JsonValue);
    }
    return result;
  } finally {
    seen.delete(value);
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function hasAuditableValue(value: unknown): boolean {
  if (value === undefined || value === null) return false;
  if (Array.isArray(value)) return value.length > 0;
  if (isPlainObject(value)) return Object.keys(value).length > 0;
  return true;
}

function resolveRoute(request: AuditRequest): string {
  return typeof request.route?.path === 'string'
    ? request.route.path
    : UNMATCHED_ROUTE;
}

function resolveAuditUser(value: unknown): AuditEvent['user'] {
  if (!value || typeof value !== 'object') return 'anonymous';
  const payload = value as { correo?: unknown; rol?: unknown };
  if (typeof payload.correo !== 'string' || payload.correo.length === 0) {
    return 'anonymous';
  }
  return {
    email: payload.correo,
    role: typeof payload.rol === 'string' ? payload.rol : 'unknown',
  };
}
