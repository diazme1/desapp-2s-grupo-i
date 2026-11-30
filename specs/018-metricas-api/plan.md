# Implementation Plan: Métricas técnicas de la API

**Branch**: `018-metricas-api` | **Date**: 2026-11-28 | **Spec**: [spec.md](./spec.md)

## Summary

Agregar un `MetricsModule` con registry Prometheus propio, provider de métricas, controller `GET /metrics` y middleware HTTP global registrado desde `configureApp()`. El middleware observará `response.finish`, usará metadata de Express para la ruta, aplicará `/unmatched` cuando no exista una ruta resuelta y excluirá `/metrics` de sus propias series.

Se agrega una integración local provisionada con Prometheus y Grafana; no se agregan persistencia dentro de la API, métricas de proceso, alertas ni tracing.

## Technical Context

| Área | Contexto real |
|---|---|
| Runtime | Node.js `22.11.x`, npm `>=10`, target ES2023 |
| Backend | TypeScript `5.7.3`, NestJS `11.2.3`, Express `5.2.1`, RxJS `7.8.2` |
| Documentación | `@nestjs/swagger` `11.4.7`, Swagger en `configureApp()` |
| Tests | Jest `30.5.1`, ts-jest `29.4.12`, Supertest `7.2.2`; unitarios en `backend/test/unit/` y e2e en `backend/test/e2e/` |
| Persistencia | PostgreSQL/TypeORM para la aplicación existente; métricas únicamente en memoria |
| Dependencia nueva | `@prometheus-io/client@0.16.0`, fijada exactamente |
| Alcance | Tres familias: requests, errores 4xx/5xx y duración; labels de baja cardinalidad |
| Observabilidad local | Prometheus `v2.55.1` y Grafana `11.2.0` provisionados por Docker Compose |

La versión `0.16.0` se selecciona por evidencia verificable al momento de este plan: el [package.json oficial](https://github.com/prometheus/client_js/blob/main/package.json) declara esa versión, engines `^22 || ^24 || >=26` y declaraciones TypeScript; el [changelog oficial](https://github.com/prometheus/client_js/blob/main/CHANGELOG.md) identifica `0.16.0` como release del 2026-08-24 y como renombramiento desde `prom-client`. La implementación debe fijar exactamente `0.16.0` en `backend/package.json` y en `backend/package-lock.json`, sin usar una versión flotante.

## Constitution Check

### Gate previo y posterior: PASS

| Regla | Decisión |
|---|---|
| Stack y arquitectura | Se mantiene NestJS/TypeScript. El controller delega al service; middleware y registry son infraestructura transversal, sin acceso a dominio, repositories ni adapters. |
| Validación y dominio | `/metrics` no recibe datos de negocio ni agrega DTOs, invariantes o persistencia. |
| Tests existentes | Solo se agregan suites nuevas; no se modifica ni elimina ningún test existente. No se crea `backend/test/integration/` ni script `test:integration`. |
| Tests de la feature | La Constitución actual exige tests unitarios y tests e2e con Supertest cuando hay HTTP. El plan cubre service, registry, normalización, ciclo HTTP y los escenarios requeridos. |
| Definición de terminado | Se mantienen build, unit, e2e, Swagger/OpenAPI, Postman, `backend/README.md` y validación Compose. |
| Seguridad y alcance | No hay Spring Boot, Actuator, Micrometer, persistencia dentro de la API, alertas, tracing ni métricas de proceso. El dashboard es local y técnico. |

## Diseño

### Componentes y wiring

- `backend/src/metrics/metrics.module.ts`: usa `@Module` para declarar `MetricsService`, `MetricsMiddleware` y `MetricsController`; incluye `MetricsMiddleware` en `providers` y lo exporta.
- `backend/src/metrics/metrics.service.ts`: crea el registry propio y las tres métricas; expone registro de observaciones y serialización Prometheus.
- `backend/src/metrics/metrics.middleware.ts`: es `@Injectable`, conecta los eventos de `Response` con el service y observa el estado final en `response.finish`.
- `backend/src/metrics/route-normalizer.ts`: función pura para obtener la plantilla de ruta o `/unmatched`.
- `backend/src/metrics/metrics.controller.ts`: expone `GET /metrics`, sin JWT ni body, y documenta la respuesta `text/plain` en Swagger.
- `backend/src/app.module.ts`: importa `MetricsModule`.
- `backend/src/configure-app.ts`: obtiene `const metricsMiddleware = app.get(MetricsMiddleware)` y registra `app.use(metricsMiddleware.use.bind(metricsMiddleware))` antes de `app.useGlobalFilters()` y antes de la llamada a `app.init()`.

No se prevén cambios en `main.ts` ni `health/`. `HttpExceptionFilter` se mantiene sin modificar y sigue produciendo las respuestas funcionales.

### Registry aislado

- Crear un `new Registry()` por instancia de aplicación.
- Registrar cada `Counter` y `Histogram` con `registers: [registry]`; si se usa registro manual, el resultado debe ser equivalente.
- No usar `prometheus.register`, `register.clear()` global, `collectDefaultMetrics`, `setDefaultLabels` ni exemplars.
- El service debe conservar una referencia al registry propio para exponer `registry.metrics()` y `registry.contentType`.
- Los tests unitarios crean un service/registry nuevo por caso o fixture. Los e2e crean una aplicación nueva o reinician únicamente el registry de esa app con `resetMetrics()`.
- Agregar una prueba que verifique que la creación y actualización de las métricas no registra `api_http_*` en el registry global y que sí aparecen en el registry propio.

### Ciclo de vida HTTP

1. El middleware inicia el reloj y, salvo `/metrics` o `/metrics/`, instala listeners `finish` y `close`.
2. Una guarda idempotente (`settled`/equivalente) permite registrar como máximo una vez.
3. `finish` es la ruta de observación autorizada: marca la request como resuelta, elimina ambos listeners, lee el `response.statusCode` final después del filtro existente, normaliza la ruta y registra counters e histograma.
4. `close` antes de `finish` marca el ciclo como cerrado, elimina listeners y no registra una observación porque no existe estado HTTP final confiable.
5. `close` después de `finish` es un no-op por la guarda; no duplica métricas.
6. La limpieza de listeners debe ocurrir en ambos caminos, incluso si la actualización falla; nunca quedan listeners instalados para esa request.
7. La actualización de métricas queda protegida por manejo de errores interno; si falla, la excepción se absorbe y la respuesta original conserva status, body y headers.

Este punto de integración permite observar 2xx, 404 sin route handler, 422 de `ValidationPipe` y 500 generado por `HttpExceptionFilter`.

### Cobertura global de endpoints

- Para verificar SC-001, el middleware se registra globalmente en `configureApp()` antes del pipeline HTTP; por eso alcanza todos los endpoints existentes y también las respuestas sin route handler.
- La verificación revisa el inventario actual de controllers bajo `backend/src/`, confirma el wiring global y deja la evidencia en el cierre de la tarea o PR.
- La suite e2e mantiene casos representativos 2xx, 404, 422, 500 y rutas parametrizadas en `backend/test/e2e/metrics/metrics.spec.ts`, junto con la suite e2e funcional existente.
- No se crea una prueba manual exhaustiva por endpoint ni una suite separada de integración.

### Ruta normalizada

- Para Express, combinar `req.baseUrl` y `req.route.path` al recibir `finish`.
- Conservar placeholders como `:id`; no leer `req.url`, `req.originalUrl`, query params, params, headers, body, tokens ni mensajes de error.
- Normalizar slash inicial y trailing slash.
- Si `req.route` no existe, el path no es string o la plantilla no es segura, usar `/unmatched`.
- Excluir `/metrics`, `/metrics/` y sus query params solo mediante `req.path`; no excluir `/metrics-extra`.

### Métricas

Implementar exactamente el contrato de [contracts/metrics.md](./contracts/metrics.md):

- `api_http_requests_total`: Counter con `method`, `route`, `status`.
- `api_http_request_errors_total`: Counter con `method`, `route`, `status`, `error_class` (`4xx` o `5xx`).
- `api_http_request_duration_seconds`: Histogram con `method`, `route`, `status` y los buckets definidos en el contrato.

La request `/metrics` no incrementa ninguna de las tres familias. No se exponen URLs completas, IDs, tokens, mensajes, headers sensibles, IPs ni datos de negocio.

### Seguridad y Compose

`/metrics` queda sin JWT en el perfil local y devuelve solo agregados técnicos. La protección productiva se delega al gateway o red privada. `docker-compose.yml` agrega Prometheus en `localhost:9090` y Grafana en `localhost:3001`; ambos son servicios de observabilidad local.

## Estrategia de tests

### Unitarios

Agregar únicamente bajo `backend/test/unit/metrics/`:

- `route-normalizer.spec.ts`: `/health`, `/players/:id`, query params ignorados, `/metrics/`, rutas no resueltas y `/unmatched`.
- `metrics-service.spec.ts`: tipos, nombres, labels, buckets, método en mayúsculas, status de tres dígitos, ausencia de errores para 2xx/3xx, clasificación 4xx/5xx, registry propio y ausencia de las métricas en el registry global.
- `metrics-middleware.spec.ts`: mocks de request/response para `finish`, `close` antes/después, limpieza de listeners, guardia idempotente y errores internos sin iniciar Nest.

### E2E con Supertest

Agregar `backend/test/e2e/metrics/metrics.spec.ts`, manteniendo el helper y la organización e2e existentes:

- `/metrics` responde 200, content type Prometheus y las tres familias.
- `/health` registra 200.
- Ruta inexistente registra 404 con `/unmatched`.
- Payload inválido registra 422.
- Una ruta parametrizada no expone UUID ni query params.
- Repetir `/metrics` no crea una serie para `route="/metrics"`.
- Una prueba usa al menos 20 UUIDs o IDs, query params, tokens y mensajes de error; ninguna de esas cadenas aparece en nombres, labels ni valores de las métricas HTTP.

Para el 500, crear exactamente `backend/test/e2e/metrics/metrics-error.fixture.ts` con un controller exclusivo del fixture:

- `@Controller('__metrics-test')` y `@Get('error')` ejecuta `throw new Error()`.
- El spec lo registra como `controllers: [MetricsErrorFixtureController]` en un `Test.createTestingModule` que importa `MetricsModule` y `HealthModule`.
- Luego crea la app, llama a `configureApp(app)` y `app.init()`. Así reutiliza el `HttpExceptionFilter` global real sin agregar el controller a `backend/src` ni modificar controllers productivos.
- Supertest verifica HTTP 500, el counter `status="500"`, `error_class="5xx"`, duración registrada y ausencia de cualquier mensaje sensible.

No se agrega `backend/test/integration/`, no se agrega `test:integration` y no se modifican tests existentes.

### Rendimiento SC-005

Mantener el criterio fuera de Jest: warm-up, 100 consultas secuenciales contra una API levantada por Compose, cálculo reproducible de p95 y umbral menor a un segundo. La suite no incorpora un loop de 100 requests.

## Cambios esperados

| Área | Cambio |
|---|---|
| Dependencia | `backend/package.json` fija `@prometheus-io/client: 0.16.0`; `backend/package-lock.json` registra exactamente esa versión e integridad. Los lockfiles raíz no cambian. |
| Código | Nuevos archivos en `backend/src/metrics/`; imports en `app.module.ts`; registro del middleware en `configure-app.ts`. |
| Tests | Nuevos unitarios y e2e descritos arriba; ningún test existente se edita o elimina. |
| Swagger/OpenAPI | Decorators del controller para documentar `GET /metrics` como `text/plain`; verificar `/docs-json` desde la nueva suite de métricas, sin modificar el test existente. |
| Postman | Agregar `GET {{baseUrl}}/metrics` a `docs/postman/football-player-market.postman_collection.json` con checks de 200, content type y familias. |
| README | Agregar solo la consulta local, el formato, la exclusión de `/metrics` y la delegación de protección productiva a red/gateway en `backend/README.md`; no modificar el README raíz. |
| Prometheus/Grafana | Agregar configuración de scraping, datasource provisionado y dashboard HTTP bajo `monitoring/`; documentar el acceso local en `backend/README.md` y `quickstart.md`. |
| Compose | Sin cambios funcionales ni servicios nuevos. |

## Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| Doble registro por eventos `finish`/`close` | Guarda idempotente y limpieza explícita de ambos listeners. |
| Estado leído antes del filtro | Leer `statusCode` exclusivamente en `finish`. |
| Alta cardinalidad | Usar metadata de Express y `/unmatched`; nunca URL raw. |
| Contaminación entre tests | Registry por app y prueba explícita contra el registry global. |
| Instrumentación rompe una respuesta | Capturar errores internos y no relanzarlos al pipeline HTTP. |
| Acceso productivo no restringido | Documentar y delegar el control al gateway o red privada. |

## Quickstart

Usar únicamente [quickstart.md](./quickstart.md) como guía operativa; no duplicar allí el contrato ni el diseño. Debe cubrir `npm run build`, `npm run test:unit`, `npm run test:e2e` con PostgreSQL de Compose, `curl /metrics`, el smoke de SC-005 y el acceso al dashboard local.

## Project Structure

```text
backend/src/metrics/
├── metrics.module.ts
├── metrics.controller.ts
├── metrics.service.ts
├── metrics.middleware.ts
└── route-normalizer.ts

backend/test/unit/metrics/
├── metrics-middleware.spec.ts
├── metrics-service.spec.ts
└── route-normalizer.spec.ts

backend/test/e2e/metrics/
├── metrics.spec.ts
└── metrics-error.fixture.ts

monitoring/
├── prometheus/prometheus.yml
└── grafana/
    ├── dashboards/api-http.json
    └── provisioning/
        ├── dashboards/default.yml
        └── datasources/prometheus.yml

specs/018-metricas-api/
├── plan.md
├── research.md
├── data-model.md
├── contracts/metrics.md
└── quickstart.md
```

No se crea `backend/test/integration/` ni una suite separada de tests de integración.

## Constitution Check posterior al diseño

PASS: la estrategia de tests unitarios y e2e con Supertest cumple la constitución actual y cubre los casos requeridos. No se crea `backend/test/integration/` ni `test:integration`, no se modifican tests existentes y el plan está listo para generar `tasks.md`.
