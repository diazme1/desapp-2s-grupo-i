# Quickstart de validación

## Prerrequisitos

- Node 22.11.x, npm 10+, Docker y PostgreSQL.
- `.env` del backend con `DATABASE_URL` válido.
- Datos de ranking disponibles; los e2e existentes ya incluyen fixtures y migraciones.

Desde `backend/`:

```bash
npm ci
npm run test:unit
npm run test:e2e
```

## 1. Baseline antes de cache

1. Levantar PostgreSQL con `docker compose up -d postgres` y ejecutar las migraciones.
2. Ejecutar las tres consultas de `TypeOrmQuotesRepository.listarRanking()` con `EXPLAIN (ANALYZE, BUFFERS, VERBOSE, SETTINGS)` para una estrategia activa y una alternativa. Guardar tiempo, filas, loops, buffers, scans y sort.
3. Ejecutar el perfil fijo: 1.000 requests secuenciales, 500 `GET /players/ranking`, 250 con `ataque_decisivo` y 250 con `creacion_tecnica`, en ese orden; las requests 2..n de cada grupo son repetidas exactamente (997/1.000). Conservar dataset, duración, volumen, distribución, parámetros y orden o semilla para repetirlo sin cambios.
4. Registrar `api_http_requests_total{route="/players/ranking"}`, lecturas PostgreSQL, p50/p95/p99 globales, p95 del subconjunto repetido, errores y códigos HTTP. Registrar hits, misses, expiraciones, invalidaciones, entradas inválidas, fallas y fallbacks como `N/A` porque la cache aún no existe; usar cero sólo si una métrica existente observa correctamente ese cero.
5. Revisar índices antes de migrar. Conservar candidatos que mejoren el plan sin degradar escrituras. `backend/migrations/<timestamp>-<descripcion>.ts` es una convención: si se justifica, crear allí un archivo nuevo timestampado y descriptivo, sin modificar migraciones aplicadas.

## 2. Escenarios funcionales

Usar `GET /players/ranking` y `GET /players/ranking?estrategia=ataque_decisivo|creacion_tecnica`:

| Escenario | Acción | Resultado esperado |
|---|---|---|
| Hit | repetir la misma solicitud antes del TTL | segunda respuesta igual; una sola lectura al repository |
| Aislamiento | consultar dos estrategias | no se mezclan respuestas ni claves |
| Miss/expiración | usar TTL corto, esperar su vencimiento y repetir | PostgreSQL entrega datos actuales y se crea entrada nueva |
| Miss concurrente | lanzar dos solicitudes simultáneas sin entrada vigente | ambas responden con datos actuales y contrato compatible; no se exige single-flight |
| Invalidación | consultar, ejecutar recálculo, compra o venta confirmados y consultar | no se usa la generación anterior; `tokensDisponibles` queda actualizado |
| Estrategia activa | consultar sin query, cambiarla mediante recálculo y repetir | refleja la estrategia vigente |
| Falla/entrada inválida | forzar error del store o snapshot inválido en test | respuesta normal desde PostgreSQL, sin 5xx nuevo |
| Deshabilitada | configurar TTL `0` o negativo | todas las consultas van a PostgreSQL, sin error de inicio |

### Configuración del TTL

| Valor | Resultado | Warning |
|---|---|---|
| Ausente, vacío o no numérico | TTL de 30.000 ms | `console.warn` |
| `0` o negativo | Bypass de cache | No hay warning de configuración inválida |
| Entero positivo | TTL configurado en milisegundos | No hay warning |

Los tests observan el warning con un spy de Jest sobre `console.warn`; no se agrega infraestructura de logging.

### Matriz de fallas

| Falla | Validación |
|---|---|
| Generación incrementada correctamente | Claves anteriores no producen hit y la nueva generación puede cachear |
| Generación no actualizable o desconocida | Todas las lecturas usan PostgreSQL hasta recuperar estado seguro |
| `clear` falla después del incremento | Se continúa con la nueva generación, se registra métrica y warning y no se sirven entradas antiguas |
| `get` falla, `set` falla o entrada es inválida/vencida | Fallback a PostgreSQL, sin error visible ni stale-while-revalidate |
| Invalidación antes del commit | No se incrementa la generación |

## 3. Contrato y observabilidad

- Comparar código, headers relevantes y body completo de cada escenario con la respuesta directa del repository.
- Consultar `/docs-json` y verificar que `GET /players/ranking` y su parámetro `estrategia` no cambiaron.
- Consultar `/metrics` con cache habilitada y verificar contadores efectivos de hit, miss, expiración, invalidación, entrada inválida, error, fallback y lecturas al repository. La cantidad de solicitudes se obtiene de `api_http_requests_total{route="/players/ranking"}`.
- Obtener p50/p95/p99 globales y p95 repetidas por `route="/players/ranking"`, y repetir exactamente el perfil de baseline —mismo dataset, duración, volumen, distribución, parámetros y orden o semilla— con cache habilitada. Separar métricas disponibles en baseline, sólo post-cache y comparables antes/después.

## 4. Criterio de salida

Aceptar sólo si se reutiliza exactamente el mismo perfil de carga, las lecturas repetitivas bajan al menos 30%, el p95 global no empeora, el p95 de repetidas mejora al menos 10% o tiene excepción aprobada, la compatibilidad del contrato es total y los escenarios de falla continúan resolviéndose desde PostgreSQL. Conservar los planes SQL, la semilla u orden y la comparación antes/después como evidencia.
