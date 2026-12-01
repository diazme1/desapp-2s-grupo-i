# Research: Auditoría de Web Services

## Findings

### Lifecycle de NestJS

- **Decision**: El interceptor global cubre éxito y errores que atraviesan pipes, controllers
  o services; `HttpExceptionFilter` emite los errores de guards que ocurren antes.
- **Rationale**: La documentación oficial ubica guards antes de interceptors y filtros después
  de la cadena de request. Un interceptor aislado no observa un `UnauthorizedException` lanzado
  por `JwtAuthGuard`.
- **Alternatives considered**: Registrar solo un interceptor global; rechazado porque perdería
  requests rechazadas por autenticación/autorización. Reemplazar el filtro; rechazado porque
  cambiaría el contrato actual de errores.
- **Source**: [Request lifecycle](https://docs.nestjs.com/faq/request-lifecycle),
  [Guards](https://docs.nestjs.com/guards),
  [Exception filters](https://docs.nestjs.com/exception-filters).

### Integración existente

- **Decision**: Registrar el interceptor en `backend/src/configure-app.ts` y coordinar el
  `backend/src/common/filters/http-exception.filter.ts` con un helper compartido.
- **Rationale**: `main.ts` llama a `configureApp()` y todos los helpers e2e inspeccionados
  también lo llaman. El filtro global actual es `@Catch()` y decide el body/status final.
- **Alternatives considered**: Registrar solo en `main.ts`; rechazado porque los e2e no lo
  usarían. Agregar `APP_INTERCEPTOR` en `app.module.ts`; no aporta valor porque el interceptor
  no necesita inyección y el punto común ya existe.

### Identidad JWT

- **Decision**: Leer `request.user.correo` y `request.user.rol` después de que el guard haya
  validado el token; no volver a verificar ni consultar el usuario.
- **Rationale**: `JwtAuthGuard` usa `JwtTokenService.verify()` y asigna el payload a
  `request.user`. `AuthService.login()` emite `sub`, `correo` y `rol`; `SuperadminGuard` ya
  consume `rol`. Registrar solo email/rol evita exponer el identificador interno y otros datos.
- **Alternatives considered**: Decodificar `Authorization` en el interceptor; rechazado porque
  duplicaría autenticación y podría observar un token no verificado. Consultar PostgreSQL;
  rechazado por costo, acoplamiento y alcance.

### Ruta y status

- **Decision**: Usar `request.route?.path` como ruta declarada, `response.statusCode` en éxito
  y `HttpException.getStatus()` o 500 en error.
- **Rationale**: La aplicación usa `@nestjs/platform-express`; el objeto route de Express
  conserva patrones como `/players/:id`, mientras que `request.url` puede incluir valores.
  El filtro actual calcula el status con la misma regla.
- **Alternatives considered**: Registrar `request.originalUrl`; rechazado por valores concretos
  y query completa. Inferir status desde el body de respuesta; rechazado porque la feature no
  debe inspeccionar ni registrar respuestas.

### Logging

- **Decision**: Escribir `process.stdout.write(JSON.stringify(event) + '\\n')` una vez por evento.
- **Rationale**: `main.ts` crea Nest con `logger: false` y Docker captura stdout. JSON compacto
  sin indentación produce una línea parseable, sin agregar dependencias ni mezclar la auditoría
  con otros niveles de logging.
- **Alternatives considered**: `Logger` de Nest; innecesario con el logger desactivado. Archivo,
  PostgreSQL o plataforma de observabilidad; contradicen el alcance.

## Open Questions Resolved

- **¿Cómo evitar duplicados?** Una marca de request compartida (`WeakSet` o símbolo privado)
  hace que interceptor y filtro sean idempotentes.
- **¿Qué pasa si falla la escritura?** La emisión es best-effort; el error del logger no se
  propaga ni altera la respuesta.
- **¿Cómo medir 5 ms?** Benchmark del mismo endpoint liviano con y sin interceptor, warm-up y
  p95 calculado con reloj monotónico; la diferencia máxima aceptada es 5 ms.
