# Quickstart: Validar auditoría HTTP

## Prerrequisitos

Desde la raíz del repositorio:

```bash
docker compose up -d postgres
cd backend
```

Los e2e existentes requieren `DATABASE_URL` apuntando al PostgreSQL de Docker, según
`backend/test/e2e/helpers/e2e-app.ts`.

## Validación unitaria

Ejecutar las pruebas nuevas del componente de auditoría y del filtro:

```bash
npm test -- --runInBand test/unit/common/audit test/unit/common/filters
```

Comprobar redacción anidada, JSON parseable, timestamp, ruta declarada, `correo`/`rol`, status,
duración, emisión única, relanzamiento de errores y preservación del response body del filtro.

## Validación e2e

```bash
npm run test:e2e -- --runInBand test/e2e/common/http-audit.spec.ts
```

El spec debe cubrir `/health`, `/auth/me` con JWT, `/auth/me` sin JWT, un error de
`/players/:id` y un registro con password. Para cada request, capturar `process.stdout.write`, parsear
la línea con `JSON.parse` y comprobar que existe exactamente un evento sin valores sensibles.
Comparar además los status y bodies recibidos con los contratos actuales.

## Logs del contenedor

Con la API levantada:

```bash
docker compose up --build api
docker compose logs -f api
```

Cada request auditada debe aparecer como una línea JSON independiente. No deben aparecer tablas,
archivos de auditoría ni conexiones a servicios externos por esta feature.

## Rendimiento

Ejecutar el benchmark nuevo con un endpoint liviano y dos variantes del mismo harness: baseline
sin interceptor y auditoría habilitada. Calentar ambas variantes, medir al menos 100 requests
con reloj monotónico y calcular p95. La diferencia debe ser `<= 5 ms`.

Si falla, reportar por separado p95 baseline, p95 auditado, diferencia, cantidad de requests y
ambiente; no relajar el límite ni cambiar los tests existentes.

## Verificación final

```bash
npm run build
npm run test:unit
npm run test:e2e
npm run test:architecture
```

La feature queda validada cuando compila, pasan las suites, cada request produce un único evento,
los datos sensibles no aparecen y las respuestas/errores existentes permanecen iguales.
