# Feature Specification: Métricas técnicas de la API

**Feature Branch**: `018-metricas-api`

**Created**: 2026-11-28

**Status**: Draft

**Input**: Incorporar observabilidad técnica básica, exponer `GET /metrics` en formato compatible con Prometheus y habilitar una integración local con Prometheus y Grafana, sin cambiar el comportamiento funcional de la API.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Consultar métricas para scraping (Priority: P1)

Como responsable de operación, quiero consultar un endpoint de métricas para conocer el volumen, los errores y la duración de las requests de la API.

**Why this priority**: Sin una exposición estable de métricas no se puede observar la salud técnica de la API ni validar un scraping local.

**Independent Test**: Levantar el backend, ejecutar `GET /metrics` y verificar el estado HTTP, el contenido Prometheus y las tres familias de métricas requeridas.

**Acceptance Scenarios**:

1. **Given** la API iniciada, **When** se consulta `GET /metrics`, **Then** responde HTTP `200` con contenido de texto en formato Prometheus.
2. **Given** la API recién iniciada, **When** se consulta `GET /metrics` antes de ejecutar requests de negocio, **Then** el documento declara las familias de requests, errores y duración aunque todavía no existan observaciones.
3. **Given** un scraping repetido, **When** se consulta `GET /metrics`, **Then** la respuesta no modifica datos de negocio ni genera una observación adicional de la propia ruta `/metrics`.

### User Story 2 - Analizar errores y latencia por ruta (Priority: P1)

Como integrante del equipo, quiero distinguir requests exitosas, errores 4xx y errores 5xx, junto con su duración, para localizar problemas sin inspeccionar datos sensibles.

**Why this priority**: La diferenciación por resultado y ruta permite detectar regresiones y fallas del backend con información operacional de baja cardinalidad.

**Independent Test**: Ejecutar una request exitosa, una 404, una 422 y una respuesta 5xx controlada; volver a consultar las métricas y comparar los contadores y observaciones.

**Acceptance Scenarios**:

1. **Given** una request exitosa a `GET /health`, **When** finaliza, **Then** aumenta el contador total con método `GET`, ruta `/health` y código `200`, y se registra su duración.
2. **Given** una request a una ruta inexistente, **When** finaliza con 404, **Then** aumenta el contador total y el contador de errores 4xx con ruta fija de ruta no encontrada, sin usar el path recibido como label.
3. **Given** una request inválida o una excepción no controlada, **When** el filtro HTTP produce una respuesta 422 o 500, **Then** la request queda contabilizada con su código final y su duración.
4. **Given** requests con distintos parámetros, identificadores, tokens o mensajes de error, **When** se consulta `/metrics`, **Then** esos valores no aparecen en nombres, labels ni valores de las métricas de requests.

### User Story 3 - Validar la observabilidad en el entorno local (Priority: P2)

Como desarrollador, quiero verificar las métricas con las convenciones de testing y un dashboard local provisionado, para comprobar la observabilidad desde Grafana.

**Why this priority**: La validación local reduce el riesgo de integrar instrumentación que rompa el arranque o los endpoints existentes.

**Independent Test**: Ejecutar las pruebas del backend y levantar API, Prometheus y Grafana con Docker Compose; verificar el scraping y el dashboard provisionado.

**Acceptance Scenarios**:

1. **Given** el entorno local documentado, **When** se levanta la API con la configuración existente y se consulta `/metrics`, **Then** el endpoint queda disponible sin modificar los pasos de uso de `/health` ni de los endpoints actuales.
2. **Given** el conjunto de tests del backend, **When** se ejecutan las pruebas nuevas y existentes, **Then** se mantienen las convenciones actuales de Jest, Supertest y tests e2e sin modificar ni eliminar tests existentes.
3. **Given** el Compose de observabilidad iniciado, **When** se abre Grafana, **Then** el datasource Prometheus y el dashboard de métricas HTTP están disponibles sin configuración manual.

### Edge Cases

- La ruta inexistente debe usar un label fijo, por ejemplo `/unmatched`, y nunca el path completo recibido.
- Las rutas parametrizadas deben conservar su plantilla declarada, por ejemplo `/players/:id`, aunque se consulten con muchos UUID distintos.
- Los query params no deben formar parte del label `route`.
- Los códigos 4xx y 5xx deben clasificarse por el estado final, incluso cuando la respuesta proviene de `HttpExceptionFilter` o de una excepción no controlada.
- Una conexión cerrada antes de producir una respuesta final no debe romper la instrumentación ni dejar timers o listeners que afecten requests posteriores.
- La consulta de `/metrics` debe seguir funcionando aunque todavía no se hayan observado requests de negocio.
- La instrumentación no debe introducir una dependencia de PostgreSQL, proveedores externos, usuarios autenticados ni estado persistente.
- Una falla de la instrumentación no debe cambiar el código, el cuerpo ni el estado de los endpoints existentes.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: La API MUST exponer `GET /metrics` con contenido compatible con el formato de texto de Prometheus y un `Content-Type` de texto que indique la exposición Prometheus.
- **FR-002**: La exposición MUST declarar una métrica de contador `api_http_requests_total` para el total de requests HTTP finalizadas, con labels `method`, `route` y `status`.
- **FR-003**: La exposición MUST declarar una métrica de contador `api_http_request_errors_total` para respuestas de error, con una clasificación explícita `error_class` cuyos valores sean `4xx` o `5xx`, además de `method`, `route` y `status`.
- **FR-004**: La exposición MUST declarar una métrica `api_http_request_duration_seconds` de tipo histograma, con labels `method`, `route` y `status`, y unidad de segundos.
- **FR-005**: Cada request HTTP finalizada de la API, incluyendo `GET /health`, respuestas 4xx y respuestas 5xx, MUST incrementar el contador total y registrar una observación de duración, excepto la propia request a `/metrics`.
- **FR-006**: Toda respuesta con estado entre 400 y 499 MUST incrementar el contador de errores con `error_class=4xx`; toda respuesta entre 500 y 599 MUST incrementarlo con `error_class=5xx`; otros estados no deben contarse como error.
- **FR-007**: El label `method` MUST usar el método HTTP en mayúsculas y el label `status` MUST usar exactamente el código HTTP final de tres dígitos.
- **FR-008**: El label `route` MUST usar la plantilla de ruta normalizada, sin query params, fragmentos, UUID, IDs, correos, tokens ni otros valores variables. Las rutas no resueltas MUST usar un valor fijo como `/unmatched`.
- **FR-009**: La medición MUST finalizar con el resultado HTTP final aun cuando el procesamiento termine mediante una excepción controlada o no controlada y el filtro global genere la respuesta.
- **FR-010**: `/metrics` MUST ser un endpoint operativo sin autenticación de usuario final en el perfil local, y su respuesta MUST contener únicamente métricas agregadas y datos técnicos no sensibles. La exposición fuera de una red de confianza MUST quedar restringida por la infraestructura de despliegue; no se incorporará un flujo de usuario, JWT ni información de identidad para el scraping.
- **FR-011**: La instrumentación MUST no incluir en nombres, labels, valores o mensajes expuestos URLs completas, query params, IDs de usuarios, tokens, cuerpos de requests, mensajes de error, headers sensibles, IPs ni datos de negocio.
- **FR-012**: La incorporación MUST preservar el comportamiento funcional, los códigos, cuerpos y requisitos de autenticación de los endpoints existentes, salvo el nuevo endpoint `/metrics`.
- **FR-013**: La feature MUST poder validarse con Docker Compose mediante una consulta HTTP documentada y una integración local de Prometheus/Grafana. Prometheus MUST scrapear `api:3000/metrics` y Grafana MUST recibir un datasource y un dashboard provisionados; no se agrega persistencia dentro de la API.
- **FR-014**: Las pruebas MUST verificar el contrato de `/metrics`, la presencia de las tres familias, el incremento de contadores y la observación de duración después de requests exitosas, 4xx y 5xx.
- **FR-015**: Las pruebas MUST verificar la normalización de rutas, la ausencia de labels de alta cardinalidad y la captura de errores producidos por excepciones, manteniendo las convenciones actuales del backend y sin modificar ni eliminar tests existentes.

### Key Entities

- **Muestra de request HTTP**: Observación efímera compuesta por método, ruta normalizada, estado final y duración.
- **Familia de métrica**: Serie agregada de requests, errores o duración expuesta para scraping.
- **Política de normalización de ruta**: Regla que transforma una request en una plantilla de ruta de baja cardinalidad o en un fallback fijo.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: El middleware global registrado en `configureApp()` antes del pipeline HTTP debe cubrir todas las requests finalizadas de los endpoints existentes, excepto `/metrics`, con método, ruta normalizada y estado final. La evidencia combina la revisión del inventario de controllers bajo `backend/src/`, la verificación del wiring global y pruebas e2e representativas de 2xx, 404, 422, 500 y rutas parametrizadas.
- **SC-002**: Después de ejecutar al menos una request 2xx, una 4xx y una 5xx, los contadores reflejan cada clase de resultado sin mezclar 4xx con 5xx.
- **SC-003**: El 100% de las requests verificadas en pruebas deja al menos una observación en el histograma de duración y puede distinguirse por ruta, método y estado.
- **SC-004**: En una prueba con al menos 20 valores variables entre UUIDs o IDs, query params, tokens y mensajes de error, ninguna de esas cadenas aparece en nombres, labels ni valores de las métricas HTTP.
- **SC-005**: `GET /metrics` responde correctamente en el entorno local documentado en menos de 1 segundo en al menos 95 de 100 consultas consecutivas, sin cambios manuales en el código.
- **SC-006**: El 100% de los tests existentes del backend que cubren endpoints funcionales conserva sus resultados luego de incorporar la instrumentación.
- **SC-007**: Un integrante del equipo puede verificar el endpoint y las métricas requeridas siguiendo una única instrucción documentada de ejecución local o Docker Compose.

## Assumptions

- Las métricas son estado en memoria del proceso y se reinician al reiniciar la API; no se agrega persistencia histórica.
- Prometheus es el scraper local previsto y Grafana consume sus series mediante un datasource provisionado.
- El filtro HTTP global existente continúa siendo la fuente del estado y cuerpo de las respuestas de excepción; la instrumentación debe observar ese resultado sin reemplazarlo.
- El stack existente del backend se conserva: NestJS, TypeScript y Node.js. La implementación podrá usar `prom-client` o una alternativa compatible, pero no Spring Boot, Actuator ni Micrometer.
- La referencia conceptual es [Monitor a Spring Boot App Using Prometheus](https://www.baeldung.com/spring-boot-prometheus); se adopta únicamente el contrato de exposición y scraping, no sus componentes de Java.
- El endpoint no requiere datos de usuario, autenticación JWT ni acceso a PostgreSQL para responder.

## Dependencias y límites de alcance

- Debe respetarse el bootstrap actual (`main.ts`, `configure-app.ts`), el módulo raíz, el filtro HTTP global, el endpoint `/health`, la validación de configuración y las convenciones de tests del backend.
- La configuración de Docker Compose debe permitir validar el scraping y el dashboard local; no se incorporarán alertas, tracing, logs estructurados ni métricas de negocio.
- Quedan fuera de alcance la persistencia de métricas, agregaciones por usuario o jugador, métricas de base de datos, métricas de proveedores externos y cambios funcionales en controllers existentes.
- La política de acceso de producción se delega a la red o gateway de despliegue; esta feature no crea un sistema general de autorización para `/metrics`.

## Cambios esperados (sin implementar)

| Área | Cambio posible a evaluar en planificación |
|---|---|
| Código | Agregar el componente o módulo de métricas, integrarlo al bootstrap y coordinarlo con el cierre de la respuesta y el filtro HTTP existente. |
| Configuración | Evaluar solo los valores mínimos necesarios para el endpoint y documentar cualquier variable nueva; no alterar las variables de negocio actuales. |
| Tests | Agregar tests unitarios para normalización/clasificación y tests e2e con Supertest para `/metrics`, requests exitosas, 4xx, 5xx, excepciones y ausencia de labels sensibles. |
| Docker Compose | Agregar Prometheus y Grafana con configuración provisionada, sin modificar los servicios funcionales existentes. |
| Documentación | Actualizar únicamente `backend/README.md` con la consulta de `/metrics`, su política de seguridad y las limitaciones de la exposición; no modificar ni duplicar esta documentación en el README raíz. |
| Postman/OpenAPI | Actualizar `docs/postman/football-player-market.postman_collection.json` y Swagger/OpenAPI para documentar `GET /metrics` sin exponer secretos ni convertir la métrica en una API de negocio. |
