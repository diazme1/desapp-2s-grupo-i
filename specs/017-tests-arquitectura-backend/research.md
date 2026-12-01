# Research: Tests de arquitectura del backend

## Decisión: construir las reglas estáticas sobre Jest y el AST de TypeScript

**Rationale**: `backend/` ya incluye Jest y TypeScript. El AST permite encontrar imports normales, imports de tipo, reexportaciones e imports dinámicos estáticos con sus rutas de origen y destino. Una suite propia puede aplicar las pocas reglas definidas por la constitución, mostrar errores claros y no agregar paquetes ni servicios de ejecución.

**Alternatives considered**:

- `dependency-cruiser`: cubre análisis de dependencias y ciclos, pero agrega una dependencia de desarrollo y una configuración general para un conjunto de reglas pequeño. Se puede reconsiderar si las reglas crecen.
- Expresiones regulares sobre los imports: se descartan porque no resuelven de forma fiable los imports de tipo, reexportaciones y rutas relativas equivalentes.

## Alcance y organización del backend

El código productivo está en `backend/src/`; los tests actuales se separan en `backend/test/unit/` y `backend/test/e2e/`. Jest ya descubre `test/**/*.spec.ts` y CI ejecuta el script `test:unit` en el job `build-unit`. La nueva suite tendrá su propio directorio y comando, y se agregará como paso explícito del mismo job, sin alterar el descubrimiento de las suites existentes.

## Dependencias existentes que contradicen las reglas

Las siguientes dependencias se registran como excepciones temporales, cada una por archivo y destino:

| Regla | Archivo origen | Destino actual |
|---|---|---|
| Domain no depende de repository | `backend/src/market/orders/domain/orden-compra.ts` | `backend/src/market/orders/orders.repository.ts` |
| Domain no depende de repository | `backend/src/market/orders/domain/orden-mercado-reglas.ts` | `backend/src/market/orders/orders.repository.ts` |
| Domain no depende de repository | `backend/src/market/orders/domain/orden-venta.ts` | `backend/src/market/orders/orders.repository.ts` |
| Domain no depende de repository | `backend/src/market/portfolio/domain/portfolio.ts` | `backend/src/market/portfolio/portfolio.repository.ts` |
| Service no depende de persistencia | `backend/src/ml-players/ml-prediction.service.ts` | `typeorm`, `backend/src/database/database.module.ts` y `backend/src/quotes/persistence/version-estrategia-cotizacion.entity.ts` |
| Service no depende de persistencia | `backend/src/market/orders/portfolio.service.ts` | `typeorm` y `backend/src/database/database.module.ts` |

El módulo `database` registra entities de varios módulos, y `app.module.ts` compone la aplicación. Esos imports de composición no se evaluarán como dependencias entre módulos de negocio.

## Decisión: detectar ciclos en el grafo de módulos NestJS

**Rationale**: La regla de módulos se limita al grafo que declaran los imports de `@Module` en archivos `*.module.ts`. Así se detectan ciclos reales entre módulos de la aplicación sin confundir el registro central de entidades o imports de clases de dominio con ciclos de módulos.

**Alternatives considered**:

- Tratar cada carpeta de primer nivel como módulo y todos sus imports como aristas: se descarta porque el composition root y el módulo de base de datos referencian entities de muchos módulos y generarían ciclos artificiales.
- Limitarse a ciclos de archivos: se descarta porque el requisito apunta a la relación entre módulos, no a cualquier ciclo local de imports.

## Decisión: excepciones exactas, no exclusiones por carpeta

Cada excepción identifica una regla, archivo origen y destino; puede incluir una razón. Una regla global para `market/`, `ml-players/` o `domain/` permitiría agregar dependencias nuevas sin revisión, por lo que no se utilizará.
