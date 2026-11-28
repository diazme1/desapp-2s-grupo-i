# Quickstart: Monitoreo y métricas funcionales

## Prerrequisitos

- Backend levantado en `http://localhost:3000`.
- PostgreSQL disponible para readiness y métricas.

## Consultar los endpoints

Desde PowerShell:

```powershell
Invoke-RestMethod http://localhost:3000/health
Invoke-RestMethod http://localhost:3000/health/readiness
Invoke-RestMethod http://localhost:3000/info
Invoke-RestMethod http://localhost:3000/monitoring/metrics
```

`/health` devuelve `{status: "ok"}` aunque PostgreSQL esté desconectado, siempre que el proceso siga vivo. Readiness devuelve `ready` si la base de datos responde. `/info` devuelve nombre y versión API. Las métricas devuelven los cinco valores funcionales documentados en [contracts/monitoring-api.md](contracts/monitoring-api.md).

La colección Postman actualizada está en `docs/postman/app-base.postman_collection.json`; Swagger se sirve en `http://localhost:3000/docs`.

## Respuestas esperadas

- `GET /health`: HTTP 200 y `{ "status": "ok" }`, sin depender de PostgreSQL.
- `GET /health/readiness`: HTTP 200 y `{ "status": "ready" }`; HTTP 503 si no se puede consultar PostgreSQL.
- `GET /info`: HTTP 200 con el nombre y versión públicos de la API.
- `GET /monitoring/metrics`: HTTP 200 con cinco agregados; ante un error de lectura devuelve HTTP 503 sin datos parciales.

## Validación de compilación

Desde `backend`, ejecutar `npm run build` para compilar el backend y verificar los módulos y DTOs nuevos.

Resultado registrado el 2026-11-28: `npm run build` finalizó correctamente. Las rutas requieren una instancia de PostgreSQL disponible para validar sus respuestas funcionales.
