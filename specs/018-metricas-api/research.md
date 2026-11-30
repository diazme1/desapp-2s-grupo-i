# Research: Métricas técnicas de la API

## Integración del ciclo HTTP

**Decisión**: usar un middleware HTTP global registrado desde `configureApp()` y registrar en el evento `response.finish`. El middleware inicia el reloj, descarta `/metrics`, y al finalizar lee `response.statusCode` y la ruta normalizada.

**Fundamento**:

- `configureApp()` es el punto común entre producción y los helpers e2e.
- El middleware global corre antes de guards, pipes, interceptors y handlers, por lo que puede observar requests sin ruta.
- `finish` ocurre después de que `HttpExceptionFilter` escribe la respuesta; permite observar 404, 422 y 500 con el código final.
- `close` se usa para cerrar el ciclo de una conexión abortada sin registrar una request que no produjo una respuesta HTTP final.
- El interceptor global se descarta como punto único: puede observar errores del handler, pero no garantiza la captura de un 404 sin route handler y su `finalize` queda antes de la escritura final del filtro.

Referencia: [ciclo de vida HTTP de NestJS](https://docs.nestjs.com/faq/request-lifecycle) y [interceptors de NestJS](https://docs.nestjs.com/interceptors).

## Ruta normalizada y fallback

**Decisión**: para Express, usar únicamente metadata del router: `req.baseUrl` más `req.route.path`, tomados al recibir `finish`.

**Reglas**:

1. Excluir `/metrics` comparando `req.path` sin query params y aceptando `/metrics/`.
2. Combinar `baseUrl` y `route.path`, normalizar barras y conservar placeholders como `:id`.
3. No leer `req.url`, `req.originalUrl`, parámetros, headers, body ni query params para construir el label.
4. Si no existe `req.route`, si el path no es una plantilla string o si la combinación no es segura, usar `/unmatched`.

Esto produce `/players/:id` para cualquier UUID y `/unmatched` para un 404 sin route handler.

## Arquitectura

**Decisión**: módulo, provider singleton, controller y middleware; no interceptor ni wrapper Nest de terceros.

- `MetricsModule` exporta `MetricsService` y `MetricsMiddleware`.
- `MetricsService` posee el registry y las tres familias de métricas; no conoce controllers de negocio ni PostgreSQL.
- `MetricsController` expone únicamente `GET /metrics` y delega la serialización al service.
- `MetricsMiddleware` conecta el ciclo HTTP con el service y no modifica la respuesta.
- `configureApp()` obtiene el middleware desde el contenedor y lo registra con `app.use()` antes del filtro global y de `app.init()`, garantizando que también alcance 404 sin ruta.
- `AppModule` importa `MetricsModule`; `main.ts`, `health/` y `HttpExceptionFilter` no necesitan cambios funcionales.

El endpoint se mantiene sin JWT en el perfil local. La restricción productiva queda en la red o gateway, y el payload contiene solo agregados técnicos.

## Dependencia Prometheus

**Decisión**: agregar `@prometheus-io/client@0.16.0` fijado en `backend/package.json` y actualizar únicamente `backend/package-lock.json`.

**Fundamento**:

- Es el paquete oficial actual que reemplaza a `prom-client`; declara compatibilidad con Node `^22 || ^24 || >=26`, por lo que funciona con el engine `22.11.x` del proyecto.
- El lockfile actual resuelve NestJS 11.2.3, TypeScript 5.7.3, Jest 30.5.1, `ts-jest` 29.4.12 y Supertest 7.2.2; no requiere tipos adicionales.
- Ofrece `Counter`, `Histogram`, `Registry`, `registry.metrics()`, `registry.contentType` y `registry.resetMetrics()`.
- `prom-client@15.1.3` se descarta como primera opción porque la línea quedó reemplazada por el paquete oficial renombrado.
- Se descartan wrappers Nest, `express-prom-bundle`, OpenTelemetry y serialización manual por añadir alcance o quitar control sobre 404, labels y aislamiento.

Referencia: [package.json oficial](https://github.com/prometheus/client_js/blob/main/package.json), [README oficial](https://github.com/prometheus/client_js/) y [changelog del renombramiento](https://github.com/prometheus/client_js/blob/main/CHANGELOG.md).

## Registry y ciclo de vida

**Decisión**: crear un `new Registry()` por instancia de aplicación, registrar allí las métricas y no usar el registry global.

- No llamar a `collectDefaultMetrics`, `setDefaultLabels` ni habilitar exemplars.
- El registry vive mientras vive la API y se reinicia al reiniciar el proceso.
- Cada helper e2e crea una aplicación y registry nuevos.
- Los tests unitarios crean un service nuevo por test; si comparten una app, usan `resetMetrics()` y comparan deltas.
- No usar `register.clear()` global ni declarar métricas en el ámbito del módulo JavaScript.

Así se evitan colisiones al instanciar varias apps en Jest y se limita la exposición a las tres métricas de la feature.

## Métricas y buckets

| Métrica | Tipo | Labels | Buckets en segundos |
|---|---|---|---|
| `api_http_requests_total` | Counter | `method`, `route`, `status` | — |
| `api_http_request_errors_total` | Counter | `method`, `route`, `status`, `error_class` | — |
| `api_http_request_duration_seconds` | Histogram | `method`, `route`, `status` | `0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 30, 60, 120, 300, 600` |

Los valores serán método en mayúsculas, estado de tres dígitos, ruta plantilla o `/unmatched`, y `error_class` igual a `4xx` o `5xx`. Los nombres siguen `_total` para counters y `_seconds` para duración.

Referencia: [cliente oficial de Prometheus para Node.js](https://github.com/prometheus/client_js/) y [convenciones de nombres de Prometheus](https://prometheus.io/docs/practices/naming/).

## 5xx controlado y rendimiento

**Decisión**: probar el 5xx con un controller declarado solo en el módulo de testing del spec e2e. Su handler lanza `new Error()` y la app de prueba reutiliza `configureApp`, incluido `HttpExceptionFilter`; no se toca ningún controller productivo.

**SC-005** se valida fuera de la suite Jest con la API levantada y un comando Bash que realiza 100 consultas secuenciales después de un warm-up, calcula el p95 y falla si supera un segundo. La suite conserva pocas requests deterministas y no incorpora un benchmark de 100 iteraciones.

