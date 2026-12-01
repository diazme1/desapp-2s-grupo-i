# Tasks: Cache temporal del ranking por estrategia

**Input**: `spec.md`, `plan.md`, `research.md`, `data-model.md`, `quickstart.md` y `.specify/memory/constitution.md`.

**Reglas**: no agregar Redis, endpoints ni cambios de contrato. No modificar ni eliminar tests existentes; si una implementación lo exigiera, documentar el bloqueo en `specs/019-cache-ranking-estrategia/implementation-blockers.md`.

## Phase 1: Setup y dependencias

**Objetivo**: incorporar sólo las dependencias necesarias para NestJS 11 y dejar el lock reproducible.

- [X] T001 Agregar versiones compatibles con NestJS 11 de `@nestjs/cache-manager` y `cache-manager` en `backend/package.json` y `backend/package-lock.json` usando npm, sin agregar Redis; verificar que `npm ci` resuelva el lock.

## Phase 2: Fundamentos bloqueantes

**Objetivo**: completar baseline, configuración global, métricas y wiring antes de las historias.

- [X] T002 [P] Ejecutar, antes de implementar cache, el baseline de `backend/src/quotes/persistence/typeorm-quotes.repository.ts` con `EXPLAIN (ANALYZE, BUFFERS, VERBOSE, SETTINGS)` y perfil fijo de 1.000+ requests, 50% repetidas exactamente, dos o más estrategias, mismo dataset, duración, volumen, distribución, parámetros y orden o semilla; registrar requests, lecturas PostgreSQL, p50/p95/p99, p95 repetidas, errores y códigos. Registrar hits, misses, expiraciones, invalidaciones, entradas inválidas, fallas y fallbacks como `N/A` —salvo cero observado por métrica existente— en `specs/019-cache-ranking-estrategia/performance-baseline.md`; no convertirlo en e2e obligatorio.
- [X] T003 Evaluar y, sólo si T002 lo justifica, optimizar `backend/src/quotes/persistence/typeorm-quotes.repository.ts` y crear un archivo timestampado descriptivo bajo `backend/migrations/`, según la convención existente; `backend/migrations/<timestamp>-<descripcion>.ts` es una convención, no un archivo literal. Verificar EXPLAIN antes/después, sin modificar migraciones aplicadas ni empeorar escrituras.
- [X] T004 [P] Crear `backend/test/unit/environment-ranking-cache.spec.ts` con casos TTL ausente, vacío, no numérico, positivo, cero y negativo; espiar `console.warn` para exigir warning sólo en los tres primeros casos y ausencia en los dos últimos y el positivo; no editar `backend/test/unit/environment.spec.ts`.
- [X] T005 Implementar `RANKING_CACHE_TTL_MS` en `backend/src/config/environment.ts`, `backend/.env.example` y `docker-compose.yml`: default 30.000 ms con `console.warn` para ausente/vacío/no numérico, bypass sin warning inválido para cero/negativo y TTL positivo sin warning; verificar con T004 sin agregar infraestructura de logging.
- [X] T006 [P] Crear `backend/test/unit/metrics/ranking-cache-metrics.spec.ts` para hit, miss, expiración, entrada inválida, invalidación, error, fallback y lecturas al repository con labels de baja cardinalidad; verificar que falle antes de la implementación.
- [X] T007 Extender `backend/src/metrics/metrics.service.ts` con los contadores de cache y lectura al repository, reutilizando el `Registry` existente y la métrica HTTP `api_http_requests_total` filtrable por `route="/players/ranking"`; verificar familias, labels, p50/p95/p99 del histograma por ruta y salida de `/metrics` mediante T006, sin UUIDs ni query strings.
- [X] T008 Registrar `CacheModule.registerAsync()` global y en memoria en `backend/src/app.module.ts`, inyectando `ConfigService` y sin store externo; verificar que la aplicación levante con el TTL normalizado de T005.
- [X] T009 Resolver el wiring en `backend/src/quotes/quotes.module.ts`, `backend/src/market/orders/orders.module.ts` y `backend/src/metrics/metrics.module.ts`: `QuotesModule` importa `MetricsModule` y exporta `RankingCotizacionesService`, `OrdersModule` importa `QuotesModule`, y `MetricsModule` no importa ninguno; conservar `MarketModule` sin `forwardRef`; verificar `npm run build`.

**Checkpoint**: T001–T009 completan la base; no comenzar historias antes de que pasen las verificaciones.

## Phase 3: User Story 1 — Reutilizar consultas repetidas (P1) 🎯 MVP

**Objetivo**: servir hits válidos y volver a PostgreSQL ante miss o expiración, manteniendo el response actual.

**Independent Test**: dos `GET /players/ranking` idénticos dentro del TTL devuelven el mismo contrato y producen una sola lectura al repository; tras vencer el TTL, la siguiente consulta vuelve a PostgreSQL.

- [X] T010 [US1] Crear `backend/test/unit/quotes/ranking-cotizaciones.service.spec.ts` con tests de hit, miss, expiración, snapshot del response y lectura única del repository; verificar que los casos fallen antes de implementar el Service.
- [X] T011 [US1] Implementar la cache explícita en `backend/src/quotes/ranking-cotizaciones.service.ts` con `CACHE_MANAGER`, TTL positivo, validación estructural, snapshot inmutable y fallback básico al repository; verificar T010 y que controller/DTO no cambien.
- [X] T012 [US1] Crear `backend/test/e2e/quotes/ranking-cache.spec.ts` con Supertest para contrato completo, hit y expiración usando fixtures existentes de `backend/test/e2e/quotes/` sin modificar sus archivos; verificar status, body, headers relevantes y `/docs-json`.

## Phase 4: User Story 2 — Separar rankings por estrategia (P1)

**Objetivo**: evitar colisiones entre estrategia explícita, estrategia activa y futuras variantes de parámetros.

**Independent Test**: consultar las dos estrategias con los mismos parámetros restantes y comprobar que cada una conserva su respuesta y entrada independiente.

- [X] T013 [US2] Ampliar el nuevo `backend/test/unit/quotes/ranking-cotizaciones.service.spec.ts` para verificar la clave canónica, estrategia explícita, estrategia activa omitida, generación y parámetros futuros normalizados; verificar ausencia de colisiones.
- [X] T014 [US2] Ajustar la construcción de clave en `backend/src/quotes/ranking-cotizaciones.service.ts` con prefijo versionado, ámbito `activa`/estrategia explícita, generación y todos los parámetros que afecten el resultado, sin cambiar `backend/src/quotes/ranking.controller.ts` ni sus DTOs; verificar T013.
- [X] T015 [US2] Agregar al nuevo `backend/test/e2e/quotes/ranking-cache.spec.ts` el aislamiento entre `ataque_decisivo` y `creacion_tecnica`; verificar que un hit de una estrategia nunca devuelva la otra y que el contrato siga idéntico.

## Phase 5: User Story 3 — Evitar datos obsoletos después de cambios (P1)

**Objetivo**: invalidar por generación sólo tras operaciones confirmadas y preservar cache ante rollback o replay.

**Independent Test**: sembrar un hit, confirmar recálculo/compra/venta o cambio de estrategia y consultar; la respuesta debe ser posterior al evento. Un error, rollback o replay no debe generar invalidación adicional.

- [X] T016 [P] [US3] Crear `backend/test/unit/quotes/ranking-cache-invalidation.spec.ts` para generación incrementada, generación desconocida, `clear` fallido, invalidación antes de commit y claves viejas inutilizables; verificar métrica/warning y que nunca se sirvan datos obsoletos.
- [X] T017 [P] [US3] Crear `backend/test/unit/quotes/recalculation-cache-invalidation.spec.ts` para commit exitoso versus rollback en `RecalcularCotizacionesService`; verificar que no requiera editar `backend/test/unit/quotes/recalcular-cotizaciones.service.spec.ts`.
- [X] T018 [P] [US3] Crear `backend/test/unit/market/orders/ranking-cache-invalidation.spec.ts` para compra/venta confirmadas, errores y replay idempotente en `OrdersService`; verificar que no requiera editar `backend/test/unit/market/orders/orders.service.spec.ts`.
- [X] T019 [US3] Implementar generación/versionado e invalidación lógica en `backend/src/quotes/ranking-cotizaciones.service.ts`: generación segura permite cache nueva, estado desconocido fuerza PostgreSQL, `clear` fallido conserva la nueva generación y registra métrica/warning; verificar T016, sin generaciones anteriores ni stale-while-revalidate.
- [X] T020 [US3] Integrar en `backend/src/quotes/recalcular-cotizaciones.service.ts` una dependencia opcional compatible con sus instanciaciones actuales para invalidar sólo después de resolver `ejecutarEnTransaccion()`; verificar T017 y conservar rollback.
- [X] T021 [US3] Integrar en `backend/src/market/orders/orders.service.ts` una dependencia opcional compatible con sus instanciaciones actuales para invalidar después de `enTransaccion()` sólo cuando `resultado.tipo` sea confirmado; verificar T018 y no invalidar replay/error.
- [X] T022 [US3] Ampliar el nuevo `backend/test/e2e/quotes/ranking-cache.spec.ts` con recálculo, compra, venta, cambio de estrategia activa y replay idempotente; verificar frescura, `tokensDisponibles`, métricas de invalidación y ausencia de invalidación adicional en replay.

## Phase 6: User Story 4 — Continuidad y medición (P2)

**Objetivo**: aislar fallas del cache, responder desde PostgreSQL y exponer mediciones comparables.

**Independent Test**: forzar entradas inválidas y errores de `get`, `set` o invalidación; el endpoint debe conservar status/body y registrar fallback/error sin servir datos vencidos.

- [X] T023 [P] [US4] Crear `backend/test/unit/quotes/ranking-cache-fallback.spec.ts` para entradas inválidas/expiradas, errores de `get`/`set`/validación/invalidación, generación desconocida, fallback, contadores y dos misses concurrentes; verificar respuestas actuales compatibles, sin errores visibles y sin exigir single-flight.
- [X] T024 [US4] Completar guards y contabilización en `backend/src/quotes/ranking-cotizaciones.service.ts` y `backend/src/metrics/metrics.service.ts` según la matriz: generación desconocida usa PostgreSQL; `clear` fallido tras incremento continúa con nueva generación y warning; `get`, `set`, entrada inválida/vencida hacen fallback seguro; no agrega 5xx ni sirve generaciones anteriores.
- [X] T025 [US4] Ampliar el nuevo `backend/test/e2e/quotes/ranking-cache.spec.ts` para simular indisponibilidad del store y verificar con Supertest respuesta compatible, fallback a PostgreSQL y métricas de error/fallback; no modificar tests existentes.

## Phase 7: Validación, documentación y polish

- [X] T026 [P] Repetir exactamente en `specs/019-cache-ranking-estrategia/performance-baseline.md` el perfil de T002 —1.000+ requests, 50% repetidas exactamente, dos o más estrategias, mismo dataset, duración, volumen, distribución, parámetros y orden o semilla— con cache habilitada; medir `api_http_requests_total{route="/players/ranking"}`, lecturas, hits, misses, expiraciones, invalidaciones, entradas inválidas, fallas, fallbacks, p50/p95/p99 y p95 repetidas, diferenciando baseline, post-cache y comparables; no convertirlo en e2e obligatorio.
- [X] T027 [P] Ejecutar desde `backend/package.json` `npm run build`, `npm run lint`, `npm run test:unit` y `npm run test:e2e`; verificar que todos pasen sin editar ni eliminar tests existentes.
- [X] T028 [P] Documentar `RANKING_CACHE_TTL_MS`, memoria local, fallback y medición en `backend/README.md`; verificar que no se agreguen endpoints ni se describa Redis.
- [X] T029 Revisar `backend/src/quotes/ranking.controller.ts`, `backend/src/quotes/dto/listar-ranking.dto.ts`, `backend/src/quotes/dto/ranking-cotizaciones-response.dto.ts` y `backend/test/unit/documentation/quote-recalculate-openapi.spec.ts`; verificar contrato y Swagger sin cambios, y documentar en `specs/019-cache-ranking-estrategia/implementation-blockers.md` cualquier bloqueo que sugiera editar tests existentes.
- [X] T030 Ejecutar la matriz de `specs/019-cache-ranking-estrategia/quickstart.md`, conservar evidencia en `specs/019-cache-ranking-estrategia/performance-baseline.md` y verificar hit, miss, expiración, invalidación, entrada inválida, indisponibilidad, recuperación y contrato HTTP.

## Dependencias y orden de ejecución

```text
T001 -> T005 -> T008 -> T009
T002 -> T003
T004 -> T005       T006 -> T007
T009 -> US1 -> US2 -> US3 -> US4 -> Phase 7
```

Las tareas T002, T004 y T006 pueden empezar en paralelo. En US3, T016–T018 son paralelizables por archivo; T020 y T021 requieren T019 y sus tests respectivos. En la fase final, T026–T028 pueden ejecutarse en paralelo; T029–T030 cierran la validación.

## Estrategia incremental y MVP

- **MVP demostrable**: Fases 1–2 y US1, con hit/miss/expiración y contrato intacto.
- **MVP apto para liberar**: agregar US2 y US3; no liberar una cache sin aislamiento e invalidación post-commit.
- **Cierre completo**: US4 y Phase 7 con métricas, fallback y comparación antes/después.

Cada historia tiene prueba independiente y se entrega incrementalmente; no se crea `contracts/` porque no cambia el contrato HTTP.

## Validación del formato

Las 30 tareas usan `- [ ]`, ID secuencial `T001`–`T030`, `[P]` sólo en tareas paralelizables, etiquetas `[US1]`–`[US4]` únicamente dentro de fases de historias y al menos una ruta exacta por descripción.
