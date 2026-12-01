# Feature Specification: Auditoría de Web Services

**Feature Branch**: `018-auditoria-web-services`

**Created**: 2026-11-30

**Status**: Draft

**Input**: User description: Auditoría transversal y segura de requests REST del backend mediante eventos JSON en stdout.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Inspeccionar requests REST auditadas (Priority: P1)

Como responsable operativo del backend, quiero visualizar en los logs del contenedor un
evento JSON por cada request REST para conocer qué operación se ejecutó, quién la realizó,
con qué resultado y cuánto demoró.

**Why this priority**: La trazabilidad de las requests es el valor principal de la
funcionalidad y debe estar disponible sin consultar otra aplicación o base de datos.

**Independent Test**: Ejecutar requests públicas y autenticadas, exitosas y fallidas, y
verificar que cada una produzca un único evento JSON completo en stdout.

**Acceptance Scenarios**:

1. **Given** un endpoint REST público, **When** recibe una request exitosa, **Then** se
   emite un único evento con usuario anónimo, ruta declarada, método, parámetros aplicables,
   estado HTTP y duración.
2. **Given** un endpoint REST protegido con JWT, **When** la request es exitosa, **Then**
   el evento incluye el email y rol del usuario autenticado, sin exponer su identificador interno.
3. **Given** un endpoint REST que finaliza con un error, **When** se construye la respuesta
   de error, **Then** se emite un único evento con el estado HTTP final y la misma respuesta
   y manejo de errores que existirían sin auditoría.

---

### User Story 2 - Proteger la información sensible (Priority: P1)

Como responsable de seguridad, quiero que los eventos de auditoría omitan o redacten los
datos sensibles para poder inspeccionar los logs sin exponer credenciales ni secretos.

**Why this priority**: Un log útil no debe convertirse en una fuente de filtración de
credenciales, tokens o información confidencial.

**Independent Test**: Enviar requests con contraseñas, JWT, API keys, secretos y headers
sensibles, y comprobar que sus valores originales no aparezcan en el evento serializado.

**Acceptance Scenarios**:

1. **Given** un body, query o parámetro con un campo sensible, **When** se emite el evento,
   **Then** el valor se reemplaza por una marca de redacción y los campos no sensibles se
   conservan cuando sea seguro hacerlo.
2. **Given** una request con credenciales o headers sensibles, **When** se serializan los
   datos de auditoría, **Then** esos valores no aparecen en stdout.
3. **Given** una request cuyo body completo es confidencial, **When** se emite el evento,
   **Then** no se registra el body original.

---

### User Story 3 - Mantener el comportamiento actual del backend (Priority: P2)

Como equipo de desarrollo, quiero que la auditoría sea transversal y transparente para que
los endpoints conserven su comportamiento, no incorporen persistencia adicional y puedan
probarse junto con el backend existente.

**Why this priority**: La trazabilidad no debe introducir cambios funcionales, nuevas
dependencias operativas ni una migración de datos.

**Independent Test**: Ejecutar la suite existente y escenarios específicos de auditoría,
comparando respuestas, estados HTTP y propagación de errores con el comportamiento actual.

**Acceptance Scenarios**:

1. **Given** cualquier endpoint REST publicado, **When** se procesa una request, **Then** la
   auditoría se aplica automáticamente sin código específico agregado a cada endpoint.
2. **Given** una request auditada, **When** se completa el procesamiento, **Then** no se
   persiste el evento en PostgreSQL, no se escribe un archivo y no se contacta un sistema
   externo de observabilidad.
3. **Given** la suite de tests existente, **When** se ejecuta después de incorporar la
   auditoría, **Then** los tests conservan sus resultados y no se modifican ni eliminan sin
   aprobación explícita.

### Edge Cases

- Si un handler lanza una excepción o produce un estado HTTP de error, el evento registra el
  estado final una sola vez sin reemplazar ni alterar la respuesta actual.
- Si la autenticación no resuelve un usuario, el evento no inventa una identidad y utiliza
  la representación anónima definida para la request.
- Si un body, query o parámetro contiene campos sensibles anidados, la redacción se aplica
  de forma recursiva.
- Si el body no puede representarse de forma segura como JSON, se registra como
  `[REDACTED]`, sin volcar su contenido original.
- Si no existen path, query o body parameters, el evento mantiene esos campos ausentes o
  vacíos de forma consistente, sin generar valores ficticios.
- Si una request no coincide con una ruta declarada, incluyendo un 404, el evento utiliza
  `UNMATCHED_ROUTE` y conserva el status HTTP final.
- Si la escritura en stdout encuentra un problema, la auditoría no debe cambiar el
  resultado ni el manejo de errores del endpoint.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: El backend MUST auditar transversalmente todas las requests HTTP REST recibidas,
  incluidas las que no coinciden con una ruta declarada, usando el interceptor global de NestJS
  como mecanismo principal y el filtro global como fallback cuando la request no ingresa al
  interceptor, sin requerir instrumentación individual en cada controller.
- **FR-002**: El sistema MUST emitir exactamente un evento de auditoría por request, tanto
  cuando finaliza correctamente como cuando finaliza con un error.
- **FR-003**: Cada evento MUST emitirse como un objeto JSON independiente hacia stdout para
  que pueda visualizarse mediante los logs del contenedor Docker.
- **FR-004**: Cada evento MUST contener, como mínimo, `timestamp` ISO-8601 en UTC, usuario,
  ruta declarada o `UNMATCHED_ROUTE`, método HTTP, parámetros de path, query y body cuando
  correspondan, código de estado HTTP y duración total en milisegundos.
- **FR-005**: El usuario autenticado MUST representarse con su email y rol tomados de
  `request.user.correo` y `request.user.rol` del contexto JWT; el identificador interno `sub`
  MUST NOT aparecer en el evento. Una request sin email resuelto MUST representarse como anónima.
- **FR-006**: La ruta MUST utilizar su forma declarada, por ejemplo `/players/:id`, y MUST
  evitar valores concretos de path y URLs completas innecesarias; si no existe una ruta
  declarada, MUST utilizar `UNMATCHED_ROUTE`.
- **FR-007**: El mecanismo MUST redactar contraseñas, JWT, API keys, tokens, secretos,
  cookies, headers de autorización y otros campos sensibles, incluidos los que aparezcan en
  estructuras anidadas.
- **FR-008**: El mecanismo MUST registrar `"body": "[REDACTED]"` cuando el body completo sea
  confidencial, MUST reemplazar únicamente los valores de campos sensibles anidados y MUST
  NOT registrar el contenido de las respuestas HTTP.
- **FR-009**: La auditoría MUST NOT modificar las respuestas, los códigos de estado, la
  propagación ni el manejo actual de errores de los endpoints.
- **FR-010**: La solución MUST NOT persistir eventos en PostgreSQL, archivos administrados
  por la aplicación ni sistemas externos de observabilidad, y MUST NOT agregar tablas,
  Redis, ELK, Loki, CloudWatch u otros servicios equivalentes.
- **FR-011**: La solución MUST incluir pruebas para requests públicas y autenticadas,
  requests exitosas y fallidas, campos obligatorios, redacción de información sensible,
  emisión única y conservación del comportamiento de los endpoints.

### Key Entities *(include if feature involves data)*

- **Evento de auditoría**: Representación JSON efímera de una request REST; contiene
  timestamp, identidad o anonimato, ruta declarada, método, parámetros seguros, estado y
  duración. No se persiste.
- **Contexto de request**: Información disponible durante el procesamiento HTTP, incluida
  la identidad JWT resuelta y los parámetros que pueden formar parte del evento después de
  aplicar redacción.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: El 100% de las requests REST cubiertas por los tests, incluyendo requests
  públicas, autenticadas, exitosas, fallidas y 404 sin ruta declarada, genera exactamente un
  evento JSON.
- **SC-002**: El 100% de los eventos verificados contiene timestamp UTC válido, usuario o
  anonimato, ruta declarada o `UNMATCHED_ROUTE`, método, estado HTTP y duración en milisegundos;
  los parámetros aplicables aparecen sin datos sensibles.
- **SC-003**: En el conjunto de pruebas de seguridad, el 0% de los valores originales de
  contraseñas, JWT, API keys, tokens, secretos y headers sensibles aparece en stdout.
- **SC-004**: La suite existente y las nuevas pruebas de auditoría pasan sin modificar ni
  eliminar tests existentes y sin cambiar las respuestas o errores observables de los
  endpoints.
- **SC-005**: La verificación del repositorio confirma que la feature no agrega tablas,
  archivos de eventos, dependencias de observabilidad ni servicios externos.
- **SC-006**: En una medición representativa del backend, la auditoría agrega como máximo
  5 ms al percentil 95 de respuesta de los endpoints auditados.

## Assumptions

- El mecanismo actual de autenticación JWT deja disponibles en el contexto de la request el
  email (`correo`) y rol del usuario cuando la autenticación es exitosa.
- El alcance inicial comprende únicamente endpoints REST HTTP del backend; quedan fuera
  WebSockets, jobs en segundo plano, mensajes y otros transportes no HTTP.
- La redacción se aplica de forma recursiva y sin distinguir mayúsculas y minúsculas a
  nombres sensibles como `password`, `token`, `jwt`, `secret`, `apiKey`, `authorization` y
  `cookie`; el plan podrá ampliar la lista sin cambiar el alcance funcional.
- stdout y los logs de Docker son el medio operativo de visualización; la aplicación no
  administra retención, búsqueda ni consulta histórica de logs.
- Para este requerimiento, una degradación no significativa se considera un aumento de hasta
  5 ms en p95 bajo una carga representativa del backend.
- Las pruebas nuevas se agregan sin modificar ni eliminar tests existentes, salvo aprobación
  explícita posterior de la usuaria.
