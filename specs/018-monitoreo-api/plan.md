# Implementation Plan: Monitoreo y métricas funcionales de la API

**Branch**: `feat/018-monitoreo-api` | **Date**: 2026-11-28 | **Spec**: [spec.md](spec.md)

## Summary

Extender `HealthModule` con readiness e información mínima de aplicación, preservando `GET /health`. Agregar `MonitoringModule` con un resumen JSON de mercado respaldado por una consulta agregada de solo lectura. Los datos persistidos se consultan mediante adapters/repositories; Controllers y Services no acceden directamente a TypeORM. El endpoint funcional usa `/monitoring/metrics`; `/metrics` queda reservado a Prometheus.

## Technical Context

**Language/Version**: TypeScript 5.7.3, Node.js 22.11.x

**Primary Dependencies**: NestJS 11, TypeORM 0.3 y Jest 30, ya presentes

**Storage**: PostgreSQL existente; no requiere migraciones

**Testing**: Se agregaron y ejecutaron pruebas unitarias de probes, controllers, services, repository, módulos y configuración Swagger. Las pruebas end to end siguen pendientes en `tasks.md`.

**Target Platform**: API NestJS y GitHub Actions

**Project Type**: API backend

**Performance Goals**: El resumen funcional obtiene todos los valores persistidos en una sola consulta agregada y no recorre el ranking completo.

**Constraints**: Preservar el cuerpo de `GET /health`, no instalar dependencias, no incluir PII y no exponer excepciones de base de datos.

**Scale/Scope**: Health, readiness, app info y una vista agregada de mercado; no incluye auditoría de requests ni exportación Prometheus.

## Constitution Check

| Principio | Estado | Justificación |
|---|---|---|
| I. Stack tecnológico | PASS | Usa NestJS y PostgreSQL existentes. |
| II. Arquitectura en capas | PASS | Controller delega en Service; Services usan puertos; adapters/repositorios contienen los accesos a persistencia. |
| III. Modelo rico | PASS | Solo se exponen datos agregados de lectura; no se modifica estado del dominio. |
| IV. Cada validación en su nivel | N/A | No agrega comandos de negocio ni validación de requests. |
| V. Tests y protección de tests existentes | PASS | Se agregan pruebas unitarias para los flujos nuevos; las pruebas existentes no se modifican. Las pruebas end to end siguen identificadas como pendientes. |
| VI. Definición de terminado | PASS | Swagger/OpenAPI y Postman se actualizan; `/health` mantiene su contrato. |
| VII. Idioma | PASS | Contratos, documentación y mensajes quedan en español; los identificadores siguen las convenciones existentes. |
| VIII. Operaciones transaccionales | PASS | Todas las consultas son de solo lectura y no cambian las transacciones de mercado. |
| IX. Integraciones externas | PASS | Readiness evalúa solo PostgreSQL, dependencia necesaria; proveedores externos opcionales no bloquean la API. |

## Design

1. Mantener `HealthService.getHealth()` sin cambios. Agregar un `ReadinessService` que delegue en un `DatabaseReadinessAdapter`; el adapter ejecuta una consulta mínima al DataSource y no retorna detalles de error.
2. Agregar `ApplicationInfoController` y `ApplicationInfoService` a `HealthModule`. El endpoint informa nombre y versión API `1.0.0`, valor coherente con Swagger.
3. Crear `MonitoringModule`, `MonitoringController`, `MonitoringService` y la interfaz `MonitoringMetricsRepository`.
4. Implementar `TypeOrmMonitoringMetricsRepository` con una sentencia de lectura agregada: usa la corrida activa para estrategia, jugadores cotizados y fecha; cuenta tokens cuyo propietario tiene rol superadmin; cuenta filas de `transacciones_mercado`.
5. La sentencia devuelve una fila incluso cuando no exista corrida activa. En ese caso, estrategia y fecha son `null`, jugadores cotizados es `0`, y las métricas independientes se conservan.
6. `MonitoringService` convierte errores del repository en HTTP 503 con un mensaje controlado. La respuesta no incluye IDs ni datos personales.
7. Registrar los módulos y DTOs en Swagger/OpenAPI; actualizar `docs/postman/app-base.postman_collection.json`.
8. Añadir unit tests de los services/reglas de mapeo y pruebas end to end para respuestas y persistencia con y sin corrida activa.

La lectura de estrategia, fecha, tokens y operaciones ocurre en una única sentencia SQL para usar un mismo snapshot de PostgreSQL. No se reutiliza `RankingCotizacionesService.listar`, que devuelve el ranking completo.

## Project Structure

### Documentation

```text
specs/018-monitoreo-api/
├── plan.md
├── research.md
├── data-model.md
├── contracts/monitoring-api.md
├── quickstart.md
├── checklists/requirements.md
└── tasks.md
```

### Source Code

```text
backend/src/health/
├── health.controller.ts              # GET /health sin cambios
├── health.service.ts                 # getHealth sin cambios
├── readiness.controller.ts
├── readiness.service.ts
├── application-info.controller.ts
├── application-info.service.ts
├── adapters/database-readiness.adapter.ts
├── dto/health-response.dto.ts
├── dto/readiness-response.dto.ts
└── dto/application-info-response.dto.ts

backend/src/monitoring/
├── monitoring.module.ts
├── monitoring.controller.ts
├── monitoring.service.ts
├── monitoring.repository.ts
├── persistence/typeorm-monitoring-metrics.repository.ts
└── dto/functional-market-metrics.dto.ts

backend/test/unit/health/              # Pruebas nuevas
backend/test/unit/monitoring/          # Pruebas nuevas
backend/test/e2e/monitoring/           # Pruebas nuevas con PostgreSQL
backend/src/app.module.ts              # Registro de MonitoringModule
backend/src/health/health.module.ts    # DatabaseModule y providers de probes
backend/src/configure-app.ts           # Descripción de Swagger
docs/postman/app-base.postman_collection.json
```

**Structure Decision**: Los probes técnicos quedan en `HealthModule`, que conserva `GET /health`. Las métricas funcionales tienen un módulo propio y un repository de lectura agregado para no acoplar el controller a los módulos de negocio ni recorrer ranking.

## Complexity Tracking

No hay excepciones a la constitución ni nuevas dependencias. El repository de monitoreo realiza una consulta agregada a tablas existentes; no modifica entidades, modelos o esquemas.
