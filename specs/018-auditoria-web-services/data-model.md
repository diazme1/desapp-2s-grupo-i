# Data Model: Evento de auditoría HTTP

## Persistencia

No existe entidad de PostgreSQL ni migración. El evento vive solo durante la emisión a stdout;
la auditoría transaccional del mercado es un concepto distinto y queda fuera de esta feature.

## Evento JSON

```json
{
  "timestamp": "2026-11-30T15:04:05.123Z",
  "user": { "email": "user@example.com", "role": "usuario" },
  "route": "/players/:id",
  "method": "GET",
  "pathParams": { "id": "player-1" },
  "query": { "page": 1 },
  "body": {},
  "statusCode": 200,
  "durationMs": 2.41
}
```

Para un body completamente confidencial, el evento conserva el campo con esta forma:

```json
{ "body": "[REDACTED]" }
```

### Campos

| Campo | Regla |
|---|---|
| `timestamp` | `Date.toISOString()`, siempre UTC y ISO-8601. |
| `user` | `{ email: correo, role: rol }` desde `request.user`, o `"anonymous"` si no hay email verificado. Nunca incluye `sub`. |
| `route` | Patrón declarado de Express; `UNMATCHED_ROUTE` para requests sin ruta seleccionada, incluidos los 404. |
| `method` | Método HTTP de la request. |
| `pathParams`, `query`, `body` | Solo cuando aplican, después de redacción recursiva; un body completamente confidencial vale `[REDACTED]`. |
| `statusCode` | Status de la response en éxito; status de la excepción o 500 en error. |
| `durationMs` | Duración total desde el middleware global previo a guards; interceptor y filtro reutilizan ese inicio y calculan con reloj monotónico. |

El objeto no contiene response body, URL completa, JWT, password, API key, cookie ni header
sensible. Los campos opcionales ausentes no se rellenan con valores ficticios.

## Estado interno de unicidad

La request mantiene estado fuera del evento: una marca privada compartida entre el interceptor
y el filtro. Si está marcada, no se vuelve a emitir. Ese estado no se serializa ni se persiste.

## Redacción

La redacción recorre objetos y arrays anidados y compara nombres de clave sin distinguir
mayúsculas y minúsculas. Incluye como mínimo `password`, `token`, `jwt`, `secret`, `apiKey`,
`authorization`, `cookie`, `accessToken` y `refreshToken`. En campos anidados reemplaza
únicamente el valor sensible por `[REDACTED]`; cuando todo el body es confidencial, reemplaza
el body completo por el string `[REDACTED]`.
