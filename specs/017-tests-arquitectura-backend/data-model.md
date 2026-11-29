# Data Model: Tests de arquitectura del backend

El verificador trabaja con un modelo temporal del grafo de imports; no agrega ni modifica datos de producto.

## SourceFile

- `path`: ruta relativa canónica bajo `backend/src/`.
- `module`: módulo de negocio o módulo técnico al que pertenece el archivo.
- `layer`: controller, service, domain, repository, adapter, persistence, module, dto, shared u otra categoría reconocida.

## DependencyEdge

- `from`: archivo que contiene la dependencia.
- `to`: archivo destino resuelto o paquete externo.
- `kind`: import, import type, reexport o import dinámico.

Cada import es una arista dirigida. Las rutas relativas distintas que resuelven al mismo archivo se normalizan a una sola ruta.

## ArchitectureRule

- `id`: identificador estable de la regla.
- `sourceLayer`: capa de origen a la que aplica.
- `forbiddenTarget`: capa, módulo o paquete que no puede importarse.
- `message`: explicación legible para el reporte del fallo.

## ArchitectureException

- `ruleId`: regla cuya infracción se acepta temporalmente.
- `from`: ruta de origen exacta.
- `to`: ruta o paquete destino exacto.
- `reason`: motivo y contexto de la excepción.

## ArchitectureViolation

- `ruleId`: regla incumplida.
- `from`: ruta relativa de origen.
- `to`: destino de la dependencia.
- `message`: explicación mostrada al equipo.

Una excepción solo suprime la arista exacta que declara. No puede cubrir todos los imports de un archivo o una carpeta completa.
