# Contrato de API: Monitoreo

Todos los endpoints son públicos y de solo lectura.

## `GET /health`

Se conserva sin cambios.

```json
{ "status": "ok" }
```

HTTP 200.

## `GET /health/readiness`

Con PostgreSQL disponible:

```json
{ "status": "ready" }
```

HTTP 200. Cuando no se puede consultar PostgreSQL:

```json
{
  "statusCode": 503,
  "message": "La base de datos no está disponible."
}
```

## `GET /info`

```json
{
  "name": "Football Player Market API",
  "version": "1.0.0"
}
```

HTTP 200. No informa variables de entorno, credenciales o configuración privada.

## `GET /monitoring/metrics`

```json
{
  "estrategiaActiva": "ataque_decisivo",
  "jugadoresCotizados": 32,
  "ultimaActualizacion": "2026-11-28T15:30:00.000Z",
  "tokensDisponibles": 120,
  "operacionesRealizadas": 47
}
```

Sin corrida activa, `estrategiaActiva` y `ultimaActualizacion` son `null`, y `jugadoresCotizados` es `0`. `tokensDisponibles` y `operacionesRealizadas` se informan independientemente de la corrida.

HTTP 503 si PostgreSQL no puede completar la lectura:

```json
{
  "statusCode": 503,
  "message": "Las métricas del mercado no están disponibles."
}
```

La ruta técnica `/metrics` para Prometheus no forma parte de este contrato.
