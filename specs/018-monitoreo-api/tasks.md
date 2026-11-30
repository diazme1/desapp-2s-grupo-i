# Tasks: Monitoreo y métricas funcionales de la API

**Input**: Design documents from `/specs/018-monitoreo-api/`

**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md` y `contracts/monitoring-api.md`.

**Tests**: Las pruebas unitarias están añadidas y ejecutadas; las pruebas end to end quedan pendientes.

**Organization**: Dos historias independientes después de crear los contratos y registrar el módulo.

## Phase 1: Setup

**Purpose**: Preparar los contratos de respuesta usados por ambas historias.

- [x] T001 [P] Crear los DTOs de readiness e información de aplicación en `backend/src/health/dto/readiness-response.dto.ts` y `backend/src/health/dto/application-info-response.dto.ts`.
- [x] T002 [P] Crear el DTO de métricas funcionales y el contrato del repository en `backend/src/monitoring/dto/functional-market-metrics.dto.ts` y `backend/src/monitoring/monitoring.repository.ts`.

---

## Phase 2: Foundational

**Purpose**: Registrar el módulo de métricas sin acoplarlo a rutas o tablas desde el root.

- [x] T003 Crear `MonitoringModule` e importarlo desde `backend/src/app.module.ts` en `backend/src/monitoring/monitoring.module.ts` y `backend/src/app.module.ts`.

**Checkpoint**: Los contratos existen y AppModule conoce el módulo de monitoreo.

---

## Phase 3: User Story 1 - Consultar estado e información de la aplicación (Priority: P1)

**Goal**: Mantener liveness y agregar readiness e información pública mínima.

**Independent Test**: `GET /health` conserva su respuesta; readiness responde según la disponibilidad real de PostgreSQL; `/info` no filtra configuración.

- [x] T004 [US1] Agregar tests unitarios de readiness disponible, readiness no disponible e información de aplicación en `backend/test/unit/health/readiness.service.spec.ts` y `backend/test/unit/health/application-info.service.spec.ts`.
- [x] T005 [US1] Implementar el adapter de readiness con `SELECT 1` y resultado sin detalles de error en `backend/src/health/adapters/database-readiness.adapter.ts`.
- [x] T006 [US1] Implementar `ReadinessService` y su endpoint con respuestas 200/503 en `backend/src/health/readiness.service.ts` y `backend/src/health/readiness.controller.ts`.
- [x] T007 [US1] Implementar el servicio y endpoint público de información en `backend/src/health/application-info.service.ts` y `backend/src/health/application-info.controller.ts`.
- [x] T008 [US1] Registrar controllers, DatabaseModule y providers sin cambiar `GET /health` en `backend/src/health/health.module.ts`.
- [ ] T009 [US1] Agregar pruebas end to end de health, readiness y app info en `backend/test/e2e/monitoring/monitoring-health.spec.ts`.

---

## Phase 4: User Story 2 - Consultar métricas funcionales del mercado (Priority: P1)

**Goal**: Publicar un resumen JSON consistente del estado del mercado.

**Independent Test**: Consultar el endpoint con y sin corrida activa y comparar estrategia, cobertura, timestamp y contadores con PostgreSQL.

- [x] T010 [US2] Crear tests unitarios para el mapeo del repository, valores sin corrida y error HTTP 503 en `backend/test/unit/monitoring/monitoring.service.spec.ts` y `backend/test/unit/monitoring/typeorm-monitoring-metrics.repository.spec.ts`.
- [x] T011 [US2] Implementar la lectura agregada de corrida activa, tokens superadmin y operaciones en una sola consulta en `backend/src/monitoring/persistence/typeorm-monitoring-metrics.repository.ts`.
- [x] T012 [US2] Implementar `MonitoringService` con manejo de datos ausentes y errores de persistencia en `backend/src/monitoring/monitoring.service.ts`.
- [x] T013 [US2] Implementar `GET /monitoring/metrics` y registrar controller, provider y DatabaseModule en `backend/src/monitoring/monitoring.controller.ts` y `backend/src/monitoring/monitoring.module.ts`.
- [ ] T014 [US2] Agregar pruebas end to end con corrida activa, tokens y operaciones en `backend/test/e2e/monitoring/monitoring-metrics.spec.ts`.

---

## Phase 5: Polish & Cross-Cutting Concerns

**Purpose**: Documentar todos los endpoints y validar la integración.

- [x] T015 Actualizar documentación Swagger y la colección Postman con readiness, info y métricas en `backend/src/configure-app.ts` y `docs/postman/app-base.postman_collection.json`.
- [x] T016 Actualizar los pasos y resultados de validación en `specs/018-monitoreo-api/quickstart.md`.
- [x] T017 Ejecutar el build y las pruebas unitarias con coverage; registrar el resultado en `specs/018-monitoreo-api/quickstart.md`.

## Dependencies

- **Setup**: T001 y T002 pueden realizarse en paralelo. T003 depende de los contratos del módulo de métricas.
- **User Story 1 (P1)**: Depende de T001 y T003. T004 define comportamiento antes de T005–T008; T009 valida las rutas integradas.
- **User Story 2 (P1)**: Depende de T002 y T003. T010 define el comportamiento del Service antes de T011–T013; T014 valida la consulta persistida.
- **Polish**: T015 y T016 dependen de ambas historias. T017 es la verificación final.

### Parallel Opportunities

- T001 y T002 son independientes.
- Después de T003, US1 y US2 pueden desarrollarse en paralelo: modifican módulos, servicios y tests distintos.
- T015 se mantiene después de ambas historias porque actualiza el mismo archivo Postman con las rutas de health y métricas.

## Implementation Strategy

1. Completar contratos y registro de módulos.
2. Implementar y validar US1 para contar con probes funcionales.
3. Implementar US2 con una consulta agregada y pruebas contra PostgreSQL real.
4. Actualizar Swagger y Postman; ejecutar validación final.
