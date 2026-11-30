<!--
Sync Impact Report
- Versión: 2.1.0 -> 3.0.0 (MAJOR: se modifica una regla obligatoria de testing).
- Principio modificado: V, reemplazando las obligaciones específicas de tests de integración
  y Testcontainers por tests unitarios y tests end-to-end con Supertest.
- Definición de terminado modificada: VI ahora exige tests unitarios correspondientes y
  tests e2e con Supertest cuando existe comportamiento HTTP.
- Requisito eliminado: no existe una suite obligatoria separada de tests de integración,
  ni se requieren `backend/test/integration/` o `test:integration`.
- Criterio adoptado: los tests HTTP end-to-end con Supertest permanecen en
  `backend/test/e2e/` y cubren casos felices, errores y casos borde relevantes.
- Resto de principios: sin cambios.
- Aprobación explícita de la usuaria: 2026-11-29.
-->

# Constitución de desapp-2s-grupo-i

## Core Principles

### I. Stack tecnológico

El backend MUST utilizar TypeScript y NestJS; la base de datos MUST ser PostgreSQL.
El frontend MUST utilizar React y TypeScript y comunicarse con el backend mediante HTTP
usando APIs REST. Estas decisiones constituyen el stack base del proyecto.

### II. Arquitectura en capas

El backend MUST respetar el flujo `Controller -> Service -> Domain Model / Repository`
y, para integraciones externas, `Service -> Adapter`.

- **Controller**: MUST recibir requests HTTP, utilizar DTOs y delegar únicamente en Services.
  MUST NOT contener lógica de negocio ni acceder directamente a repositories o adapters.
- **Service**: MUST implementar y orquestar casos de uso, obtener entidades mediante
  repositories, invocar comportamiento del modelo y coordinar persistencia y adapters.
  MUST NOT contener invariantes que pertenezcan al dominio.
- **Modelo de dominio**: MUST contener reglas e invariantes de negocio. MUST NOT conocer
  NestJS, HTTP, PostgreSQL, repositories ni APIs externas.
- **Repository**: MUST abstraer la persistencia y cargar y persistir modelos.
  MUST NOT implementar reglas de negocio.
- **Adapter**: MUST encapsular la comunicación con servicios externos.

Esta separación permite probar el dominio sin infraestructura y cambiar integraciones
sin trasladar sus detalles a las reglas de negocio.

### III. Modelo rico

La lógica de negocio MUST vivir en los objetos del dominio. Las entidades MUST NOT ser
simples estructuras de datos con setters públicos.
Toda operación que modifique el estado de una entidad MUST realizarse mediante un método
de dominio que preserve sus invariantes.

Ejemplos conceptuales de comportamiento:

```typescript
posicion.comprarTokens(...)
posicion.venderTokens(...)
usuario.acreditarSaldo(...)
cotizacion.calcular(...)
```

Un Service MUST NOT modificar directamente el estado con operaciones como
`posicion.cantidad += cantidad` o `usuario.saldo -= total`.

### IV. Cada validación en su nivel

- El DTO de request MUST validar forma y tipos del request y realizar el trimming y la
  sanitización del input.
- El Service MUST comprobar la existencia de las entidades y la viabilidad de la acción
  a nivel de caso de uso; por ejemplo, que los IDs resuelvan y las entidades se encuentren.
- Los objetos del modelo MUST proteger las invariantes del dominio y lanzar excepciones
  propias del dominio cuando se violen.

La viabilidad del caso de uso MUST NOT utilizarse como motivo para trasladar invariantes
del modelo al Service.

### V. Tests y protección de tests existentes

- No existe una suite obligatoria separada de tests de integración. No se requiere crear
  `backend/test/integration/` ni un script `test:integration`.
- Los tests unitarios MUST cubrir lógica pura, Services y componentes aislables; los
  componentes que no requieren infraestructura MUST poder probarse sin base de datos.
- Todo requerimiento que exponga o modifique comportamiento HTTP MUST contar con tests
  end-to-end usando Supertest.
- Los tests end-to-end MUST permanecer dentro de `backend/test/e2e/` y cubrir casos felices,
  errores y casos borde relevantes. MUST NOT incluirse dentro de un test de Service.
- En ninguna fase del flujo se MUST modificar ni borrar un test existente sin pedir
  permiso a la usuaria y recibir un «sí» explícito para ese cambio. Una solicitud general
  de implementación o refactoring MUST NOT interpretarse como ese consentimiento.

Esta protección preserva las expectativas existentes durante todo el flujo SDD.

### VI. Definición de terminado y entregable

Un requerimiento MUST considerarse terminado únicamente cuando:

- Tiene los tests unitarios correspondientes, con casos felices y borde relevantes, y todos pasan.
- Si expone o modifica comportamiento HTTP, tiene tests end-to-end con Supertest dentro de
  `backend/test/e2e/`, cubriendo casos felices, errores y casos borde relevantes.
- La aplicación compila y levanta con la configuración local.
- La colección de Postman del proyecto está actualizada cuando hay endpoints nuevos.
- Swagger/OpenAPI está actualizado cuando corresponde, especialmente si el requerimiento
  agrega o modifica endpoints.

La evidencia de estas verificaciones MUST acompañar el cierre del requerimiento.

### VII. Idioma

Los documentos y mensajes de error MUST estar en español.
Los nombres del dominio MUST estar en español y MUST NOT incluir acentos ni ñ en
identificadores. Los términos técnicos y normativos MUST mantenerse en inglés.

### VIII. Operaciones transaccionales

Las operaciones de compra y venta que modifiquen más de un estado relacionado MUST
ser atómicas: o se completa toda la operación o no se persiste ningún cambio parcial.
La disponibilidad, la posición, el saldo y la operación registrada MUST quedar
consistentes como parte de la misma operación.

### IX. Integraciones externas y continuidad con datos locales

Las APIs externas MUST consumirse mediante Adapters. Controllers, modelos de dominio y
Repositories MUST NOT consumirlas directamente.
Una caída del proveedor externo MUST NOT romper las funcionalidades que puedan
resolverse con datos locales o cacheados. Los Services MUST coordinar el uso de los
Adapters y los datos locales respetando las responsabilidades de cada capa.

## Alcance y decisiones pendientes

Esta constitución gobierna el proyecto de valoración de mercado de jugadores de fútbol
y sus entregas incrementales. Las especificaciones MUST delimitar el alcance de cada
requerimiento conforme al enunciado y la entrega correspondiente.

El contexto detallado del producto se encuentra en
[docs/product.md](../../docs/product.md). Toda especificación, plan, tarea e
implementación MUST respetar ese contexto y las invariantes de dominio indicadas a
continuación.

### Invariantes de dominio

1. El suministro total de tokens de cada jugador MUST ser siempre 100.
2. El dinero y las cotizaciones MUST utilizar aritmética exacta y MUST NOT depender de
   números de punto flotante.
3. Las operaciones de compra y venta MUST ser atómicas e idempotentes.
4. Las transacciones financieras y sus registros de auditoría MUST ser append-only.
5. Las cotizaciones históricas MUST insertarse y MUST NOT sobrescribirse.
6. Una falla del proveedor externo MUST NOT interrumpir las lecturas que puedan resolverse
   con datos locales o cacheados.
7. Las cotizaciones MUST ser reproducibles a partir de sus entradas almacenadas, la
   configuración y la versión de estrategia.

## Flujo de desarrollo y revisión

El proyecto MUST utilizar el flujo SDD de Spec Kit: especificación, plan, tareas e
implementación, avanzando por requerimientos acotados.
Las especificaciones, planes, tareas y revisiones MUST comprobar el cumplimiento de
esta constitución. Los planes MUST identificar las capas involucradas, los tests
necesarios y los cambios de documentación exigidos por la definición de terminado.

Si un cambio requiere modificar o eliminar un test existente, se MUST describir el
cambio concreto y obtener el «sí» explícito antes de ejecutarlo, en cualquier etapa.
Los requisitos aún no implementados o las verificaciones que no pudieron ejecutarse
MUST quedar informados; MUST NOT presentarse como completados.

## Governance

Esta constitución es la referencia normativa del proyecto. Ante una contradicción con
una especificación, plan, tarea o implementación, se MUST corregir el artefacto o
proponer una enmienda explícita; MUST NOT ignorarse silenciosamente la regla.

Toda enmienda MUST documentar el motivo, las reglas afectadas y su impacto en los
artefactos existentes, y actualizar el Sync Impact Report, la versión y la fecha de
última modificación. Los cambios de reglas MUST contar con aprobación explícita de la
usuaria; una instrucción explícita de actualización constituye dicha aprobación.

Se MUST utilizar semantic versioning: MAJOR para eliminar o redefinir reglas de forma
incompatible; MINOR para agregar principios o ampliar obligaciones; PATCH para
aclaraciones que no cambien su significado. Cada revisión de un requerimiento MUST
comprobar el cumplimiento de los principios y la definición de terminado.

**Version**: 3.0.0 | **Ratified**: 2026-09-06 | **Last Amended**: 2026-11-29
