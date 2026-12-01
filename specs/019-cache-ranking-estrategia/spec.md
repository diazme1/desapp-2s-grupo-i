# Feature Specification: Cache temporal del ranking por estrategia

**Feature Branch**: `feat/cache-ranking`

**Created**: 2026-12-01

**Status**: Draft

**Input**: User description: "Crear una especificación para la funcionalidad cache temporal del ranking de jugadores por estrategia, sin modificar el contrato del endpoint ni afectar la continuidad del servicio."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Reutilizar consultas repetidas (Priority: P1)

Como consumidor del endpoint actual de ranking, quiero que una consulta repetida con la misma estrategia y parámetros reutilice temporalmente el resultado para obtener una respuesta equivalente sin generar lecturas innecesarias.

**Why this priority**: Reduce la carga repetitiva sobre la persistencia y mejora el tiempo de respuesta del caso de uso principal.

**Independent Test**: Ejecutar dos veces la misma solicitud dentro del TTL, verificar que ambas respuestas sean compatibles y comprobar que la segunda no repita innecesariamente la lectura de ranking.

**Acceptance Scenarios**:

1. **Given** una solicitud válida de ranking para una estrategia activa y parámetros determinados, **When** se repite la misma solicitud antes de vencer el TTL, **Then** la segunda respuesta conserva el mismo código, formato y datos y no genera una nueva lectura innecesaria a PostgreSQL.
2. **Given** una entrada de ranking vencida, **When** llega la siguiente solicitud con la misma clave lógica, **Then** se consulta la fuente de datos actual, se responde normalmente y se genera una nueva entrada temporal.

### User Story 2 - Mantener separados los rankings por estrategia (Priority: P1)

Como usuario que puede consultar distintas estrategias activas, quiero que cada estrategia tenga un resultado independiente para no recibir el ranking calculado con otra estrategia.

**Why this priority**: La estrategia es parte del significado del ranking; mezclar respuestas produce información incorrecta aunque la consulta restante sea igual.

**Independent Test**: Ejecutar consultas iguales salvo por la estrategia, comprobar que cada una obtiene su propio resultado y que un hit de una estrategia no resuelve la consulta de otra.

**Acceptance Scenarios**:

1. **Given** dos solicitudes con los mismos parámetros salvo la estrategia, **When** se ejecutan en cualquier orden, **Then** cada una utiliza una entrada independiente y devuelve el ranking de su estrategia.
2. **Given** un cambio de estrategia activa, **When** se consulta el ranking después del cambio, **Then** la respuesta refleja la estrategia vigente y no una entrada anterior de la estrategia reemplazada.

### User Story 3 - Evitar datos obsoletos después de cambios (Priority: P1)

Como responsable del sistema, quiero que las operaciones que cambian cotizaciones o posiciones invaliden el ranking temporal para que el endpoint no sirva resultados obsoletos.

**Why this priority**: La frescura del ranking es más importante que reutilizar una respuesta que dejó de representar el estado actual.

**Independent Test**: Sembrar una entrada, ejecutar un recálculo, compra, venta o cambio de estrategia exitoso, y consultar nuevamente verificando que se obtengan datos posteriores a la operación.

**Acceptance Scenarios**:

1. **Given** una entrada vigente en cache, **When** finaliza exitosamente un recálculo de cotizaciones, **Then** una consulta posterior no utiliza la entrada anterior.
2. **Given** una entrada vigente en cache, **When** finaliza exitosamente una compra o una venta, **Then** una consulta posterior refleja el estado actualizado.

### User Story 4 - Mantener la continuidad y medir el impacto (Priority: P2)

Como operador del sistema, quiero que una falla de cache no interrumpa el endpoint y poder distinguir hits, misses, expiraciones, invalidaciones y fallas para evaluar el beneficio de la funcionalidad.

**Why this priority**: La cache es una optimización; no debe convertirse en una dependencia de disponibilidad ni habilitarse sin evidencia de su impacto.

**Independent Test**: Simular cache vacía, expirada, inválida e indisponible bajo carga representativa, comparar respuestas con la línea base y verificar las mediciones de cada caso.

**Acceptance Scenarios**:

1. **Given** que la cache está vacía, contiene una entrada inválida o no está disponible, **When** se consulta el ranking, **Then** el endpoint consulta PostgreSQL y responde con el contrato habitual sin exponer el error de cache.
2. **Given** una carga representativa con consultas repetidas y más de una estrategia, **When** se compara el comportamiento antes y después, **Then** se pueden medir las lecturas repetitivas a PostgreSQL, el p95 y cada resultado de cache relevante.
3. **Given** dos solicitudes concurrentes sin una entrada vigente, **When** ambas consultan el ranking, **Then** las dos responden correctamente con datos actuales y contrato compatible, sin errores visibles; no se garantiza single-flight ni una única lectura a PostgreSQL.

### Edge Cases

- `RANKING_CACHE_TTL_MS` ausente, vacío o no numérico usa 30.000 ms y emite un warning mediante la salida estándar existente del proceso (`console.warn`); cero o negativo deshabilita la cache sin emitir warning de configuración inválida.
- Un entero positivo configura el TTL en milisegundos sin emitir warning.
- Si la respuesta almacenada no puede validarse o reconstruirse, se trata como miss y se consulta PostgreSQL.
- Si una lectura, escritura o invalidación de cache falla, la solicitud usa PostgreSQL; no se devuelve un error causado únicamente por la cache ni se sirve una entrada potencialmente obsoleta tras una invalidación fallida.
- Si el proceso se reinicia o se pierde la memoria local, la primera consulta vuelve a ser un miss y el endpoint continúa funcionando.
- Si dos solicitudes concurrentes llegan sin una entrada vigente, ambas pueden consultar la fuente de datos; esto no debe producir respuestas incompatibles ni errores visibles.
- Si una compra, venta o recálculo falla y no modifica los datos, el ranking conserva el comportamiento actual del endpoint.
- Todos los parámetros que cambien el resultado —incluidos paginación, filtros u ordenamiento si existen— deben diferenciar la entrada lógica.

### Matriz de seguridad ante fallas de cache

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

La generación lógica es el mecanismo principal de seguridad; `clear` es best-effort. No se usan entradas de generaciones anteriores ni stale-while-revalidate.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: El sistema MUST cachear temporalmente las respuestas del endpoint existente de ranking de jugadores, sin agregar endpoints ni modificar su contrato público.
- **FR-002**: La identidad de cada entrada MUST diferenciar la estrategia consultada y todo parámetro del request que pueda cambiar el resultado; solicitudes lógicamente equivalentes MUST resolver a la misma identidad.
- **FR-003**: El TTL MUST configurarse mediante `RANKING_CACHE_TTL_MS`, expresado en milisegundos, sin cambios de código. Si el valor no está disponible o no es válido, MUST aplicar el valor predeterminado de 30.000 ms indicado en los supuestos.
- **FR-004**: La cache MUST utilizar almacenamiento en memoria local del proceso inicialmente y MUST NOT requerir Redis ni otro servicio externo.
- **FR-005**: Una respuesta servida desde cache MUST conservar exactamente el código de respuesta, la forma del cuerpo, los nombres y tipos de campos, los datos y el significado del contrato actual.
- **FR-006**: Una entrada vacía, expirada o inválida MUST tratarse como miss; la siguiente consulta MUST obtener datos actuales, responder normalmente y generar una nueva entrada si la cache está disponible.
- **FR-007**: Después de completar exitosamente un recálculo de cotizaciones, una compra, una venta o un cambio de estrategia activa, el sistema MUST invalidar las entradas de ranking que pudieran verse afectadas; para esta primera versión se invalidará el conjunto completo de entradas.
- **FR-008**: Si la cache está temporalmente indisponible o falla una operación de cache, el endpoint MUST continuar consultando PostgreSQL y MUST NOT exponer un error nuevo al consumidor.
- **FR-009**: Si una invalidación no puede completarse, el sistema MUST evitar servir entradas potencialmente obsoletas y MUST continuar atendiendo el ranking desde PostgreSQL hasta poder reconstruir entradas seguras.
- **FR-010**: Antes de habilitar la cache, el equipo MUST medir la línea base de la consulta de ranking con `EXPLAIN ANALYZE`, revisar oportunidades de optimización e índices y ejecutar una carga representativa; las decisiones y resultados MUST quedar registrados.
- **FR-011**: El sistema MUST medir, como mínimo, las solicitudes de ranking mediante `api_http_requests_total{route="/players/ranking"}`, lecturas repetitivas a PostgreSQL, hits, misses, expiraciones, invalidaciones, entradas inválidas, fallas, fallbacks y p50/p95/p99.
- **FR-012**: La instrumentación MUST comparar baseline y post-cache con el mismo dataset, volumen, duración, distribución, parámetros y orden o semilla, separando hit, miss, expiración, invalidación y fallback por falla.
- **FR-013**: La implementación MUST limitarse al endpoint de ranking y a los flujos necesarios para invalidarlo; no MUST modificar las reglas del ranking ni la lógica de las estrategias de cotización.

### Key Entities *(include if feature involves data)*

- **Entrada temporal de ranking**: Resultado asociado a una identidad compuesta por estrategia y parámetros relevantes, con instante de creación, vencimiento, código y contenido de respuesta.
- **Evento invalidante**: Recálculo de cotizaciones, compra, venta o cambio de estrategia activa que marca como no reutilizables las entradas existentes.
- **Medición de ranking**: Registro comparable de carga, lecturas repetitivas, tiempos de respuesta, estados de cache y errores antes y después de la funcionalidad.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: En una carga de al menos 1.000 solicitudes, con al menos 50% de solicitudes repetidas exactamente y dos o más estrategias, las lecturas repetitivas equivalentes a la consulta de ranking en PostgreSQL se reducen al menos 30% frente a la línea base del mismo volumen, duración, dataset, distribución de estrategias y parámetros, y orden o semilla de generación.
- **SC-002**: En esa carga reproducida exactamente, el p50, p95 y p99 globales no empeoran respecto de la línea base; en el subconjunto de solicitudes repetidas exactamente, el p95 mejora al menos 10% o se documenta una excepción aprobada por el equipo.
- **SC-003**: El 100% de las respuestas comparadas en las pruebas de compatibilidad conserva el código, el formato y la semántica del contrato actual, tanto en hit como en miss, expiración y fallback.
- **SC-004**: En pruebas controladas, el 100% de las consultas posteriores a un recálculo, compra, venta o cambio de estrategia exitoso refleja datos posteriores al evento y no una entrada obsoleta.
- **SC-005**: En pruebas de cache vacía, inválida, expirada o indisponible, el 100% de las solicitudes continúa respondiendo según el comportamiento normal del endpoint y no agrega errores 5xx atribuibles a la cache.
- **SC-006**: El 100% de los escenarios instrumentados permite distinguir hit, miss, expiración, invalidación, entrada inválida y fallback por falla, con métricas comparables antes y después.

## Assumptions

- El TTL predeterminado será de 30.000 ms. La variable se leerá al iniciar el proceso; cambiarla no requiere modificar código, aunque puede requerir reiniciar el servicio.
- Un valor de TTL cero o negativo deshabilita la reutilización de cache y conserva el flujo normal del endpoint.
- La invalidación completa de la cache es la granularidad inicial más segura porque evita depender de conocer todos los jugadores afectados por cada operación.
- La memoria local no se comparte entre instancias ni sobrevive a reinicios; PostgreSQL continúa siendo la fuente de verdad y un miss inicial es aceptable.
- Las operaciones de compra, venta y recálculo que completan exitosamente dejan sus cambios persistidos antes de disparar la invalidación; las operaciones fallidas no modifican el ranking.
- El umbral inicial de éxito para reducir lecturas repetitivas será 30%; podrá revisarse luego de la medición de línea base sin cambiar el contrato del endpoint.
- La carga fija deberá incluir como mínimo 1.000 solicitudes, al menos 50% repetidas exactamente, dos estrategias, el mismo dataset, duración, volumen, distribución de estrategias y parámetros, y el mismo orden o semilla de generación antes y después.

## Dependencies and Constraints

- Debe estar disponible el endpoint actual de ranking, su contrato y sus pruebas existentes para comparar respuestas.
- Debe existir acceso a la consulta de ranking, sus planes de ejecución e índices para realizar la línea base y revisar optimizaciones antes de introducir cache.
- Los flujos existentes de recálculo, compra, venta y cambio de estrategia deben permitir ejecutar la invalidación después de completar sus cambios.
- La configuración del servicio debe aceptar `RANKING_CACHE_TTL_MS` y los mecanismos de medición deben poder observar la carga y los tiempos sin agregar endpoints públicos.
- Quedan fuera de alcance Redis, cualquier almacenamiento distribuido, otros endpoints, cambios en las reglas del ranking, cambios en las estrategias y cambios del contrato público.

## Observability and Before/After Measurement

### Baseline before implementation

1. Fijar un perfil reproducible de al menos 1.000 solicitudes: al menos 50% repetidas exactamente, dos o más estrategias, dataset fijo, misma duración, volumen, distribución de estrategias y parámetros, y el mismo orden o semilla de generación.
2. Ejecutar `EXPLAIN ANALYZE` sobre la consulta actual, registrar tiempo de planificación, tiempo de ejecución, filas y lecturas relevantes, y revisar índices faltantes o innecesarios.
3. Ejecutar la carga sin cache y registrar `api_http_requests_total{route="/players/ranking"}`, lecturas a PostgreSQL, p50, p95 y p99 globales, p95 del subconjunto repetido, errores y códigos HTTP. Hits, misses, expiraciones, invalidaciones, entradas inválidas, fallas de cache y fallbacks deben registrarse como `N/A`, porque la cache todavía no existe; usar cero sólo si una métrica ya existente observa correctamente ese cero.
4. Documentar qué optimizaciones de consulta o índices se aplican antes de comparar la cache y cuáles se descartan, con su motivo.

### Measurement after implementation

Repetir exactamente el perfil baseline —mismo dataset, volumen, duración, distribución, parámetros y orden o semilla— con cache habilitada, separando al menos los siguientes estados:

| Estado | Resultado esperado | Medición mínima |
| --- | --- | --- |
| Hit | Respuesta equivalente sin lectura repetida | Conteo y p95 |
| Miss | Consulta normal y nueva entrada | Conteo, p95 y lecturas |
| Expiración | Datos actuales y reemplazo de entrada | Conteo y edad de la entrada |
| Invalidación | No se sirve la entrada anterior | Evento, motivo y tiempo hasta reconstrucción |
| Entrada inválida o falla | Fallback normal sin error visible | Conteo, causa y códigos de respuesta |

El informe antes/después MUST distinguir tres grupos: (a) baseline disponible —requests HTTP, lecturas PostgreSQL, p50/p95/p99, errores y códigos—; (b) métricas sólo disponibles con cache —hits, misses, expiraciones, invalidaciones, entradas inválidas, fallas y fallbacks—; y (c) métricas comparables antes/después —volumen, duración, dataset, semilla u orden, proporción de repetidas, lecturas, latencias, errores y códigos—. Las solicitudes de ranking se contabilizan filtrando la métrica HTTP existente por `route="/players/ranking"`. Las métricas de cache y los logs operativos no deben alterar el contrato ni exponer el contenido completo de una respuesta al consumidor.
