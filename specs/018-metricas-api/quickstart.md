# Quickstart de validación

## Prerrequisitos

- Node.js `22.11.x` y npm `>=10`.
- Docker Desktop con Docker Compose para e2e y validación integrada.

## Verificaciones automatizadas

Desde `backend/`:

```bash
npm ci
npm run build
npm run test:unit
DATABASE_URL=postgres://postgres:postgres@localhost:5433/football_market npm run test:e2e
```

`test:e2e` conserva el helper actual y usa el PostgreSQL publicado por Compose. Las pruebas de métricas sin persistencia pueden ejecutarse con un módulo de testing mínimo; no agregan un endpoint productivo.

## Validación con Docker Compose

Desde la raíz:

```bash
docker compose up --build -d postgres api
curl -fsS http://localhost:3000/health
curl -i http://localhost:3000/metrics
```

La respuesta de `/metrics` debe ser HTTP 200, tener `Content-Type` Prometheus y contener `# TYPE` para las tres familias.

Generar requests de prueba y revisar el output:

```bash
curl -fsS http://localhost:3000/health >/dev/null
curl -sS -o /dev/null http://localhost:3000/ruta-inexistente
curl -sS -o /dev/null -X POST http://localhost:3000/auth/register -H 'content-type: application/json' -d '{}'
curl -sS http://localhost:3000/metrics | rg 'api_http_(requests_total|request_errors_total|request_duration_seconds)'
```

La prueba de 5xx controlado se ejecuta en Jest mediante un controller exclusivo del fixture de testing; no se agrega una ruta funcional al backend.

## Dashboard local opcional

Para consultar las métricas en Grafana:

```bash
docker compose up --build -d postgres api prometheus grafana
```

- Grafana: <http://localhost:3001>, usuario `admin`, contraseña `admin` por defecto.
- Prometheus: <http://localhost:9090>.
- Dashboard provisionado: `API / Football Player Market - API HTTP`.

El password local puede cambiarse con `GRAFANA_ADMIN_PASSWORD`. Prometheus scrapea `api:3000/metrics`
por la red interna de Compose; no se agregan credenciales al endpoint de métricas.

## Validación reproducible de SC-005

Con la API ya iniciada y después de una consulta de warm-up:

```bash
tmp_file=$(mktemp)
seq 1 100 | xargs -I{} curl -fsS -o /dev/null -w '%{time_total}\n' http://localhost:3000/metrics > "$tmp_file"
p95=$(sort -n "$tmp_file" | awk 'NR == 95 { print }')
rm -f "$tmp_file"
awk -v p95="$p95" 'BEGIN { if (p95 >= 1) exit 1; print "p95=" p95 "s" }'
```

El comando queda fuera de la suite Jest para evitar una prueba lenta y sensible a la carga del host. `p95 < 1` equivale a al menos 95 de 100 respuestas por debajo de un segundo.

## Limpieza

```bash
docker compose down
```

