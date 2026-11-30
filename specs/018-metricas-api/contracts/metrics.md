# Contrato HTTP: `GET /metrics`

## Request

```http
GET /metrics HTTP/1.1
Host: localhost:3000
```

- No requiere JWT ni body.
- La protección fuera del entorno local se delega a la red o gateway.
- La request a `/metrics` no se incluye en las métricas que expone.

## Response `200`

`Content-Type` debe indicar el formato Prometheus de texto, por ejemplo:

```text
text/plain; version=0.0.4; charset=utf-8
```

El body debe declarar estas familias:

| Nombre | Tipo | Labels |
|---|---|---|
| `api_http_requests_total` | `counter` | `method`, `route`, `status` |
| `api_http_request_errors_total` | `counter` | `method`, `route`, `status`, `error_class` |
| `api_http_request_duration_seconds` | `histogram` | `method`, `route`, `status` |

El histograma incluye sus series estándar `_bucket`, `_sum` y `_count`, con buckets en segundos: `0.005`, `0.01`, `0.025`, `0.05`, `0.1`, `0.25`, `0.5`, `1`, `2.5`, `5`, `10`, `30`, `60`, `120`, `300`, `600`.

## Valores de labels

- `method`: `GET`, `POST`, etc.
- `status`: `200`, `404`, `422`, `500`, etc.
- `error_class`: solo `4xx` o `5xx`.
- `route`: plantilla Nest/Express, por ejemplo `/players/:id`.
- Ruta no resuelta: `/unmatched`.

No se exponen query params, UUID, IDs, tokens, correos, URLs completas, headers, bodies, IPs, mensajes de error ni datos de negocio.

