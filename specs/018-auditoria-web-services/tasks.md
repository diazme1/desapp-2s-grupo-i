---

description: "Tareas de implementación para la auditoría transversal de Web Services"
---

# Tasks: Auditoría de Web Services

**Input**: `spec.md`, `plan.md`, `research.md`, `data-model.md`, `quickstart.md` y
`.specify/memory/constitution.md`

**Reglas**: No modificar ni eliminar tests existentes. No agregar persistencia, migraciones,
endpoints, archivos de logs ni dependencias externas.

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Definir los límites del evento y del interceptor antes de integrarlos al ciclo
global de NestJS.

- [X] T001 [P] Definir `AuditEvent`, tipos JSON seguros y contratos de construcción/serialización en `backend/src/common/audit/http-audit.event.ts`
- [X] T002 [P] Definir `HttpAuditInterceptor` y su contrato de interceptación testeable en `backend/src/common/audit/http-audit.interceptor.ts`

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Resolver timing, redacción, emisión única e integración global; bloquea las
historias de usuario.

- [X] T003 Implementar redacción recursiva y serialización JSON de una línea en `backend/src/common/audit/http-audit.event.ts`; reemplazar solo los valores sensibles anidados y usar exactamente `body: "[REDACTED]"` cuando el body completo sea confidencial o no sea JSON seguro
- [X] T004 Implementar en `backend/src/common/audit/http-audit.event.ts` el `WeakMap` de tiempos iniciales y la `WeakSet` de requests emitidas, marcando antes de escribir y sin propagar fallos de serialización o stdout
- [X] T005 Registrar en `backend/src/configure-app.ts` un middleware global temprano que inicie `process.hrtime.bigint()` antes de guards, filtros e interceptors y guarde ese valor para que interceptor y filtro midan también errores de guards
- [X] T006 Implementar en `backend/src/common/audit/http-audit.interceptor.ts` el flujo de éxito y error reutilizando el tiempo del middleware, con `request.route?.path` o `UNMATCHED_ROUTE`, `request.user.correo`, `request.user.rol`, status, duración y relanzamiento de la misma excepción
- [X] T007 Integrar `emitHttpAuditOnce` en `backend/src/common/filters/http-exception.filter.ts` reutilizando el tiempo del middleware, sin alterar su body/status/manejo actuales y evitando duplicados con el interceptor para errores de guards y 404 sin ruta

**Checkpoint**: El ciclo global puede auditar éxitos, errores de handlers y errores de guards
con un único evento y sin modificar respuestas.

## Phase 3: User Story 1 - Inspeccionar requests REST auditadas (Priority: P1) 🎯 MVP

**Goal**: Obtener un evento JSON único y completo para requests públicas, autenticadas,
exitosas y fallidas.

**Independent Test**: Ejecutar el spec e2e de requests, parsear cada línea capturada como JSON
y verificar usuario, ruta declarada, método, status, duración y cardinalidad uno-a-uno.

### Tests for User Story 1

- [X] T008 [P] [US1] Probar construcción del evento, timestamp UTC, usuario anónimo/autenticado, ruta declarada, parámetros, status, duración y JSON de una línea en `backend/test/unit/common/audit/http-audit-event.spec.ts`
- [X] T009 [P] [US1] Probar que el interceptor conserva resultados y excepciones, emite una vez en éxito y error, y usa el inicio de tiempo pre-guard en `backend/test/unit/common/audit/http-audit-interceptor.spec.ts`
- [X] T010 [US1] Cubrir con Supertest `/health`, `/auth/me` con JWT, `/auth/me` sin JWT, un error de `/players/:id` y `GET /ruta-inexistente`, verificando un único evento, campos obligatorios y `route: "UNMATCHED_ROUTE"` para el 404 en `backend/test/e2e/common/http-audit-requests.spec.ts`

**Checkpoint**: US1 es demostrable sin consultar una base de datos de auditoría.

## Phase 4: User Story 2 - Proteger la información sensible (Priority: P1)

**Goal**: Impedir que credenciales, tokens, headers sensibles o bodies confidenciales
aparezcan en stdout.

**Independent Test**: Enviar campos sensibles directos y anidados y comprobar que solo se
conserven valores no sensibles y que un body completamente confidencial sea `[REDACTED]`.

### Tests for User Story 2

- [X] T011 [P] [US2] Probar redacción recursiva de password, JWT, API key, token, secret, authorization, cookie y variantes anidadas, incluyendo body completo `[REDACTED]`, en `backend/test/unit/common/audit/http-audit-redactor.spec.ts`
- [X] T012 [P] [US2] Verificar con Supertest que password, JWT, API key, headers sensibles y body de respuesta no aparezcan en eventos JSON de stdout en `backend/test/e2e/common/http-audit-security.spec.ts`

**Checkpoint**: US2 demuestra que la auditoría puede inspeccionarse sin filtrar secretos.

## Phase 5: User Story 3 - Mantener el comportamiento actual del backend (Priority: P2)

**Goal**: Mantener respuestas, status, errores y comportamiento de la aplicación sin
persistencia ni instrumentación individual de controllers.

**Independent Test**: Comparar respuestas y errores de endpoints representativos con sus
expectativas actuales y verificar que la auditoría sea solo un efecto lateral seguro.

### Tests for User Story 3

- [X] T013 [P] [US3] Probar en `backend/test/unit/common/filters/http-exception.filter.spec.ts` que el filtro emite el error de un guard reutilizando, mediante un reloj/timestamp controlado, el inicio registrado por el middleware para calcular `durationMs`, no duplica un evento ya emitido por el interceptor y conserva body/status
- [X] T014 [P] [US3] Verificar respuestas, propagación de errores y ausencia de persistencia o llamadas externas mediante un harness aislado en `backend/test/e2e/common/http-audit-behavior.spec.ts`

**Checkpoint**: US3 conserva el contrato actual y no agrega cambios al dominio.

## Phase 6: Polish & Cross-Cutting Validation

**Purpose**: Medir rendimiento y validar el entregable completo.

- [X] T015 Implementar el benchmark con baseline usando `configureApp(app, { enableHttpAudit: false })`, auditoría habilitada por defecto con `configureApp(app)`, warm-up, al menos 100 requests por variante y cálculo p95 con diferencia máxima de 5 ms en `backend/test/e2e/common/http-audit-performance.spec.ts` y `backend/src/configure-app.ts`
- [X] T016 Ejecutar build, tests unitarios, e2e y arquitectura siguiendo `specs/018-auditoria-web-services/quickstart.md`, y confirmar en `backend/package.json`, `backend/migrations/`, `backend/src/database/` y `docker-compose.yml` que no se agregaron dependencias, tablas, archivos ni servicios externos

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1**: T001 y T002 pueden ejecutarse en paralelo.
- **Phase 2**: T003 depende de T001; T004 depende de T003; T005 depende de T004;
  T006 depende de T002, T004 y T005; T007 depende de T004 y T006.
- **User Stories**: US1, US2 y US3 dependen de Phase 2. US2 y US3 no dependen entre sí;
  pueden trabajarse en paralelo después de US1 si el equipo separa los archivos.
- **Phase 6**: T015 depende de T005–T007; T016 depende de T008–T015.

### Parallel Opportunities

- T001 y T002.
- T008 y T009; cada uno usa un archivo de test distinto.
- T011, T012, T013 y T014 después de Phase 2, respetando el orden de sus implementaciones.

## Implementation Strategy

### MVP First

Completar Phase 1 y Phase 2, luego US1. La redacción y el filtro son prerrequisitos del MVP
porque emitir logs sin protección o perder errores de guards no es aceptable.

### Incremental Delivery

1. Entregar el evento global y la cobertura de requests de US1.
2. Completar la validación de secretos de US2.
3. Completar la preservación de comportamiento de US3.
4. Ejecutar benchmark y validación final antes de considerar la feature terminada.

## Task Summary

- **Total**: 16 tareas.
- **US1**: 3 tareas.
- **US2**: 2 tareas.
- **US3**: 2 tareas.
- **Setup/fundacionales**: 7 tareas.
- **Validación final**: 2 tareas.
- **MVP**: Phase 1 + Phase 2 + US1, incluyendo redacción y cobertura de errores de guards.
