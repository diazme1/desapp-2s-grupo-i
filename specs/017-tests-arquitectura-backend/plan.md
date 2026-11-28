# Implementation Plan: Tests de arquitectura del backend

**Branch**: `test/017-arquitectura-backend` | **Date**: 2026-11-28 | **Spec**: [spec.md](spec.md)

## Summary

Agregar una verificación estática de las dependencias del backend para proteger las capas y detectar ciclos entre módulos NestJS. Se integrará como suite Jest separada y se ejecutará en CI. Usará el parser de TypeScript que ya existe en el proyecto; no requiere nuevas dependencias ni cambia el comportamiento de la API. Las dependencias actuales que contradicen las reglas se registrarán como excepciones exactas y no se ampliarán.

## Technical Context

**Language/Version**: TypeScript 5.7.3, Node.js 22.11.x

**Primary Dependencies**: Jest 30 y TypeScript, ya instalados en `backend/`

**Storage**: N/A

**Testing**: Suite Jest estática en `backend/test/architecture/`

**Target Platform**: Backend NestJS y GitHub Actions

**Project Type**: API backend

**Performance Goals**: La comprobación debe terminar dentro del job actual de CI sin iniciar servicios externos.

**Constraints**: No añadir dependencias, no alterar tests existentes, no cambiar comportamiento de ejecución y mantener excepciones por dependencia exacta.

**Scale/Scope**: Código productivo bajo `backend/src/`, organizado en módulos como `auth`, `market`, `players`, `quotes` y `users`.

## Constitution Check

| Principio | Estado | Justificación |
|---|---|---|
| I. Stack tecnológico | PASS | Reutiliza el stack que ya tiene el backend. |
| II. Arquitectura en capas | PASS CON TRANSICIÓN | Verifica límites de Controller, Service y Domain Model; las infracciones actuales se inventariarán y se permitirán solo mediante una lista exacta. |
| III. Modelo rico | PASS CON TRANSICIÓN | El chequeo de dominio bloquea nuevas dependencias hacia infraestructura; cuatro imports actuales de contratos de repository quedan visibles como excepciones temporales. |
| IV. Cada validación en su nivel | N/A | No agrega lógica de producto ni cambia validaciones de requests. |
| V. Tests y protección de tests existentes | PASS | Añade una suite independiente y no modifica ni elimina tests existentes; no requiere base de datos. |
| VI. Definición de terminado | PASS | No agrega ni modifica endpoints, por lo que no requiere cambios a Postman ni OpenAPI. |
| VII. Idioma | PASS | La documentación queda en español y los identificadores no usan acentos. |
| VIII. Operaciones transaccionales | N/A | No cambia operaciones de mercado ni persistencia. |
| IX. Integraciones externas | PASS | Las reglas preservan Service → Adapter y bloquean dependencias nuevas de capas internas a infraestructura. |

Las dependencias existentes que incumplen las reglas no se ocultan ni se refactorizan en esta entrega: se enumeran de forma exacta en `research.md` y en la lista de excepciones del test. Una dependencia nueva que no figure allí debe fallar.

## Design

1. Leer el código productivo y obtener sus imports y reexportaciones mediante el AST de TypeScript. Incluir imports de tipo e imports dinámicos con destino estático; resolver rutas relativas al archivo destino.
2. Clasificar los archivos por su capa o módulo a partir de su ruta dentro de `backend/src/`.
3. Aplicar reglas acotadas: Controllers no importan persistencia/adapters/repositories; dominio no importa framework, transporte, persistencia, repositories ni adapters; Services no importan Controllers ni implementaciones de persistencia; los módulos NestJS no forman ciclos.
4. Comparar infracciones contra excepciones explícitas por regla, archivo origen y archivo destino. No permitir comodines por carpeta.
5. Reportar cada infracción con regla y rutas relativas de origen y destino.
6. Exponer la suite mediante un script dedicado y agregarla al job existente de CI.

El grafo de ciclos se calcula solo a partir de los módulos declarados en los archivos `*.module.ts`; el composition root y el registro de entidades de base de datos no se tratan como dependencias entre módulos de negocio.

## Project Structure

### Documentation (this feature)

```text
specs/017-tests-arquitectura-backend/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── checklists/requirements.md
└── tasks.md
```

### Source Code

```text
backend/
├── src/                              # Código productivo inspeccionado
├── test/
│   ├── architecture/
│   │   ├── architecture-layers.spec.ts
│   │   ├── architecture-modules.spec.ts
│   │   ├── architecture-graph.ts
│   │   ├── architecture-rules.ts
│   │   └── architecture-exceptions.ts
│   ├── unit/                         # Sin cambios
│   └── e2e/                           # Sin cambios
├── package.json                      # Script test:architecture
└── jest.config.cjs                   # Configuración existente
.github/workflows/ci.yml              # Ejecutar la suite en CI
```

**Structure Decision**: La suite nueva vive bajo `backend/test/architecture/`, separada de unitarios y e2e. Jest ya descubre `test/**/*.spec.ts`. Un script dedicado mantiene explícito su propósito y un paso del job `build-unit` la hace obligatoria en CI.

## Complexity Tracking

| Violación preexistente | Tratamiento en esta entrega | Alternativa descartada |
|---|---|---|
| Modelos de dominio de órdenes y portfolio importan tipos de sus contracts de repository. | Excepciones exactas por archivo y destino; cualquier otro import de repository desde dominio falla. | Permitir todos los imports de repository desde `domain/` ocultaría nuevas infracciones. |
| `MlPredictionService` accede a TypeORM, al token de `database` y a una entidad de `quotes/persistence`; `market/orders/portfolio.service.ts` accede a TypeORM y al token de `database`. | Excepciones exactas por regla y dependencia. No se amplía este feature con un refactor de persistencia. | Permitir imports de infraestructura o `persistence/` desde todos los Services debilitaría la regla. |
