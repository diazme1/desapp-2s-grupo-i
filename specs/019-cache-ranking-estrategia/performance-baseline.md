# Baseline de ranking antes de cache

## Perfil reproducible

- PostgreSQL 16 en Docker; dataset existente: 2.666 jugadores, 2.776 cotizaciones vigentes y 28 recálculos.
- 1.000 requests secuenciales: 500 `GET /players/ranking`, 250 con `ataque_decisivo` y 250 con `creacion_tecnica`.
- Orden fijo: grupo activo, ataque y creación; las requests 2..n de cada grupo son repetidas exactamente: 997/1.000 (99,7%).
- HTTP: 1.000 respuestas `200`; métrica `api_http_requests_total{route="/players/ranking"}`: 1.000.
- Lecturas repetitivas estimadas: 3.000 llamadas al repository, porque `listarRanking()` ejecuta tres lecturas SQL por request en este flujo. Es una estimación derivada del código, no una métrica de cache.

## Latencias baseline

Medición externa con `curl`, en segundos:

| Métrica | Global | Repetidas |
|---|---:|---:|
| p50 | 0,016968 | — |
| p95 | 0,018418 | 0,018386 |
| p99 | 0,020169 | — |

El histograma HTTP registró 16,737202959 segundos acumulados para 1.000 requests. Los estados de cache —hits, misses, expiraciones, invalidaciones, entradas inválidas, fallas y fallbacks— son `N/A` porque la cache aún no estaba implementada.

## EXPLAIN ANALYZE

Comando usado: `EXPLAIN (ANALYZE, BUFFERS, VERBOSE, SETTINGS)`.

| Consulta | Execution Time | Observación |
|---|---:|---|
| Selector de estrategia activa | 0,032 ms | Index scan por PK; 5 buffers hit. |
| Búsqueda de corrida activa | 0,095 ms | Index scan por PK; 6 hit y 1 read. |
| Búsqueda de corrida alternativa | 0,092 ms | Hash join y top-N sort; 9 buffers hit. |
| Ranking activo, antes del índice | 42,179 ms | Scan secuencial de `cotizacion_vigente`; conteo de tokens en 1.388 loops; 2.889 hit y 146 read. |
| Ranking alternativo, antes del índice | 38,553 ms | Mismo scan y conteo correlacionado; 3.034 hit y 2 read. |

## Índices y decisión T003

La PK existente de `cotizacion_vigente` es `(id_jugador, tipo_estrategia)` y no acompaña el filtro principal `(tipo_estrategia, id_recalculo)`. La prueba temporal del índice `(tipo_estrategia, id_recalculo)` produjo bitmap index scan y redujo el ranking activo a 32,469 ms, por lo que se agregó:

`backend/migrations/1790275847000-AddRankingCotizacionVigenteIndex.ts`

No se modificaron migraciones aplicadas. El baseline oficial queda registrado antes de habilitar cache; T026 debe repetir exactamente este perfil y comparar requests, lecturas, latencias y métricas post-cache.

## Medición post-cache (T026)

Se repitió exactamente el perfil anterior con cache habilitada: mismo dataset, 1.000 requests secuenciales, misma duración de ejecución acotada al lote, mismo orden, 500 requests activas, 250 por estrategia explícita y 997/1.000 repetidas exactamente. No se comparó contra otra carga.

| Métrica | Baseline | Post-cache | Comparación |
|---|---:|---:|---:|
| Requests HTTP `200` | 1.000 | 1.000 | comparable |
| p50 externo (s) | 0,016968 | 0,002135 | mejora 87,4% |
| p95 global (s) | 0,018418 | 0,002500 | mejora 86,4% |
| p99 global (s) | 0,020169 | 0,003432 | mejora 82,9% |
| p95 repetidas (s) | 0,018386 | 0,002483 | mejora 86,5% |
| Lecturas repository | 3.000 estimadas | 3 | 2.997 menos |
| Lecturas repetitivas PostgreSQL | 2.997 estimadas | 0 | comparable |

La suma del histograma HTTP por ruta fue 16,737203 s en baseline y 1,962769 s post-cache, con 1.000 observaciones en ambos casos. La métrica existente usada para requests fue `api_http_requests_total{route="/players/ranking"}`.

Estados observados post-cache: 997 hits, 3 misses, 0 expiraciones, 0 invalidaciones, 0 entradas inválidas, 0 fallas y 0 fallbacks. Las 3 lecturas al repository corresponden al primer miss de cada ámbito (activa, `ataque_decisivo`, `creacion_tecnica`).

El baseline sólo dispone de requests, lecturas, latencias, errores y códigos HTTP; los estados propios del cache se registraron como `N/A` allí porque todavía no existía la implementación. La comparación válida es latencia, disponibilidad y lecturas del repository; hits/misses y demás estados sólo están disponibles después de habilitar cache.
