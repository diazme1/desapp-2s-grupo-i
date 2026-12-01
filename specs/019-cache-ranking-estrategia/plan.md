# Implementation Plan: Cache temporal del ranking por estrategia

**Branch**: `feat/cache-ranking` | **Date**: 2026-12-01 | **Spec**: [spec.md](spec.md)

## Summary

`GET /players/ranking` delega en `RankingCotizacionesService` y `TypeOrmQuotesRepository.listarRanking()`. Se agrega cache en memoria explícita, configurada por `CacheModule` y `RANKING_CACHE_TTL_MS`, sin tocar controller, DTO ni respuesta. Se separa por estrategia, se invalida post-commit y falla hacia PostgreSQL. Primero se medirán SQL, índices y p95.

## Technical Context

| Área | Contexto real |
|---|---|
| Lenguaje/plataforma | TypeScript, NestJS 11, Node 22.11.x, backend REST. |
| Persistencia | PostgreSQL 16 y TypeORM; la cache será memoria local del proceso. |
| Dependencias | `@nestjs/config`, TypeORM, Jest, Supertest y `@prometheus-io/client`; aún no están instalados `@nestjs/cache-manager` ni `cache-manager`. |
| Tests | `npm run test:unit`, `npm run test:e2e`, Supertest y fixtures existentes con PostgreSQL/Testcontainers. |
| Configuración | `ConfigModule.forRoot()` global y `validateEnvironment()` en `backend/src/config/environment.ts`. |
| Alcance | Un endpoint, query opcional `estrategia`, dos estrategias actuales y la consulta completa sin paginación. |
| Rendimiento | Reducción mínima objetivo: 30% de lecturas repetitivas; p95 no peor que baseline y mejora objetivo de 10% en carga repetitiva. La comparación usa un perfil fijo y reproducible. |
| Restricciones | Sin Redis, endpoints nuevos, reglas nuevas del ranking ni cambios al contrato HTTP. |

## Constitution Check

| Principio | Evaluación |
|---|---|
| I. Stack | PASS: usa NestJS/TypeScript/PostgreSQL existentes y el mecanismo oficial de cache de NestJS. |
| II. Capas | PASS: controller sin lógica; cache en Service; repository y query permanecen aislados. |
| V–VI. Tests y terminado | PASS: se agregan tests unitarios y e2e con Supertest, sin modificar ni borrar tests existentes. |
| VII. Idioma | PASS: artefactos y mensajes nuevos en español; identificadores técnicos sin acentos. |
| VIII. Transacciones | PASS: invalidación sólo después del commit exitoso de recálculo, compra o venta. |
| IX. Continuidad | PASS: cualquier falla de cache usa datos locales de PostgreSQL sin error visible. |

**Gates**: PASS, sujetos a conservar invalidación post-commit y fallback fail-safe.

## Project Structure

```text
backend/src/app.module.ts                         # CacheModule global
backend/src/config/environment.ts                 # TTL y defaults
backend/.env.example                              # Documentación de configuración
docker-compose.yml                                # Propagación opcional del TTL
backend/src/quotes/ranking.controller.ts          # Sin cambios de contrato
backend/src/quotes/ranking-cotizaciones.service.ts# Cache explícita y clave
backend/src/quotes/quotes.module.ts               # Providers/exports
backend/src/quotes/recalcular-cotizaciones.service.ts # Invalidación post-commit
backend/src/market/orders/orders.module.ts        # Importa QuotesModule
backend/src/market/orders/orders.service.ts       # Invalidación post-commit
backend/src/metrics/metrics.service.ts            # Contadores de cache
backend/src/quotes/persistence/typeorm-quotes.repository.ts # SQL baseline
backend/migrations/<timestamp>-<descripcion>.ts    # Sólo si EXPLAIN justifica índices; convención existente
backend/test/unit/quotes/                           # Tests del Service/configuración
backend/test/e2e/quotes/                            # Contrato y escenarios HTTP
```

## Diseño por fases, en orden obligatorio

1. **Baseline antes de implementar cache**: fijar un perfil de al menos 1.000 requests, 50% repetidas exactamente, dos o más estrategias, mismo dataset, duración, volumen, distribución, parámetros y orden o semilla. Medir las tres lecturas de `TypeOrmQuotesRepository.listarRanking()` con `EXPLAIN (ANALYZE, BUFFERS, VERBOSE, SETTINGS)` y registrar requests, lecturas, p50/p95/p99, errores y códigos. Hits, misses, expiraciones, invalidaciones, entradas inválidas, fallas y fallbacks son `N/A` salvo que una métrica existente observe correctamente cero.
2. **Consulta e índices**: revisar primero `cotizacion_vigente`, `recalculos_cotizacion`, `versiones_estrategia_cotizacion` y `tokens`. El texto `backend/migrations/<timestamp>-<descripcion>.ts` describe la convención, no un archivo literal: si T002 lo justifica, crear un archivo nuevo con timestamp y nombre descriptivo según las migraciones existentes, sin modificar migraciones aplicadas ni empeorar escrituras.
3. **Cache NestJS**: agregar dependencias compatibles con NestJS 11 y registrar `CacheModule.registerAsync()` global en `AppModule` con `ConfigService`. No usar `CacheInterceptor` global: se necesitan clave semántica, invalidación y fallback explícitos.
4. **TTL**: extender `validateEnvironment()` y `.env.example`. Ausente, vacío o no numérico usa 30.000 ms y emite `console.warn`, usando la salida de consola ya utilizada en `backend/src/main.ts` y sin crear infraestructura de logging; entero positivo configura milisegundos sin warning; cero o negativo deshabilita la cache sin warning inválido. `docker-compose.yml` pasa el valor sin cambiar el contrato. T004 observa `console.warn` con un spy de Jest.
5. **Cache explícita**: inyectar `CACHE_MANAGER` en `RankingCotizacionesService`. Un hit devuelve snapshot válido; un miss consulta el repository y guarda con TTL; cache deshabilitada, inválida o fallida usa PostgreSQL. No transforma el contrato.
6. **Clave canónica**: usar prefijo versionado, ámbito `estrategia` explícita o `activa`, parámetros normalizados y generación. Todo futuro filtro, orden o paginación deberá entrar en la clave.
7. **Invalidación completa**: exponer la operación de invalidación del `RankingCotizacionesService` dentro de `QuotesModule`. La generación lógica es el mecanismo principal: si incrementa correctamente, las claves anteriores quedan inutilizables y se puede continuar con la nueva generación; `clear` es best-effort y no define la seguridad.
   El wiring será explícito: `QuotesModule` importa `MetricsModule` y exporta `RankingCotizacionesService`; `OrdersModule` importa `QuotesModule`; `MetricsModule` no importa ninguno de esos módulos. `MarketModule` conserva sus imports actuales y no se agrega `forwardRef`.
8. **Momento transaccional**: `RecalcularCotizacionesService` invalida después de `ejecutarEnTransaccion()`. `OrdersService` lo hace después de `enTransaccion()` sólo con resultado confirmado; replay y rollback no invalidan.
9. **Fallback**: aplicar esta matriz; la generación lógica es la seguridad principal, `clear` es best-effort y no se usa stale-while-revalidate.

   | Falla | Comportamiento seguro |
   |---|---|
   | Generación incrementada | Claves anteriores inutilizables; cache segura con la nueva generación. |
   | Generación no actualizable/desconocida | No servir cache; usar PostgreSQL hasta recuperar estado seguro. |
   | `clear` falla después del incremento | Continuar, ignorar entradas físicas antiguas, registrar métrica y warning. |
   | `get` falla | Tratar como miss, consultar PostgreSQL, no propagar error. |
   | `set` falla | Devolver respuesta de PostgreSQL; próxima consulta miss. |
   | Entrada vencida/inválida | No servirla; consultar PostgreSQL. |
   | Invalidación antes de confirmar | No invalidar. |
   | Commit confirmado y limpieza física falla | La invalidación lógica sigue siendo válida. |
10. **Métricas**: ampliar `MetricsService` con contadores post-cache de hit, miss, expiración, entrada inválida, invalidación, error, fallback y lecturas al repository, manteniendo labels de baja cardinalidad. Requests, p50/p95/p99, errores y códigos existen también en baseline mediante `api_http_requests_total{route="/players/ranking"}` y el histograma filtrado por esa ruta.
11. **Testing**: agregar unit tests del Service, TTL, clave, errores, métricas y dos misses concurrentes. Ambas respuestas concurrentes deben ser actuales, compatibles y sin errores; no se garantiza single-flight. Agregar e2e con Supertest para hit, aislamiento, expiración, mutaciones, fallback y contrato, sin alterar tests existentes.
12. **Validación reproducible**: seguir [quickstart.md](quickstart.md), comparar respuestas completas y `/docs-json`, inspeccionar `/metrics`, repetir baseline/post-cache y comprobar los umbrales de [spec.md](spec.md).

## Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| PK actual no acompaña los filtros | medir antes; migrar sólo con evidencia. |
| `tokensDisponibles` cambia con compras/ventas | invalidar después de cada operación confirmada. |
| Lectura concurrente durante un recálculo | invalidar después del commit y cambiar generación antes de reconstruir. |
| Store devuelve referencias mutables | guardar y entregar snapshots no mutables/copias. |
| Cache local entre procesos | documentar alcance por proceso; Redis queda fuera de alcance. |
| Falla del cache manager | fallback a PostgreSQL y métricas; nunca propagar el error. |

## HTTP, rendimiento y documentación

`ranking.controller.ts`, DTOs, Swagger y `GET /players/ranking` permanecen sin cambios. Se comparan body, códigos 200/422 y `jugadores`; no se actualiza Postman porque no hay endpoint nuevo.

El informe repite exactamente el perfil baseline: 1.000+ requests, 50% repetidas, dos o más estrategias, mismo dataset, duración, volumen, distribución, parámetros y orden o semilla. Debe separar métricas baseline disponibles, métricas sólo post-cache y métricas comparables; post-cache informa hits, misses, expiraciones, invalidaciones, entradas inválidas, fallas, fallbacks y lecturas junto con p50/p95/p99. Se acepta con al menos 30% menos lecturas, p95 no peor y sin 5xx atribuibles a cache.

## Artefactos de diseño

- [research.md](research.md), [data-model.md](data-model.md) y [quickstart.md](quickstart.md): decisiones, modelo y validación.

No se genera contrato duplicado ni código de implementación.
