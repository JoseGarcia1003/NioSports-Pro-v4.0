# Arquitectura de NioSports Pro

Estado al 7 de noviembre de 2026. Describe lo que existe en el código; lo pendiente está marcado como tal.

## 1. Vista general

```
Navegador (SvelteKit, Svelte 5)
   │  páginas públicas: /, /verificar, /transparencia, /deportes, /legal
   │  páginas con cuenta: /today, /sports/nba/*, /predictions, /bankroll, /account
   ▼
Servidor (funciones Vercel, Node 24)  ── src/routes/api/*
   ├─ identidad: token de Firebase verificado en servidor (src/lib/server/identity.js)
   ├─ permisos: plan desde billing_accounts (entitlements.js) + interruptor premium (access.js)
   ├─ datos deportivos: adaptadores por proveedor (src/lib/sports)
   ├─ modelos: src/lib/models (probabilidades), src/lib/stats (calibración)
   ├─ sellado: src/lib/integrity + src/lib/server/seals.js + OpenTimestamps
   └─ analista IA: src/lib/ai (desactivado sin clave)
   ▼
Supabase (PostgreSQL) — acceso solo con la clave de servicio desde el servidor; RLS sin políticas = clientes sin acceso.
```

Tareas programadas (`vercel.json`): `/api/cron/daily` dos veces al día (10:10 y 16:40 UTC). Ejecuta en paralelo, con plazo y registro propios por paso: calendarios de los 4 deportes, anclajes pendientes, estado de los box scores y, al final, el sellado de la edición del día. El propietario puede lanzarla con `/api/ops/sync`. Los box scores de la NBA llegan desde el script del PC del propietario (los servidores de la NBA rechazan peticiones desde la nube).

## 2. Módulos

| Carpeta | Responsabilidad |
|---|---|
| `src/lib/sports/config.js` | Deportes, mercados, proveedores por tipo de dato y política de frescura |
| `src/lib/sports/providers/` | Un adaptador por proveedor: variables necesarias, límites, `schedule()` → contrato normalizado, `verified` |
| `src/lib/sports/core/` | HTTP resiliente, contratos y validación, deduplicación, caché, frescura |
| `src/lib/sports/registry.js` | Matriz de preparación (conectado / en verificación / pendiente de credenciales) |
| `src/lib/server/sync.js` | Sincronización con conmutación de proveedor y registro en `ingest_runs` |
| `src/lib/server/daily.js` | Tarea diaria: pasos independientes con plazos |
| `src/lib/server/nba-schedule.js` | Una copia cacheada del calendario NBA para toda la web |
| `src/lib/server/signal-edition.js`, `signal-results.js` | Construcción y sellado de la edición; resultados oficiales y anulaciones |
| `src/lib/sports/{football,mlb,tennis}/` | Lectura de cada fuente, réplica de la historia, cruces y tendencias (funciones puras) |
| `src/lib/server/{football,mlb,tennis}.js` | Vistas de cada sección; unen los archivos de `sports-data/` con la copia diaria |
| `src/lib/server/wikipedia-refresh.js` | Actualización diaria de fútbol y tenis con controles antes de guardar |
| `src/lib/server/dashboard.js` | Datos del panel Hoy en una sola petición |
| `src/lib/bankroll/metrics.js` | Acierto, yield y ROI con definiciones explícitas |
| `src/lib/nba/` | Lógica NBA existente: props, lectura por reglas, señales, temporada |
| `src/lib/models/nba-props-model.js` | Modelo probabilístico de props vigente (`nba-props-coefficients.json` guarda los coeficientes) |
| `src/lib/models/nba-points.js` | Modelo de puntos anterior; solo se usa como referencia en la evaluación |
| `src/lib/stats/` | Distribuciones, Wilson, Brier, log loss, curva de calibración, Platt, historial público |
| `src/lib/integrity/` | JSON canónico y cadena SHA-256 (se ejecuta igual en navegador y servidor) |
| `src/lib/ai/` | Ficha de datos, verificador de afirmaciones, cliente del analista |
| `src/lib/bankroll/responsible.js` | Límites, enfriamiento, pausas, alertas de riesgo |

Añadir un proveedor: escribir su adaptador en `providers/index.js`, listarlo en `config.js` y añadir su prueba. Ninguna página ni modelo cambia.

## 3. Base de datos (tablas principales)

| Tabla | Contenido | Escritura |
|---|---|---|
| `nba_player_games` | box score por jugador y partido (clave natural `game_id, player_id`) | ingesta con `INGEST_SECRET`; upsert idempotente |
| `nba_signal_editions` | edición diaria de señales | solo inserción; trigger impide cambios |
| `prediction_seals` | cadena de sellos SHA-256 (texto canónico exacto, huella, huella previa) | solo inserción; el trigger recalcula la huella, exige el orden y el sellado antes del primer partido |
| `prediction_seal_anchors` | pruebas OpenTimestamps (.ots) | solo inserción |
| `ingest_runs` | historial de sincronizaciones | solo inserción |
| `bankroll_wallets`, `bankroll_tickets`, `ledger_entries` | registro contable personal | funciones `bankroll_apply` / `bankroll_snapshot` |
| `bankroll_limits`, `bankroll_limit_events` | límites responsables y su historial | servidor; eventos solo inserción |
| `provider_cache` | cachés de proveedores con fecha | servidor |
| `web_vitals`, `app_errors` | observabilidad propia | `telemetry_insert` con límite |
| `billing_accounts`, `billing_events` | suscripciones (Stripe) | webhooks firmados |

Migraciones versionadas en `supabase/migrations/` con el mismo número de versión que en el proyecto Supabase. Las de sellado, ingesta y límites tienen pruebas en PGlite (`tests/unit/*-database.test.js`).

`nba_results` (24/12/2026): resultados finales con puntos por cuarto de balldontlie. Los escribe `nba-results.js` desde la tarea diaria y, como máximo cada 15 minutos, al abrir Partidos o Estadísticas. Alimenta clasificación, puntos de equipo y previas; las estadísticas de jugadores siguen viniendo de `nba_player_games`. Toda consulta que pueda superar 1.000 filas debe pasar por `paged.js`.

`nba_complete_player_games` (25/12/2026, vista solo para el servidor): partidos con los dos equipos guardados, al menos 235 minutos por equipo y los puntos del resultado final, si ya consta en `nba_results`. Props, modelo, señales, liquidación y estadísticas leen de esta vista, no de `nba_player_games`; así un envío hecho durante los partidos no los contamina. Las filas incompletas se conservan y el partido aparece solo cuando llega completo.

## 4. Modelo `nba-props@1.1.0`

1. Medias ponderadas exponenciales (vidas medias de 3, 8, 20 y 60 partidos) de la estadística, los minutos y, en puntos y triples, el volumen de tiro.
2. Contexto: lo que permite el rival y el ritmo de ambos equipos respecto a la liga, y si juega en casa.
3. Regresión de Poisson con regularización → valor esperado; binomial negativa → P(más/menos/empate) para cualquier línea e intervalo del 80 %.
4. Recalibración de Platt ajustada con pronósticos de partidos que la regresión no había visto.

Entrenamiento, prueba y producción usan las mismas funciones (`src/lib/models/nba-props-model.js`); los datos llegan de `nba_model_player_history` y `nba_model_team_games`. Regenerar: exportar `nba_player_games` y ejecutar `node scripts/train-nba-props.mjs filas.json --cuts 2026-11-01,2026-12-01 --lines lineas.json --write`.

**Estado: en prueba.** El 20/12/2026, único día con líneas guardadas (125 jugadores), las casas fueron más precisas: Brier 0,250 frente a 0,277. Las señales de la política vigente, simuladas ese día con la versión 1.0.0, acertaron 4 de 12. No presentar el modelo como ventaja hasta que supere a las casas con una muestra amplia.

Del 01/11 al 23/12/2026 (6.480 casos, reentrenando cada mes): puntos, Brier 0,2387 frente a 0,2409 del modelo anterior; señales contra la línea propia, 69,4 % (n = 529) frente a 60,2 % (n = 561). La versión 1.1.0 solo reentrena: la 1.0.0 daba demasiados «más de» (51 % previsto, 47 % real).

Historial de la versión 1.0.0. Prueba del 19/02 al 12/04/2026 (7.167 casos por estadística; variables elegidas con partidos anteriores al 15/02): en puntos, Brier 0,2371 frente a 0,2438 de `nba-points@1.0.0` y 0,2537 de la regla L10; mejora sobre la tasa base 5,1 % (antes 2,4 %). Del 20 al 31/10/2026 (1.594 casos) no mejora al anterior en puntos (0,2346 frente a 0,2307; la diferencia no es concluyente). Descartado por no aportar en validación: descanso, cambio de equipo, variabilidad de minutos y árboles potenciados.

**Señales (`reading-model-v2`)**: además de la lectura favorable se exige una probabilidad del modelo ≥ 55 % y se ordena por ella. En la misma prueba acertaron 71,9 % (n = 623) frente a 62,8 % (n = 624) de la selección anterior; en octubre, 71,3 % (n = 115) frente a 75,6 % (n = 123), sin diferencia concluyente. **La línea de esas pruebas es propia y más fácil que la de las casas: nada de esto demuestra rentabilidad.**

**Comparación con el mercado**: `nba_player_lines` guarda, sin edición posible, cada línea comprada. Antes solo existía la última copia en `provider_cache`, así que no hay historial anterior al 24/12/2026.

La IA no produce probabilidades: solo explica una ficha de datos y su texto pasa por `verifyAnalysis` (cifras con fuente, fechas registradas, sin lesiones sin dato, sin lenguaje de certeza ni causalidad).

## 4 bis. Tendencias (`src/lib/trends`, `src/lib/nba/trends.js`)

- Página `/sports/nba/tendencias`, API `/api/nba/trends?home=&visitor=&day=0|1`. Registro común a todos los deportes en `src/lib/trends/contract.js`; textos por clave en `src/lib/i18n/{es,en}/tendencias.js`.
- Cada tendencia compara al jugador o equipo **consigo mismo** fuera de la condición y en la misma temporada, guarda todos sus partidos, corrige por el número de comparaciones (Benjamini-Hochberg por tipo y partido) y ofrece una cifra «esperable» = habitual + diferencia × n / (n + k).
- `k` y `repeats` se miden, no se eligen: `scripts/measure-nba-trends.mjs` compara lo visto primero con lo ocurrido después y escribe `src/lib/nba/trend-evidence.json`. Un tipo se considera repetible si conserva al menos el 25 % de la diferencia y su intervalo del 95 % no incluye el cero; si no, nunca pasa de «dato histórico».
- Medición del 24/12/2026 (1.676 partidos, 2025-26 y 2026-27):

| Tipo | Diferencia que se conserva | Intervalo 95 % | ¿Se repite? |
|---|---|---|---|
| Compañero sin la figura | 45 % | 33–56 % | Sí |
| Equipo sin la figura | 39 % | 17–60 % | Sí |
| Equipo contra un rival | 20 % | 1–39 % | No alcanza el umbral |
| Ventaja propia de local | 13 % | −9–30 % | No |
| Jugador contra un rival | 5 % | 1–8 % | No |

- Límites: dos temporadas; ausencia = no jugó (incluye descansos); sin parte de lesiones; asociación, no causa. La medición no publica probabilidades ni alimenta el modelo.
- Repetir la medición cuando `nba_results` tenga las cinco temporadas anteriores, que `syncPastResults` carga sola (tarea diaria, visitas a la página y `/api/cron/nba-history`, 12 veces al día con cuatro peticiones; no hace nada cuando están completas y entonces se puede quitar de `vercel.json`). Exportar filas a CSV con la cabecera indicada en el script.
- Color y posición: solo las tendencias que se repiten llevan color y quedan a la vista; las demás son grises y se agrupan (`TrendRow.svelte`, `TrendList.svelte`).
- Son públicas `/api/nba/stats`, `/api/nba/trends` y `/api/nba/context`, con caché compartida y sin datos de la cuenta. Props, señales y bankroll exigen identidad.
- Los box scores incompletos (menos de 235 minutos por equipo o puntos distintos del resultado final) se excluyen.

## 4 ter. Fútbol, béisbol y tenis

Cada deporte tiene las mismas cinco secciones (`src/lib/product/sport-sections.js`): partidos, tendencias, jugadores, estadísticas y clasificación (ranking en tenis). Son páginas públicas, en español e inglés.

| Deporte | Modelo | Ajustes fijados con | Prueba fuera de muestra (pérdida logarítmica, modelo / referencia) | Acierta el favorito |
|---|---|---|---|---|
| Fútbol | `football-goals@1.0.0`: ataque, defensa y localía | 2021-2023 | 2024: 0,991 / 1,074 · 2025: 0,997 / 1,071 · 2026 en curso: 0,996 / 1,069 | 51-52 % (tres resultados) |
| MLB | `mlb-runs@1.0.0`: bateo, abridor, relevo y estadio | 2022-2024 | 2025: 0,682 / 0,690 · 2026: 0,687 / 0,692 | 55 % |
| Tenis | `tennis-elo@1.0.0`: nivel por superficie | 2018-2022 | 2023: 0,625 / 0,651 · 2024: 0,620 / 0,650 · 2025: 0,627 / 0,654 · 2026: 0,619 / 0,649 | 64-65 % |

Ninguno se ha comparado con cuotas: superar a la referencia no demuestra ventaja sobre las casas. Evaluaciones completas en `src/lib/models/evaluations/`.

**Qué se repite.** Se mide cuánto de una diferencia queda en los partidos siguientes (`scripts/sports/repeatability.mjs`; resultados en `trend-evidence.json` de cada deporte). Se repiten el efecto del estadio en MLB (41 %), el lado del lanzador como efecto de grupo y la superficie en tenis (27 %). No se repiten el historial entre dos rivales, la racha, las ausencias ni los desempates: se muestran como dato histórico y no cambian la estimación.

**Datos.** `src/lib/server/sports-data/` contiene archivos que se sirven con la web. Los de fútbol (resultados de la temporada) y tenis derivan de Wikipedia y se comparten bajo CC BY-SA 4.0; los de MLB, de Retrosheet, con su aviso visible. Reconstrucción:

```
NODE_USE_ENV_PROXY=1 node scripts/sports/fetch-wikipedia.mjs <carpeta> <títulos.txt>
node scripts/sports/build-football.mjs <openfootball> <páginas>
node scripts/sports/build-tennis.mjs <temporadas y cuadros> <rankings> [--grid]
node scripts/sports/build-mlb.mjs <retrosheet> && node scripts/sports/train-mlb.mjs <retrosheet>/seasons
```

Hay que hacerlo una vez por temporada: en enero (Brasil y tenis), en julio o agosto (ligas europeas) y tras publicarse Retrosheet (MLB). Los cuadros de tenis dan la semana del torneo, no el día: las rondas se reparten para conservar el orden.

**Sellado.** `src/lib/server/match-editions.js`, en la tarea diaria y después de leer Wikipedia, sella cada partido una sola vez en `football:match_result:<día>` y `tennis:match_winner:<día>`.

- Fútbol: partidos que empiezan entre 20 y 50 horas después. Se omite una liga con más de tres resultados atrasados.
- Tenis: solo los primeros partidos de cada jugador en un cuadro que aún no puede haber empezado, porque los cuadros no traen la hora. Las rondas siguientes no se sellan.
- El acierto se compara con una regla simple (`src/lib/stats/match-settle.js`) y se publica por deporte y por semana en `/transparencia`. MLB se sellará cuando haya calendario verificado.

## 5. Sellado y verificación

- Texto exacto = JSON canónico (RFC 8785) con esquema, edición, modelo, datos usados, entradas y huella previa. Huella = SHA-256 del texto.
- La base de datos recalcula la huella al insertar, impone la cadena (`prevHash` = última huella) y que el sello sea anterior al primer partido (salvo registros marcados `backfilled`).
- Compromiso-revelación: la huella es pública al instante; el contenido se muestra después del último partido de la edición.
- `/verificar` recalcula todas las huellas en el navegador con Web Crypto y permite descargar el texto y la prueba `.ots`.
- OpenTimestamps ancla cada huella en Bitcoin a través de calendarios públicos; la prueba se verifica con `ots verify`.

**Límites criptográficos documentados**: (1) hasta que un anclaje se confirma en Bitcoin (horas), la prueba de fecha depende de nuestra base de datos; un administrador con acceso total podría reescribir la cadena completa antes del anclaje. (2) SHA-256 prueba integridad, no calidad del pronóstico. (3) El primer registro (2/11/2026) se selló retroactivamente y está marcado como tal.

## 6. Seguridad

- Identidad verificada en servidor; nunca se acepta un `userId` del cuerpo.
- Restricciones premium aplicadas en servidor (`gateEdition`), interruptor `PREMIUM_GATING_ENABLED` desactivado durante la beta.
- Límites del bankroll comprobados en servidor antes de registrar un ticket.
- Registros de solicitudes a proveedores con claves ocultas; ninguna clave en el cliente ni en el repositorio.
- Pendiente del propietario: rotar las claves expuestas en el pasado.

## 7. Pruebas

`npx vitest run` (unitarias, API, base de datos en PGlite, modelo reproducible), `npx vitest run --config vitest.ui.config.js` (componentes), `npm run check`, `npm run build`. Accesibilidad con axe-core (WCAG 2.2 AA) sobre las páginas en ambos temas.
