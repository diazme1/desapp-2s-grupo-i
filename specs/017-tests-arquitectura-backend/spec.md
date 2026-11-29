# Feature Specification: Tests de arquitectura del backend

**Feature Branch**: `test/017-arquitectura-backend`

**Created**: 2026-11-28

**Status**: Draft
**Input**: Crear pruebas que validen la separación de capas y módulos del backend.

## User Scenarios & Testing

### User Story 1 - Detectar dependencias entre capas (Priority: P1)

Como integrante del equipo, quiero que las verificaciones del backend detecten dependencias que contradigan las capas acordadas, para evitar que los cambios nuevos mezclen responsabilidades.

**Why this priority**: La separación de capas está definida en la constitución del proyecto y debe poder comprobarse de forma repetible.

**Independent Test**: Ejecutar la verificación de arquitectura sobre el backend. El código que respeta las reglas pasa; una dependencia prohibida produce un fallo identificable.

**Acceptance Scenarios**:

1. **Given** imports permitidos entre capas, **When** se ejecuta la verificación, **Then** finaliza correctamente.
2. **Given** un controller que depende directamente de persistencia o de un adapter, **When** se ejecuta la verificación, **Then** falla e identifica el archivo y la regla infringida.
3. **Given** un modelo de dominio que depende de transporte, framework de aplicación, base de datos o repository, **When** se ejecuta la verificación, **Then** falla, salvo por una excepción existente documentada de forma explícita.

### User Story 2 - Detectar acoplamiento entre módulos (Priority: P2)

Como integrante del equipo, quiero que las verificaciones señalen ciclos y dependencias entre módulos que rompan sus límites, para mantener el backend comprensible y modificable.

**Why this priority**: Los módulos de negocio necesitan colaborar sin formar ciclos ni acoplar sus capas internas de manera inadvertida.

**Independent Test**: Ejecutar la verificación sobre los módulos actuales y confirmar que los ciclos o dependencias prohibidas se reportan con sus archivos de origen y destino.

**Acceptance Scenarios**:

1. **Given** módulos con dependencias permitidas y sin ciclos, **When** se ejecuta la verificación, **Then** finaliza correctamente.
2. **Given** una dependencia circular entre módulos, **When** se ejecuta la verificación, **Then** falla e identifica el ciclo.
3. **Given** una dependencia existente que se mantiene temporalmente como excepción, **When** se ejecuta la verificación, **Then** la excepción está identificada de forma exacta y no habilita dependencias adicionales desde el mismo archivo.

### Edge Cases

- Los imports de tipo y las reexportaciones cuentan como dependencias.
- Los imports dinámicos cuentan como dependencias cuando su destino puede resolverse estáticamente.
- Las rutas relativas que apuntan al mismo archivo se consideran una única dependencia.
- Los tests y las dependencias externas quedan fuera del análisis de código productivo.
- Las excepciones de arquitectura existentes deben ser explícitas y específicas; no se aceptan reglas generales que permitan ignorar una carpeta completa.

## Requirements

### Functional Requirements

- **FR-001**: La verificación MUST cubrir el código productivo del backend y excluir el frontend, `ml-players/` y los tests.
- **FR-002**: Los controllers MUST delegar las operaciones a Services y MUST NOT depender directamente de repositories, persistencia o adapters.
- **FR-003**: Los modelos de dominio MUST NOT depender de transporte, framework de aplicación, persistencia, repositories ni adapters.
- **FR-004**: Los Services MUST NOT depender de Controllers ni de implementaciones de persistencia; deben coordinar los casos de uso mediante los contratos correspondientes.
- **FR-005**: La verificación MUST detectar dependencias circulares entre módulos del backend.
- **FR-006**: Toda infracción MUST indicar al menos la regla y los archivos de origen y destino.
- **FR-007**: Las dependencias preexistentes que contradigan las reglas MUST quedar registradas como excepciones específicas y verificables; no se incorporarán nuevas excepciones sin revisar la regla correspondiente.
- **FR-008**: La entrega MUST añadir pruebas nuevas sin modificar ni eliminar tests existentes.
- **FR-009**: La verificación MUST poder ejecutarse sin iniciar la aplicación ni requerir una base de datos o servicios externos.

### Key Entities

- **Dependencia**: Relación de importación entre dos archivos productivos del backend.
- **Regla de arquitectura**: Restricción que define qué capas o módulos pueden depender entre sí.
- **Excepción**: Dependencia preexistente identificada de forma exacta y permitida temporalmente.

## Success Criteria

### Measurable Outcomes

- **SC-001**: El 100% de los archivos productivos del backend queda incluido en el análisis.
- **SC-002**: Una dependencia prohibida fuera de las excepciones exactas hace fallar la verificación e informa origen, destino y regla.
- **SC-003**: El grafo actual del backend puede verificarse sin ejecutar la aplicación ni depender de servicios externos.
- **SC-004**: La lista de excepciones es explícita; agregar una dependencia prohibida nueva hace fallar la verificación.

## Assumptions

- La constitución del proyecto es la fuente normativa para las reglas de capas.
- El alcance de esta feature es `backend/src`; no incluye el frontend ni el servicio Python `ml-players/`.
- Las infracciones existentes se documentarán como excepciones puntuales en vez de ampliar esta entrega con un refactor general.
- Las reglas se ejecutarán como parte de las verificaciones automatizadas del backend.
