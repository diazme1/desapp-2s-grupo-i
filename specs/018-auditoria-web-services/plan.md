# Implementation Plan: Auditoría de Web Services

**Branch**: `018-auditoria-web-services` | **Date**: 2026-11-30 | **Spec**: [spec.md](./spec.md)

## Summary

Registrar un evento JSON seguro por cada request REST mediante un interceptor global
instalado en `configureApp()`. El interceptor será el mecanismo principal para requests que
ingresan al ciclo de handlers; el `HttpExceptionFilter` existente cubrirá como fallback los
errores de guards y los 404 sin ruta que ocurren antes del interceptor. Ambos caminos
compartirán una operación idempotente por request y emitirán únicamente a stdout.

## Technical Context

**Language/Version**: TypeScript 5.7.3, Node.js 22.11.x

**Primary Dependencies**: NestJS 11.1, `@nestjs/platform-express`, RxJS 7.8, Jest 30 y
Supertest 7.2 ya instalados. No se agrega ninguna dependencia.

**Storage**: PostgreSQL existente para el dominio; los eventos HTTP no se persisten.

**Testing**: Jest para unidades y Supertest con el harness e2e existente; Docker PostgreSQL
solo para los escenarios e2e que lo necesiten.

**Target Platform**: Backend NestJS ejecutado en Node.js dentro de Docker sobre Linux.

**Project Type**: Servicio web REST.

**Performance Goals**: El overhead de auditoría no debe superar 5 ms en p95 en el benchmark
de un endpoint liviano, comparando el mismo harness con y sin auditoría.

**Constraints**: Un evento por request, JSON compacto de una línea hacia stdout, sin body de
respuesta, sin secretos, sin tablas, archivos ni servicios externos. Las respuestas y errores
actuales deben conservarse.

**Scale/Scope**: Todas las requests HTTP REST recibidas por el backend, incluidas las 404 sin
ruta declarada; quedan fuera WebSockets, jobs, mensajes y la auditoría transaccional de
operaciones de mercado ya existente.

## Constitution Check

*GATE: PASS antes de Phase 0. Revalidar después de Phase 1.*

- **Stack y arquitectura**: PASS. La solución permanece en TypeScript/NestJS y agrega el
  cross-cutting concern bajo `backend/src/common`, sin introducir lógica de dominio ni
  acceso directo a PostgreSQL.
- **Tests**: PASS. Se agregarán unidades aisladas y un e2e con Supertest; no se modifican ni
  eliminan tests existentes.
- **Definición de terminado**: PASS. No se agregan endpoints ni cambios de Swagger/Postman;
  se verifican build, tests, respuestas, errores y el límite de p95.
- **Idioma y nombres**: PASS. Los documentos quedan en español y los nuevos identificadores
  no usan acentos ni `ñ`.
- **Persistencia e invariantes**: PASS. El evento HTTP es efímero y no altera transacciones,
  auditorías append-only del dominio ni migraciones.

## Project Structure

### Documentation (this feature)

```text
specs/018-auditoria-web-services/
├── plan.md
├── research.md
├── data-model.md
└── quickstart.md
```

No se crea `contracts/`: la feature no expone un endpoint ni una interfaz de negocio; el
formato interno del evento queda documentado en `data-model.md`.

### Source Code (repository root)

```text
backend/src/common/audit/
├── http-audit.interceptor.ts       # interceptor global y ciclo de emisión
└── http-audit.event.ts             # contrato, redacción y emisión segura
backend/src/common/filters/
└── http-exception.filter.ts        # integración para errores previos al interceptor
backend/src/configure-app.ts        # registro global compartido por runtime y e2e
backend/test/unit/common/audit/     # builder, redactor, interceptor y unicidad
backend/test/unit/common/filters/   # preservación del filtro y cobertura de errores
backend/test/e2e/common/            # requests públicas, autenticadas y fallidas
```

**Structure Decision**: Mantener la solución como una preocupación transversal en `common`.
`configureApp()` es el punto único de registro porque `main.ts` lo utiliza en producción y
los helpers e2e también lo invocan. `app.module.ts` no necesita un provider de persistencia ni
una tabla nueva.

## Design Decisions

### Registro y ciclo de request

1. Registrar `HttpAuditInterceptor` con `app.useGlobalInterceptors(...)` dentro de
   `configureApp()`, manteniendo el comportamiento por defecto para todos los callers actuales.
2. Registrar antes de guards un middleware global en `configureApp()` que inicie el reloj con
   `process.hrtime.bigint()` y guarde el valor en el estado compartido de la request.
3. En `intercept()`, reutilizar siempre el inicio guardado por el middleware, ejecutar
   `next.handle()` y construir el evento exitoso con `response.statusCode` y la duración total.
4. En error de pipe, controller o service, usar `catchError`: derivar el status de
   `HttpException.getStatus()` o 500, reutilizar el inicio guardado, emitir, y relanzar
   exactamente la misma excepción.
5. El `HttpExceptionFilter` seguirá construyendo exactamente el mismo body y status. Antes
   de responder, reutilizará el inicio guardado y llamará al helper compartido solo si la
   request todavía no fue auditada; así cubre errores de guards como `JwtAuthGuard`,
   `SuperadminGuard` y 404 sin ruta, que ocurren antes de que el interceptor pueda ejecutarse.

### Unicidad y datos

- Usar un `WeakSet<object>` o marca equivalente asociada al objeto request para que interceptor
  y filtro compartan el estado sin mutar el contrato de Express.
- Marcar la request antes de emitir y no volver a intentar desde el otro camino. La emisión
  será best-effort y cualquier fallo de serialización/escritura no se propagará al endpoint.
- Obtener usuario únicamente de `request.user`; no volver a decodificar el header Authorization
  ni consultar PostgreSQL. Mapear `correo` a `user.email` y `rol` a `user.role`; nunca incluir
  `sub` en el evento. Si no existe un email verificado, usar `user: "anonymous"`.
- Obtener la ruta de `request.route?.path`, por ejemplo `/players/:id`; usar
  `UNMATCHED_ROUTE` para requests sin ruta declarada, incluidos los 404. No usar la URL completa.

### Seguridad y salida

- Redactar recursivamente claves sensibles, sin distinguir mayúsculas y minúsculas, en
  `body`, `query`, `pathParams` y headers si se incorporan: `password`, `token`, `jwt`,
  `secret`, `apiKey`, `authorization`, `cookie` y variantes de access/refresh token.
- No serializar headers completos ni respuestas HTTP. Si el body completo es confidencial o no
  es JSON seguro, serializar exactamente `"body": "[REDACTED]"`; en objetos anidados reemplazar
  únicamente los valores de las claves sensibles.
- Emitir con `process.stdout.write(JSON.stringify(event) + '\\n')`: el logger de Nest está
  deshabilitado (`logger: false`) y la escritura directa conserva una línea JSON por evento
  en stdout sin mezclar la auditoría con otros niveles de logging.
- Mantener el escritor sin dependencias, archivos, PostgreSQL, Redis o sistemas externos. No
  reutilizar la auditoría transaccional de `market/orders`.

## Tests and Verification

### Unit tests nuevos

- Redactor: claves sensibles directas y anidadas, arrays, headers, body confidencial y valores
  no sensibles preservados.
- Event builder: timestamp ISO-8601 UTC, ruta declarada, método, parámetros seguros, usuario
  desde `correo`/`rol` sin incluir `sub`, status y duración no negativa.
- Interceptor: devuelve el mismo resultado del handler, emite una vez en éxito, emite una vez
  y relanza la misma excepción en error, y no filtra el body de respuesta.
- Coordinación con `HttpExceptionFilter`: un error de guard se emite desde el filtro; un error
  ya emitido por el interceptor no se duplica; el body/status existente permanece igual.
- Emisión: JSON parseable, una sola línea, sin dependencias ni escrituras de persistencia.

### E2E nuevo

Agregar un spec aislado que use `createE2eApp()` y capture únicamente `process.stdout.write` durante
la request bajo prueba, sin tocar specs existentes:

- `GET /health`: público, 200, usuario anónimo y una sola entrada.
- `GET /auth/me` con JWT emitido por el flujo existente: `request.user.correo` y
  `request.user.rol` presentes en el evento, sin `sub`.
- `GET /auth/me` sin JWT: 401 emitido desde el filtro, una sola entrada y respuesta actual.
- `GET /players/:id` con UUID inexistente o inválido: ruta declarada y status final de error.
- `GET /ruta-inexistente`: 404, una sola entrada con `route: "UNMATCHED_ROUTE"` y status final.
- `POST /auth/register` con password: password ausente/redactada en el evento; respuesta 201
  sin cambios y sin body de respuesta registrado.
- En todos los casos: `JSON.parse` del evento, campos obligatorios y ausencia de JWT/API key/
  password/secretos en la salida capturada.

### Rendimiento

Agregar un benchmark de test usando un endpoint liviano y dos apps equivalentes. La firma de
configuración será `configureApp(app, { enableHttpAudit?: boolean })`, con `true` por defecto;
solo el baseline del benchmark usará `configureApp(app, { enableHttpAudit: false })` y las
ejecuciones normales de producción y e2e conservarán la llamada actual `configureApp(app)`.
Ejecutar warm-up, medir al menos 100 requests por variante con `process.hrtime.bigint()`,
calcular p95 y exigir que la diferencia `p95_con_auditoria - p95_baseline` sea como máximo
5 ms.

## Constitution Check (post-Phase 1 design)

*GATE: PASS.* El diseño mantiene el stack y las capas del backend, no agrega persistencia ni
dependencias externas, usa tests unitarios y e2e sin modificar los existentes, conserva el
contrato actual de errores y deja documentada la verificación de rendimiento.

## Delivery Phases

- **Phase 0**: investigación de lifecycle, configuración actual, JWT, filtro y logging; queda
  consolidada en `research.md`.
- **Phase 1**: implementar el evento efímero y redactor, registrar el interceptor, integrar el
  filtro, agregar tests unitarios/e2e y verificar build, suite y p95.
- **Phase 2**: `$speckit-tasks` convertirá este diseño en tareas; no se genera en esta fase.

## Complexity Tracking

No hay violaciones de la constitución ni complejidad excepcional que justificar.
