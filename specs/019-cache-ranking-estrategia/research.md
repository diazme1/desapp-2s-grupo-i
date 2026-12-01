# Research: Cache temporal del ranking por estrategia

## Decisiones

### Cache explícita en `RankingCotizacionesService`

**Decisión**: usar `CacheModule` y `CACHE_MANAGER` de `@nestjs/cache-manager`, pero controlar `get`, `set`, TTL, validación e invalidación dentro de `RankingCotizacionesService`.

**Motivo**: el endpoint tiene una estrategia opcional que significa “estrategia activa”; además se necesitan invalidaciones desde recálculo, compra y venta y fallback transparente. Un `CacheInterceptor` global no expresa bien esas reglas y podría cachear por URL sin conocer la semántica.

**Alternativa descartada**: Redis o cache distribuida. Está fuera de alcance; la memoria del proceso es suficiente para la primera versión.

La documentación oficial de NestJS indica que `@nestjs/cache-manager` usa memoria por defecto, permite inyectar `CACHE_MANAGER` y maneja TTL en milisegundos: [NestJS Caching](https://docs.nestjs.com/techniques/caching).

### Estado actual del ranking

`GET /players/ranking` recibe sólo `estrategia` en `ListarRankingDto`. `RankingCotizacionesService` delega en `QuoteRankingRepository`, implementado por `TypeOrmQuotesRepository.listarRanking()`.

Cada solicitud puede ejecutar: lectura de `recalculo_cotizacion_activo`, búsqueda de la corrida y query principal con joins a jugadores/equipos/ligas y un conteo correlacionado de tokens del superadmin. La respuesta contiene `estrategia`, `idRecalculo`, `fechaHora` y `jugadores`.

### Baseline e índices

**Decisión**: ejecutar `EXPLAIN (ANALYZE, BUFFERS, VERBOSE, SETTINGS)` antes de cachear. La PK actual de `cotizacion_vigente` es `(id_jugador, tipo_estrategia)`; el ranking filtra principalmente por `tipo_estrategia` e `id_recalculo`, por lo que se evaluará un índice con ese prefijo y el costo del ordenamiento. También se medirá el conteo de tokens y la búsqueda de la última corrida.

**Motivo**: no hay datos ni planes suficientes para afirmar que un índice nuevo mejora el p95. La migración sólo se justifica con evidencia y se mide de nuevo antes de activar cache.

### TTL y configuración

`RANKING_CACHE_TTL_MS` se normaliza en `validateEnvironment()` y se entrega a `CacheModule.registerAsync()` mediante `ConfigService`.

- ausente, vacío o no numérico: 30.000 ms y advertencia;
- entero positivo: se usa como milisegundos;
- cero o negativo: bypass de cache, sin error de inicio ni entrada sin expiración.

Esto mantiene continuidad y evita confundir el `ttl: 0` del store con “cache deshabilitada”.

### Clave e invalidación

La clave versionada separa `estrategia` explícita de `activa` cuando se omite el query y agrega los parámetros que afecten el resultado. Una generación en memoria forma parte de la clave; incrementarla invalida lógicamente todas las entradas anteriores aunque `clear` falle. La limpieza física puede intentarse, pero nunca define la seguridad de los datos.

La generación se incrementa después de un commit exitoso y antes de reconstruir cache. Recálculo, compra y venta invalidan; un replay idempotente o rollback no invalidan.

### Observabilidad y fallback

Se reutiliza el `Registry` de `MetricsService`. Se agregan contadores de estados de cache y lecturas al repository, con labels de baja cardinalidad (`estrategia`, `reason`, `operation`). El p50/p95/p99 se obtiene del histograma HTTP existente filtrado por `/players/ranking`.

Cada falla de `get`, `set` o invalidación se captura: la respuesta se obtiene desde PostgreSQL, no se expone un error nuevo y no se sirve una entrada vencida o de una generación anterior.

### Contrato y pruebas

No se modifican `ranking.controller.ts`, `ListarRankingDto`, `RankingCotizacionesResponseDto`, rutas ni Swagger. Se agregan unit tests para la lógica aislable y e2e con Supertest para el contrato y flujos de invalidación. Los tests actuales quedan intactos.
