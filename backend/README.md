# Backend — Desarrollo de Aplicaciones

Backend del trabajo práctico de **Desarrollo de Aplicaciones** de la
**Universidad Nacional de Quilmes (UNQ)**.

Tecnologías: **NestJS**, **TypeScript**, **Swagger/OpenAPI**, **Jest**, **PostgreSQL/TypeORM** y **JWT**.

## Levantar el backend

Requisitos: **Node.js 22.11.0** y **npm 10 o superior**.

Desde esta carpeta:

```bash
npm ci
```

Copiá `.env.example` como `.env`, definí un `JWT_SECRET` de al menos 32 caracteres y generá
`CATALOG_REFRESH_API_KEY` con el módulo criptográfico nativo de Node.js:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

La API key operativa es una cadena base64url derivada de al menos 32 bytes aleatorios; la
configuración se valida sobre sus bytes UTF-8 y exige al menos 32 bytes. En ambientes no-test se
rechazan valores ausentes, vacíos, compuestos solo por espacios, con espacios laterales o iguales
a `change-me`, `changeme`, `your-api-key`, `your-secret`, `secret` o `test`. No guardes el valor
real en documentación ni en el repositorio.
`DATABASE_URL` es obligatoria y debe apuntar a una instancia PostgreSQL disponible.
La aplicación utiliza las migraciones para crear su esquema de persistencia.

```powershell
Copy-Item .env.example .env
npm.cmd run migration:run
npm.cmd start
```

Para desarrollar con reinicio automático:

```bash
npm run start:dev
```

- [Swagger](http://localhost:3000/docs)
- [Health](http://localhost:3000/health)
- [Metrics](http://localhost:3000/metrics) — métricas HTTP en formato Prometheus; la ruta no se registra a sí misma.
- `POST /auth/register` para crear una cuenta.
- `POST /auth/login` para obtener un JWT Bearer.
- `GET /auth/me` requiere `Authorization: Bearer <token>`.

El ranking utiliza una cache temporal en memoria local del proceso. `RANKING_CACHE_TTL_MS`
configura el TTL en milisegundos y por defecto vale `30000`; ausente, vacío o no numérico usa ese
valor y emite `console.warn`. Cero o un valor negativo deshabilita la cache sin warning de
configuración inválida. La cache se invalida después de recálculos, compras, ventas y cambios de
estrategia confirmados. Un miss, vencimiento o error del store consulta PostgreSQL y conserva el
contrato actual de `GET /players/ranking`; no requiere Redis ni otro servicio externo.

Después de aplicar las migraciones, el primer inicio crea el superadmin compartido con correo
`admin@gmail.com` y contraseña `admin`, tomando los valores de `.env.example`; los siguientes
inicios no modifican la cuenta. El registro público siempre crea cuentas con rol `usuario` y no
permite elegir un rol. Si el correo ya pertenece a un usuario común, el backend se niega a
promoverlo y no inicia.

## Catálogo base de jugadores

Después de ejecutar las migraciones, el backend expone:

- `GET /players`: devuelve jugadores persistidos localmente y no consulta proveedores externos.
- `GET /players/:id`: devuelve el detalle por el UUID interno del jugador.
- `GET /players/:id/quotes`: devuelve el historial de cotizaciones del jugador, más reciente primero.
  Acepta `page` (por defecto `1`) y `limit` (por defecto `20`, máximo `100`).
- `GET /players/ranking?estrategia=ataque_decisivo|creacion_tecnica`: devuelve el ranking de la última corrida de esa estrategia, ordenado por cotización descendente. Si se omite el filtro, usa la estrategia activa; cambiarlo no recalcula.
- `GET /quotes/strategies`: devuelve la última versión guardada de los pesos para cada estrategia,
  o la configuración inicial si todavía no hay versiones. Es exclusivo de superadmin.
- `POST /quotes/recalculate`: permite a un superadmin elegir `ataque_decisivo` o `creacion_tecnica`
  como estrategia activa y calcula ambas sincrónicamente desde las estadísticas locales. Puede
  incluir `pesosEstrategias` para ajustar las siete métricas disponibles (goles, asistencias, tiros,
  pases clave, regates, rating y faltas); cada estrategia debe sumar 100. Las faltas restan. Si los
  pesos difieren de la última versión, se crea una versión inmutable nueva; la corrida y el historial
  referencian esa versión. Las dos corridas se guardan juntas y se activa la elegida solo al completar
  todas las escrituras; una falla conserva la corrida activa anterior. Requiere
  `Authorization: Bearer <token>` de superadmin y no llama al scraper.
- `versiones_estrategia_cotizacion` guarda pesos y versiones inmutables; `recalculos_cotizacion`
  guarda una corrida por estrategia y versión; `recalculo_cotizacion_activo` es una fila única que
  apunta a la corrida y estrategia activas para las operaciones.
- Cada recálculo exitoso agrega ambas cotizaciones a `historial_cotizacion` y actualiza
  `cotizacion_vigente` (una fila por jugador y estrategia) dentro de la misma transacción. La tabla
  vigente conserva la corrida, estrategia y estadísticas usadas para cada valor actual.
- `POST /catalog/refresh?ligaCodigo=PL`: requiere un JWT Bearer y `X-API-Key` válidos e importa
  una liga, sus equipos y jugadores base desde Football-Data.org. La API key no se exige en las
  consultas de jugadores ni en los demás endpoints.
- `POST /orders/buy` y `POST /orders/sell`: requieren JWT Bearer, `Idempotency-Key` y un body
  `{ "idJugador": "<uuid>", "cantidadTokens": 1 }`. La compra transfiere tokens del superadmin
  al usuario; la venta los devuelve al superadmin. Ambas operaciones actualizan tokens,
  tenencias, saldos y auditoría de manera atómica.
- `GET /users/me/portfolio`: devuelve el saldo exacto, posiciones con costo promedio y valuación
  vigente, rendimiento estimado y las diez operaciones recientes. El usuario se identifica desde
  el JWT y no desde un ID enviado por el cliente.

## Métricas HTTP

`GET /metrics` responde en formato compatible con Prometheus y expone requests totales, errores
4xx/5xx y duración por método, ruta normalizada y estado. No usa JWT local; en producción, la
protección de este endpoint queda delegada a la red o al gateway. Para el ranking, las solicitudes
se filtran con `api_http_requests_total{route="/players/ranking"}` y se agregan eventos de cache
(`hit`, `miss`, `expired`, `invalid`, `invalidation`, `error`, `fallback`) y lecturas al repository.
Las métricas no se persisten dentro de la API; Prometheus conserva las series scrapeadas.

## Dashboard local

Para levantar Prometheus y Grafana junto con la API:

```bash
docker compose up --build -d postgres api prometheus grafana
```

- Grafana: <http://localhost:3001> (`admin`/`admin` por defecto; usar `GRAFANA_ADMIN_PASSWORD` para cambiarlo).
- Prometheus: <http://localhost:9090>.
- Dashboard: carpeta `API`, dashboard `Football Player Market - API HTTP`.

Prometheus consulta `api:3000/metrics` cada 15 segundos y Grafana recibe el datasource y el
dashboard automáticamente. Las credenciales por defecto son solo para desarrollo local.

La venta al superadmin requiere que este tenga créditos disponibles para recomprar; una venta no
crea créditos cuando el fondo no alcanza. Las migraciones `1790275843000-CreateOrdenesCompra` y
`1790275844000-CreateTransaccionesMercado` crean las tablas append-only de órdenes, transacciones
y auditorías del mercado. La migración
`1790275845000-BackfillSaldoInicialUsuarios` acredita 1.000 créditos a usuarios comunes antiguos
que todavía no tengan una fila de saldo; `1790275846000-RepairInitialSaldoWithoutOperations`
repara saldos en cero de usuarios sin operaciones previas. Ninguna de las migraciones acredita al
superadmin ni vuelve a cargar cuentas con compras o ventas registradas.

Para actualizar el catálogo, configurá `FOOTBALL_DATA_API_TOKEN` en el `.env` raíz. La URL,
las competencias y el intervalo entre requests se pueden revisar en `.env.example`. La
fuente externa se usa solo durante el refresh; si no está disponible, las lecturas locales
siguen funcionando. WhoScored y las estadísticas pertenecen a una segunda especificación.

En PowerShell, si se bloquea `npm.ps1`, usar `npm.cmd` en lugar de `npm`.
