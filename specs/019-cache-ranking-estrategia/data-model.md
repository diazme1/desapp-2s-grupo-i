# Data model: Cache del ranking

La funcionalidad no agrega tablas ni cambia entidades PostgreSQL. PostgreSQL sigue siendo la fuente de verdad; el modelo siguiente es lógico y vive en memoria del proceso.

## Elementos

| Elemento | Campos | Reglas |
|---|---|---|
| Clave de ranking | versión de clave, ámbito de estrategia (`activa` o valor explícito), parámetros normalizados, generación | Debe distinguir toda entrada que pueda producir un resultado diferente. No contiene UUIDs ni datos de respuesta innecesarios. |
| Entrada cacheada | clave, snapshot de `RankingCotizaciones`, instante de escritura y TTL | El snapshot conserva `estrategia`, `idRecalculo`, `fechaHora` y `jugadores` sin transformación contractual. Se valida su forma antes de servirlo. |
| Generación | contador local del `RankingCotizacionesService` y estado seguro/desconocido | Cada recálculo, compra, venta o cambio de estrategia exitoso produce una nueva generación. Si el incremento es correcto, las claves anteriores quedan inutilizables aunque falle la limpieza física. Si el estado es desconocido, se deshabilita la lectura de cache hasta recuperarlo. |
| Observación | estado (`hit`, `miss`, `expired`, `invalid`, `error`, `fallback`, `invalidation`) y labels de baja cardinalidad | Se registra en el `Registry` existente; nunca incluye contenido completo, UUIDs ni query strings arbitrarios. |

## Estados y transiciones

```text
sin entrada/TTL vencido/entrada inválida
        -> miss -> PostgreSQL -> snapshot válido -> nueva entrada
entrada vigente y válida -> hit -> respuesta equivalente
mutación confirmada -> nueva generación -> entradas anteriores no reutilizables
fallo de cache -> fallback PostgreSQL -> reconstrucción sólo si escribir funciona
TTL 0 o negativo -> bypass permanente mientras dure la configuración
generación desconocida -> bypass PostgreSQL -> reanudar sólo con generación segura
```

La clave actual sólo necesita distinguir `estrategia=ataque_decisivo`, `estrategia=creacion_tecnica` y la ausencia del parámetro (`activa`). Si el DTO incorpora filtros, orden o paginación, deberán normalizarse y formar parte de la clave antes de habilitar cache para ellos.

No hay relaciones persistentes, migración de cache ni cambio de contrato HTTP. Una migración de índice sólo pertenece al diseño si el baseline la justifica.

## Matriz de fallas y seguridad

| Falla | Comportamiento seguro |
| --- | --- |
| La generación lógica se incrementa correctamente | Las claves anteriores quedan inutilizables; se puede continuar usando la cache con la nueva generación. |
| No se puede actualizar la generación lógica o su estado es desconocido | No servir cache; usar PostgreSQL hasta recuperar un estado de generación seguro. |
| Falla `clear` después de incrementar la generación | Continuar normalmente; ignorar entradas físicas antiguas por la nueva generación y registrar métrica y warning. |
| Falla `get` | Tratar como miss, consultar PostgreSQL y no propagar el error. |
| Falla `set` | Devolver la respuesta obtenida desde PostgreSQL; la próxima consulta será miss. |
| Entrada vencida o inválida | No servirla; consultar PostgreSQL. |
| Invalidación antes de confirmar la transacción | No invalidar. |
| Transacción confirmada pero limpieza física fallida | La invalidación lógica por generación sigue siendo válida. |

La generación lógica es el mecanismo principal de seguridad. `clear` es best-effort; no se usan generaciones anteriores ni stale-while-revalidate.
