# Data Model: Monitoreo y métricas funcionales de la API

No se agregan tablas ni se modifica el estado del mercado. Las respuestas se derivan de datos existentes.

## ReadinessStatus

- `status`: `ready` cuando PostgreSQL permite una consulta mínima.
- En indisponibilidad, la respuesta HTTP usa el error controlado del filtro global.

## ApplicationInfo

- `name`: `Football Player Market API`.
- `version`: `1.0.0`, consistente con la versión declarada en Swagger.

## FunctionalMarketMetrics

- `estrategiaActiva`: nombre de la estrategia de la corrida activa, o `null`.
- `jugadoresCotizados`: cantidad de la corrida activa, o `0` sin corrida.
- `ultimaActualizacion`: timestamp de activación de la corrida activa en ISO 8601, o `null`.
- `tokensDisponibles`: cantidad total de filas de tokens cuyo propietario actual tiene rol `superadmin`.
- `operacionesRealizadas`: cantidad total de filas de `transacciones_mercado` (compras y ventas).

## Invariants

- Los contadores son enteros no negativos.
- Si no existe corrida activa, `estrategiaActiva` y `ultimaActualizacion` son `null`, y `jugadoresCotizados` es `0`.
- La respuesta funcional no contiene datos o IDs de usuarios.
- La respuesta representa una lectura de solo lectura de un único snapshot de la base de datos.
