# Tasks: Tests de arquitectura del backend

**Input**: Design documents from `/specs/017-tests-arquitectura-backend/`

**Prerequisites**: `plan.md`, `spec.md`, `research.md` y `data-model.md`.

**Tests**: Se incluyen porque la feature consiste en agregar verificaciones arquitectónicas y la spec lo solicita explícitamente.

**Organization**: Tareas por historia de usuario, con una base común para construir el grafo de dependencias.

## Phase 1: Setup

**Purpose**: Crear el lector de dependencias que compartirán las reglas.

- [X] T001 Implementar el lector de archivos, imports, reexportaciones e imports dinámicos estáticos del backend con TypeScript AST en `backend/test/architecture/architecture-graph.ts`.
- [X] T002 [P] Registrar las excepciones preexistentes por regla, origen y destino en `backend/test/architecture/architecture-exceptions.ts`.

---

## Phase 2: Foundational

**Purpose**: Definir el formato común para reglas, dependencias e infracciones.

- [X] T003 Implementar tipos de regla y comparación de excepciones exactas en `backend/test/architecture/architecture-rules.ts`.

**Checkpoint**: El grafo normaliza imports y las reglas pueden identificar una arista por archivo origen y destino.

---

## Phase 3: User Story 1 - Detectar dependencias entre capas (Priority: P1)

**Goal**: Bloquear dependencias prohibidas entre controllers, services, dominio e infraestructura.

**Independent Test**: Las fixtures con dependencias permitidas pasan; las prohibidas fallan con la regla y las rutas afectadas. Las excepciones aprobadas coinciden solo con su arista exacta.

- [X] T004 [US1] Crear pruebas con grafos de ejemplo para las reglas de Controller, Service y Domain en `backend/test/architecture/architecture-layers.spec.ts`.
- [X] T005 [US1] Implementar las reglas de capas y el reporte de infracciones en `backend/test/architecture/architecture-rules.ts`.
- [X] T006 [US1] Aplicar las reglas y excepciones al código productivo actual en `backend/test/architecture/architecture-layers.spec.ts`.

---

## Phase 4: User Story 2 - Detectar acoplamiento entre módulos (Priority: P2)

**Goal**: Detectar ciclos en las dependencias declaradas entre módulos NestJS.

**Independent Test**: Un grafo de módulos sin ciclos pasa; un grafo circular falla e indica los módulos del ciclo. El registro de entidades y el composition root quedan fuera del grafo de negocio.

- [X] T007 [US2] Crear pruebas con grafos de módulos acíclicos y cíclicos en `backend/test/architecture/architecture-modules.spec.ts`.
- [X] T008 [US2] Extraer las dependencias de `@Module` y detectar ciclos entre módulos en `backend/test/architecture/architecture-graph.ts`.
- [X] T009 [US2] Aplicar la detección al grafo de módulos actual en `backend/test/architecture/architecture-modules.spec.ts`.

---

## Phase 5: Polish & Cross-Cutting Concerns

**Purpose**: Hacer que la verificación sea fácil de ejecutar y obligatoria en CI.

- [X] T010 Agregar el comando `test:architecture` a `backend/package.json`.
- [X] T011 Integrar la ejecución de `test:architecture` en el job `build-unit` de `.github/workflows/ci.yml`.
- [X] T012 Mantener el comando, prerrequisitos y resultado esperado en `specs/017-tests-arquitectura-backend/quickstart.md`.
- [X] T013 Ejecutar la suite desde `backend/` y confirmar el resultado esperado en `specs/017-tests-arquitectura-backend/quickstart.md`.

## Dependencies

- **Foundational**: T001 y T002 pueden realizarse en paralelo; T003 depende de ambos.
- **User Story 1 (P1)**: Depende de T001–T003. T004 define el comportamiento esperado antes de T005; T006 comprueba el código real.
- **User Story 2 (P2)**: Depende de T001–T003. T007 define los casos antes de T008; T009 comprueba el grafo real.
- **Polish**: T010 y T011 dependen de que ambas historias tengan una suite ejecutable. T012 refleja el comando final; T013 cierra la verificación.

### Parallel Opportunities

- T001 y T002 trabajan en archivos distintos y pueden realizarse en paralelo.
- Tras completar T003, US1 y US2 pueden desarrollarse en paralelo: cada historia tiene su propia spec de test y la US1 modifica `architecture-rules.ts`, mientras que US2 modifica `architecture-graph.ts`.
- T010 debe preceder a T011 porque CI invoca el script definido en `backend/package.json`.

## Implementation Strategy

### MVP (User Story 1)

1. Completar T001–T003.
2. Completar T004–T006 y obtener la verificación de capas sobre `backend/src`.
3. Continuar con US2 para cubrir ciclos entre módulos.

### Incremental Delivery

1. Incorporar primero las reglas de capas de US1.
2. Agregar detección de ciclos de US2.
3. Registrar el comando dedicado, integrarlo en CI y ejecutar la verificación final.
