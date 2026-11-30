# Modelo de datos: Métricas técnicas

No se agregan tablas ni persistencia. El modelo vive en memoria por proceso.

## Componentes

| Componente | Datos | Ciclo de vida |
|---|---|---|
| `MetricsRegistry` | Tres familias Prometheus y sus definiciones de labels/buckets | Una instancia por aplicación; se reinicia con el proceso |
| `HttpRequestObservation` | `method`, `route`, `status`, `errorClass` opcional y `durationSeconds` | Se crea al cerrar una respuesta y se consume inmediatamente |
| `NormalizedRoute` | Plantilla de ruta segura o `/unmatched` | Derivada de metadata Express; nunca contiene valores de la URL |

## Reglas de validación

- `method`: método HTTP en mayúsculas.
- `route`: `req.baseUrl + req.route.path`, normalizado; fallback fijo `/unmatched`.
- `status`: código final de tres dígitos desde `response.statusCode`.
- `errorClass`: `4xx` para 400–499, `5xx` para 500–599; ausente para otros estados.
- `durationSeconds`: número no negativo medido desde entrada hasta `finish`.
- `/metrics`: no crea `HttpRequestObservation`.
- Conexión cerrada antes de `finish`: se limpia el ciclo y no se registra una observación sin estado final.

## Métricas derivadas

| Familia | Registro |
|---|---|
| `api_http_requests_total` | Incremento único por observación |
| `api_http_request_errors_total` | Incremento único adicional cuando existe `errorClass` |
| `api_http_request_duration_seconds` | Una observación por request finalizada |

