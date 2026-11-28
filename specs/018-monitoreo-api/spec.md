# Feature Specification: Monitoreo y métricas funcionales de la API

**Feature Branch**: `feat/018-monitoreo-api`

**Created**: 2026-11-28

**Status**: Implemented

**Input**: Incorporar endpoints equivalentes a health, readiness e información de aplicación, y publicar métricas funcionales agregadas del mercado.

## User Scenarios & Testing

### User Story 1 - Consultar estado e información de la aplicación (Priority: P1)

Como operador del sistema, quiero comprobar que la API responde y que está lista para atender requests, y consultar su identidad y versión, para supervisar su disponibilidad.

**Why this priority**: Los probes de disponibilidad permiten detectar una aplicación activa pero incapaz de atender requests por una dependencia crítica.

**Independent Test**: Consultar los endpoints públicos de estado e información; simular una base de datos disponible y no disponible para readiness.

**Acceptance Scenarios**:

1. **Given** la API activa, **When** se consulta `GET /health`, **Then** devuelve HTTP 200 y conserva el cuerpo `{ "status": "ok" }`.
2. **Given** la API y la base de datos disponibles, **When** se consulta `GET /health/readiness`, **Then** devuelve HTTP 200 con estado `ready`.
3. **Given** la base de datos no disponible, **When** se consulta `GET /health/readiness`, **Then** devuelve HTTP 503 con un mensaje controlado que no expone detalles internos.
4. **Given** la API activa, **When** se consulta `GET /info`, **Then** devuelve el nombre y versión de la aplicación sin secretos ni configuración del entorno.

### User Story 2 - Consultar métricas funcionales del mercado (Priority: P1)

Como integrante del equipo, quiero consultar un resumen agregado del mercado, para conocer la estrategia activa, la cobertura de cotizaciones, la última actualización, los tokens disponibles y las operaciones realizadas.

**Why this priority**: El resumen permite supervisar el estado funcional del mercado sin consultar tablas o recorrer el ranking completo.

**Independent Test**: Consultar el endpoint de métricas y comparar cada valor con el estado persistido actual, incluyendo el caso sin una corrida activa.

**Acceptance Scenarios**:

1. **Given** una corrida activa, **When** se consulta `GET /monitoring/metrics`, **Then** la respuesta incluye estrategia activa, jugadores cotizados, fecha de actualización, tokens disponibles y operaciones realizadas.
2. **Given** no hay una corrida activa, **When** se consulta `GET /monitoring/metrics`, **Then** la estrategia y fecha son `null` y jugadores cotizados es `0`; las métricas independientes de la corrida siguen informándose.
3. **Given** existen tokens aún propiedad del superadmin y operaciones de mercado, **When** se consulta el resumen, **Then** tokens disponibles cuenta esos tokens individuales y operaciones realizadas cuenta todas las compras y ventas persistidas.
4. **Given** falla la consulta del estado persistido, **When** se consulta el resumen, **Then** la API devuelve HTTP 503 sin una respuesta parcial presentada como completa.
5. **Given** un cliente sin credenciales, **When** consulta el resumen, **Then** recibe únicamente agregados y no recibe IDs de usuarios ni datos personales.

### Edge Cases

- El sistema todavía no tiene una corrida activa.
- No hay tokens disponibles o no se registraron operaciones.
- La base de datos deja de responder entre una consulta de readiness y una consulta de métricas.
- La versión de la aplicación no está configurada; la respuesta usa el valor estático seguro definido para la aplicación.
- Los endpoints técnicos de Prometheus y las métricas funcionales usan rutas y formatos diferentes.

## Requirements

### Functional Requirements

- **FR-001**: El sistema MUST conservar el contrato público actual de `GET /health`.
- **FR-002**: El sistema MUST exponer readiness que verifique la capacidad de consultar la base de datos, respondiendo HTTP 200 cuando está lista y HTTP 503 con un mensaje controlado cuando no lo está.
- **FR-003**: El sistema MUST exponer información mínima de la aplicación, incluyendo nombre y versión, sin revelar secretos ni valores de configuración.
- **FR-004**: El sistema MUST exponer `GET /monitoring/metrics` como una respuesta JSON con estrategia activa, jugadores cotizados, última actualización, tokens disponibles y operaciones realizadas.
- **FR-005**: La estrategia activa, los jugadores cotizados y la última actualización MUST corresponder a la corrida activa de cotizaciones.
- **FR-006**: Los tokens disponibles MUST representar la cantidad total de tokens individuales que siguen bajo propiedad del superadmin.
- **FR-007**: Las operaciones realizadas MUST incluir el total de transacciones de compra y venta persistidas.
- **FR-008**: Si no existe corrida activa, la estrategia y última actualización MUST ser `null`, y los jugadores cotizados MUST ser `0`.
- **FR-009**: Los endpoints de monitoreo MUST ser de solo lectura y públicos; el resumen funcional MUST omitir identificadores de usuario y datos personales.
- **FR-010**: Ante una falla de una dependencia necesaria, readiness y métricas funcionales MUST responder HTTP 503 y no presentar datos parciales como completos.
- **FR-011**: Las métricas funcionales MUST usar una ruta JSON distinta del endpoint técnico `/metrics` de Prometheus.
- **FR-012**: Los endpoints nuevos MUST estar documentados en Swagger/OpenAPI y en la colección Postman del proyecto.

### Key Entities

- **Estado de monitoreo**: Resultado de disponibilidad y preparación de la API.
- **Información de aplicación**: Nombre y versión pública de la API.
- **Resumen funcional del mercado**: Valores agregados de estrategia, cotizaciones, tokens y operaciones.
- **Corrida activa**: Recalculo de cotizaciones actualmente seleccionado para el mercado.

## Success Criteria

### Measurable Outcomes

- **SC-001**: `GET /health` mantiene su respuesta HTTP 200 y su cuerpo actual sin cambios.
- **SC-002**: Readiness responde correctamente en el 100% de los casos probados con base de datos disponible y no disponible.
- **SC-003**: El endpoint funcional devuelve los cinco indicadores requeridos y coincide con los datos persistidos en escenarios con y sin corrida activa.
- **SC-004**: Las respuestas públicas no contienen identificadores de usuario, secretos ni valores de configuración.
- **SC-005**: Todos los endpoints nuevos aparecen en Swagger/OpenAPI y Postman.

## Assumptions

- Readiness depende de la base de datos; los servicios externos opcionales no impiden que la API esté lista para las operaciones que no los requieren.
- La fecha de última actualización es la fecha de activación de la corrida activa.
- Los tokens disponibles se cuentan según el rol `superadmin`, igual que en el ranking actual.
- El endpoint funcional publica agregados sin caché y sin exponer datos por usuario.
- El endpoint Prometheus `GET /metrics` pertenece a otra feature y no se implementa aquí.
