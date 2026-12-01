# Research: Monitoreo y métricas funcionales de la API

## Decisión: conservar la ruta health y agregar readiness separado

`GET /health` hoy responde `{ "status": "ok" }` sin consultar PostgreSQL. Se conserva como liveness para que siga indicando que el proceso responde. `GET /health/readiness` comprueba con una consulta mínima que PostgreSQL acepta lecturas. Una caída de esta dependencia devuelve HTTP 503 mediante el filtro HTTP existente, sin incluir excepciones o URLs de conexión en el body.

La API ya configura un filtro global que convierte los errores de servicio en `{ "statusCode": 503, "message": "..." }`. Los contratos de readiness y métricas respetan esa forma.

## Decisión: separar métricas funcionales de Prometheus

La ruta funcional será `GET /monitoring/metrics` y devolverá JSON con estrategia activa, jugadores cotizados, última actualización, tokens disponibles y operaciones realizadas. La ruta técnica `/metrics` queda libre para la exportación Prometheus que pertenece a otra feature.

## Decisión: una lectura agregada para las métricas

`RankingCotizacionesService.listar()` consulta y devuelve todos los jugadores ordenados. El resumen funcional no lo reutiliza: el número de jugadores cotizados y la fecha provienen de la corrida activa; una consulta agregada cuenta tokens cuyo propietario tiene rol `superadmin` y filas de `transacciones_mercado`.

La migración crea una fila singleton con `id = 1` en `recalculo_cotizacion_activo`. La consulta igualmente debe tolerar una fila ausente y devolver los contadores independientes de la corrida.

## Decisión: mantener la arquitectura del backend

La readiness se implementa con un adapter de infraestructura inyectado por el módulo de salud. El resumen usa un port `MonitoringMetricsRepository` y una implementación TypeORM de solo lectura. No se inyecta DataSource en controllers o Services ni se importan entities de otros módulos.

## Fuentes actuales y definiciones

- `recalculo_cotizacion_activo` guarda estrategia, id de corrida y timestamp de activación.
- `recalculos_cotizacion.jugadores_cotizados` contiene los jugadores cotizados en esa corrida.
- `tokens` y `usuarios.rol = 'superadmin'` definen tokens todavía disponibles, igual que el ranking actual.
- `transacciones_mercado` contiene operaciones persistidas de compra y venta; una fila equivale a una operación.
- La versión pública de la API está configurada como `1.0.0` en Swagger; `/info` devuelve esa versión y el nombre del servicio, no secretos ni variables de configuración.

## Decisión: pruebas de persistencia con PostgreSQL real

La consulta agregada se valida en pruebas end to end con el mecanismo Testcontainers existente. Unit tests cubren las respuestas de los Services ante estado normal, ausencia de corrida y errores del repository.
