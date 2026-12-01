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

Resultados registrados:

- 2026-11-28: `npm run build` finalizó correctamente.
- 2026-11-30: 76 suites unitarias y 330 tests pasaron. La cobertura de líneas de todo el backend fue 82.71%. En las fuentes nuevas o modificadas de esta feature, la ejecución focalizada alcanzó 99.14% de líneas y 82.05% de condiciones de rama (94.84% combinado estimado para cobertura de código nuevo).

Las pruebas end to end de estas rutas siguen pendientes; requieren PostgreSQL disponible.
