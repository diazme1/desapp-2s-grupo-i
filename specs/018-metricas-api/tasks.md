# Tasks: Métricas técnicas de la API

**Input**: `spec.md`, `plan.md`, `research.md`, `data-model.md`, `contracts/metrics.md` y `quickstart.md` de esta feature.

**Alcance de tests**: únicamente unitarios y e2e con Supertest. No se crea `backend/test/integration/` ni `test:integration`, y no se modifican ni eliminan tests existentes.

## Phase 1: Setup

- [X] T001 Agregar `@prometheus-io/client` fijado en `0.16.0` en `backend/package.json` y actualizar `backend/package-lock.json`; verificar que `npm ci` resuelva exactamente esa versión con Node.js `22.11.x`.

## Phase 2: Foundational

- [X] T002 [P] Crear `backend/src/metrics/metrics.service.ts` con un `Registry` propio por instancia, las tres métricas del contrato, `registers: [registry]`, buckets definidos y métodos de observación/serialización; no registrar métricas globales ni de proceso.
- [X] T003 [P] Crear `backend/src/metrics/route-normalizer.ts` para combinar metadata `req.baseUrl`/`req.route.path`, conservar placeholders, normalizar barras y devolver `/unmatched` cuando la metadata no sea segura o no exista.
- [X] T004 Crear `backend/src/metrics/metrics.module.ts` con `@Module`, provider `MetricsService` y export del service, dejando el módulo listo para incorporar controller y middleware sin acceder al dominio ni a PostgreSQL; depende de T002.

## Phase 3: User Story 1 — Consultar métricas para scraping (Priority: P1) 🎯 MVP

**Goal**: exponer `GET /metrics` con las tres familias Prometheus, aun sin observaciones previas.

**Independent Test**: levantar una aplicación de testing, consultar `GET /metrics` con Supertest y verificar `200`, content type Prometheus, las tres familias y ausencia de una serie propia de `/metrics`.

### Tests for User Story 1

- [X] T005 [P] [US1] Crear `backend/test/unit/metrics/metrics-service.spec.ts` para verificar nombres, tipos, labels, buckets, método en mayúsculas, status de exactamente tres dígitos, ausencia de `api_http_request_errors_total` para estados 2xx/3xx, `error_class="4xx"` para 4xx, `error_class="5xx"` para 5xx, familias iniciales, registry propio, `resetMetrics()` por fixture y ausencia de `api_http_*` en el registry global; depende de T002.

### Implementation for User Story 1

- [X] T006 [P] [US1] Crear `backend/src/metrics/metrics.controller.ts` con `GET /metrics`, serialización desde el registry propio, content type Prometheus, acceso local sin JWT ni body y decorators Swagger/OpenAPI; depende de T002.
- [X] T007 [US1] Completar `backend/src/metrics/metrics.module.ts` declarando el controller y exportando el service necesario para el controller; depende de T004 y T006.
- [X] T008 [US1] Importar `MetricsModule` en `backend/src/app.module.ts` sin modificar controllers funcionales ni el módulo de health; depende de T007.
- [X] T009 [US1] Crear `backend/test/e2e/metrics/metrics.spec.ts` con Supertest para `GET /metrics` exitoso, content type Prometheus, presencia de las tres familias antes de requests de negocio y exclusión de `route="/metrics"`; depende de T008 y reutiliza los helpers e2e existentes.

**Checkpoint**: US1 es verificable de forma independiente consultando `/metrics` y comprobando el contrato sin generar una observación de la propia ruta.

## Phase 4: User Story 2 — Analizar errores y latencia por ruta (Priority: P1)

**Goal**: contabilizar requests finalizadas, errores 4xx/5xx y duración usando rutas normalizadas y un ciclo HTTP seguro.

**Independent Test**: ejecutar requests a `/health`, una ruta inexistente, un payload inválido, una ruta parametrizada y el fixture 500; consultar `/metrics` y verificar estado final, clases de error, duración y ausencia de valores sensibles.

### Tests for User Story 2

- [X] T010 [P] [US2] Crear `backend/test/unit/metrics/route-normalizer.spec.ts` para cubrir `/health`, `/players/:id`, trailing slash, query params y valores variables ignorados, `/metrics/`, rutas no resueltas y `/unmatched`; usar mocks con `url` u `originalUrl` que contengan `#secreto` y `usuario@example.com`, y comprobar que fragmentos, correos, UUIDs, IDs y tokens no aparecen en `route`, que el resultado conserva la plantilla declarada o usa `/unmatched`; depende de T003.
- [X] T011 [P] [US2] Crear `backend/test/unit/metrics/metrics-middleware.spec.ts` con mocks de request/response para `finish`, `close` antes y después de `finish`, guardia idempotente, limpieza de listeners y absorción de errores sin alterar status/body/headers; depende de T002 y T003.

### Implementation for User Story 2

- [X] T012 [US2] Crear `backend/src/metrics/metrics.middleware.ts` como `@Injectable`, iniciando duración y observando `response.finish`; implementar `close`, guardia de registro único, limpieza de listeners, estado HTTP final, clasificación 4xx/5xx, exclusión de `/metrics` y captura de errores internos; depende de T002, T003 y T011.
- [X] T013 [US2] Actualizar `backend/src/metrics/metrics.module.ts` para declarar `MetricsMiddleware` en `providers` y exportarlo junto con el service; depende de T012.
- [X] T014 [US2] Corregir `backend/src/configure-app.ts` para obtener `const metricsMiddleware = app.get(MetricsMiddleware)` y registrar `app.use(metricsMiddleware.use.bind(metricsMiddleware))` antes de `app.useGlobalFilters()` y antes de `app.init()`; mantener `backend/src/common/filters/http-exception.filter.ts` sin cambios funcionales; depende de T013.
- [X] T015 [US2] Crear `backend/test/e2e/metrics/metrics-error.fixture.ts` con un controller exclusivo del fixture, `@Controller('__metrics-test')`, `@Get('error')` y `throw new Error()`; no agregarlo a `backend/src`; depende de T014.
- [X] T016 [US2] Verificar SC-002 y SC-003 en `backend/test/e2e/metrics/metrics.spec.ts` registrando `MetricsErrorFixtureController` en `Test.createTestingModule` junto con `MetricsModule` y `HealthModule`, llamando `configureApp(app)` y `app.init()`, y comprobando con Supertest `/health` 200, `GET /ruta-inexistente` 404 `/unmatched`, payload inválido en `POST /auth/register` 422, `GET /__metrics-test/error` 500, duración, counters 4xx/5xx, `GET /players/<uuid>` sin alta cardinalidad y exclusión de `/metrics`; depende de T009, T014 y T015.
- [X] T017 [US2] Verificar SC-004 en `backend/test/e2e/metrics/metrics.spec.ts` con al menos 20 valores variables entre UUIDs o IDs, query params, tokens y mensajes de error, ejecutar requests que los utilicen, consultar `GET /metrics` y comprobar que ninguno aparezca en nombres, labels ni valores de las métricas HTTP; depende de T016.

**Checkpoint**: US2 es verificable sin suite adicional: las requests terminadas se registran una sola vez con labels de baja cardinalidad y el filtro HTTP existente conserva la respuesta original.

## Phase 5: User Story 3 — Validar la observabilidad en el entorno local (Priority: P2)

**Goal**: documentar y validar localmente el endpoint con Prometheus y un dashboard Grafana provisionado, sin persistencia dentro de la API.

**Independent Test**: ejecutar el quickstart con Docker Compose, consultar `/health` y `/metrics`, verificar el target `up` en Prometheus y abrir el dashboard provisionado en Grafana.

- [X] T018 [US3] Verificar SC-001 revisando el inventario actual de controllers bajo `backend/src/`, comprobando en `backend/src/configure-app.ts` que el middleware global se registra antes del pipeline HTTP y dejando esa evidencia en el cierre de la tarea o PR; mantener únicamente casos e2e representativos y no crear una prueba exhaustiva por endpoint ni una suite separada; depende de T017.
- [X] T019 [P] [US3] Agregar `GET {{baseUrl}}/metrics` a `docs/postman/football-player-market.postman_collection.json` con checks de `200`, content type Prometheus y las tres familias; depende de T017.
- [X] T020 [P] [US3] Actualizar únicamente `backend/README.md` con la consulta local de `/metrics`, formato, exclusión de la propia ruta y delegación de la protección productiva a red/gateway; no modificar ni duplicar esta sección en el README raíz; depende de T017.
- [X] T021 [US3] Verificar en `backend/test/e2e/metrics/metrics.spec.ts` que `GET /docs-json` expone `/metrics` con la respuesta Swagger/OpenAPI documentada, sin modificar tests existentes; depende de T017 y de los decorators agregados en T006.
- [X] T022 [US3] Verificar SC-007 ejecutando la validación descrita en `specs/018-metricas-api/quickstart.md` con `docker-compose.yml`, confirmando API, Prometheus y Grafana, el target `football-player-market-api` en estado `up`, el dashboard provisionado y que `/health` mantiene su comportamiento; depende de T018, T019, T020 y T021.

**Checkpoint**: US3 es verificable con Compose, Postman, Swagger y una única guía local, sin infraestructura de observabilidad adicional.

## Fase final: Polish y verificaciones

- [X] T023 Ejecutar `npm run build` desde `backend/` y corregir solo errores introducidos por la feature, preservando `backend/src/common/filters/http-exception.filter.ts`; depende de T022.
- [X] T024 Ejecutar `npm run test:unit` desde `backend/` para SC-006 y confirmar que pasan los tres archivos unitarios nuevos junto con los tests existentes; depende de T023.
- [X] T025 Ejecutar `npm run test:e2e` desde `backend/` para SC-006, con PostgreSQL de Compose, y confirmar los escenarios de `backend/test/e2e/metrics/` junto con los e2e existentes; depende de T023.
- [X] T026 Ejecutar la validación manual de `GET /metrics` y de requests previas a `/health`, 404, 422 y 500 según `specs/018-metricas-api/quickstart.md`; confirmar content type, familias, labels normalizados y ausencia de datos sensibles; depende de T024 y T025.
- [X] T027 Ejecutar el smoke de SC-005 fuera de Jest con la API levantada, warm-up y 100 consultas consecutivas a `/metrics`; calcular p95 y confirmar que sea menor a un segundo; depende de T026.
- [X] T028 Registrar en el cierre de la tarea o PR la evidencia de `npm run build`, `npm run test:unit`, `npm run test:e2e`, consulta manual de `GET /metrics`, smoke de SC-005 y verificaciones de Swagger/OpenAPI y Postman, sin crear un archivo de evidencias ni documentación auxiliar; depende de T023, T024, T025, T026 y T027.

## Orden de dependencias

```text
T001
 ├─> T002 ─┬─> T004 ─> T007 ─> T008 ─> T009 ─┐
 │         └─> T005                              │
 └─> T003 ─┬─> T010                              │
           └─> T011 ─> T012 ─> T013 ─> T014 ─> T015 ─> T016 ─> T017
                                                               │
T009 + T017 ─> T018, T019, T020, T021 ─> T022 ─> T023-T028
```

- `T002` y `T003` pueden ejecutarse en paralelo después de `T001`.
- En US1, `T005` y `T006` pueden ejecutarse en paralelo; `T009` espera el módulo y el bootstrap.
- En US2, `T010` y `T011` pueden ejecutarse en paralelo cuando estén disponibles T002 y T003; `T012` espera T011 y `T015` espera T014, por lo que T015 no se paraleliza con T011.
- En US3, `T018`, `T019`, `T020` y `T021` pueden ejecutarse en paralelo después de `T017`; `T022` requiere todas esas verificaciones.
- Las verificaciones finales deben ejecutarse después de completar las tres user stories.

## Estrategia MVP

1. Completar `T001`–`T004` para disponer del registry y la base del módulo.
2. Completar `T005`–`T009` para entregar US1: `/metrics` responde con las familias requeridas y registry aislado.
3. Detenerse y validar US1 de forma independiente.
4. Incorporar `T010`–`T017` para US2 y luego `T018`–`T022` para US3.
5. Ejecutar `T023`–`T028` como condición de cierre.

No se planifican tareas para `backend/test/integration/`, `test:integration`, alertas, tracing, logs estructurados ni persistencia de métricas dentro de la API. Grafana queda limitado al dashboard local provisionado de métricas HTTP.
