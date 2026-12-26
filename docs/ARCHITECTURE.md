# Arquitectura de NioSports Pro

Estado al 25 de diciembre de 2026. La página es solo de NBA. Describe lo que existe en el código; lo pendiente está marcado como tal.

## 1. Vista general

```
Navegador (SvelteKit, Svelte 5)
   │  páginas públicas: /, /sports/nba (partidos, tendencias, estadísticas, clasificación, /jugador/[id], /partido/[id]),
   │                     /transparencia, /verificar, /methodology, /pricing, /legal
   │  páginas con cuenta: /today, /sports/nba/props, /sports/nba/puntos, /predictions, /bankroll, /account
   ▼
Servidor (funciones Vercel, Node 24)  ── src/routes/api/*
   ├─ identidad: token de Firebase verificado en servidor (src/lib/server/identity.js)
   ├─ permisos: plan desde billing_accounts (entitlements.js) + interruptor premium (access.js)
   ├─ datos NBA: calendario, resultados, box scores y líneas (src/lib/server/nba-*.js, odds-cache.js)
   ├─ modelos: src/lib/models (probabilidades), src/lib/stats (calibración)
   ├─ sellado: src/lib/integrity + src/lib/server/seals.js + OpenTimestamps
   └─ analista IA: src/lib/ai (desactivado sin clave)
   ▼
Supabase (PostgreSQL) — acceso solo con la clave de servicio desde el servidor; RLS sin políticas = clientes sin acceso.
```

Tareas programadas (`vercel.json`): `/api/cron/daily` dos veces al día (10:10 y 16:40 UTC). Ejecuta en paralelo, con plazo y registro propios por paso: anclajes pendientes, estado de los box scores, resultados finales, temporadas anteriores y, al final, el sellado de la edición del día. El propietario puede lanzarla con `/api/ops/sync`. Los box scores de la NBA llegan desde el script del PC del propietario (los servidores de la NBA rechazan peticiones desde la nube).

## 2. Módulos

| Carpeta | Responsabilidad |
|---|---|
| `src/lib/server/daily.js` | Tarea diaria: pasos independientes con plazos |
| `src/lib/server/ingest-runs.js` | Registro de cada sincronización en `ingest_runs` |
| `src/lib/server/data-audit.js` | Comprobación diaria de los datos (función SQL `nba_data_audit`): box scores contra resultados finales y contra sus propias sumas. Solo avisa, en «Estado del sistema» |
| `src/lib/server/nba-ingest.js` | Validación de los box scores que envía el PC del propietario |
| `src/lib/server/bdl.js`, `nba-box.js`, `nba-players.js` | Consultas del plan ALL-STAR de balldontlie: estadísticas en vivo y finales, y a qué jugador nuestro corresponde cada uno |
| `src/lib/server/nba-injuries.js` | Parte de lesiones: una copia para toda la web y el registro de cada día |
| `src/lib/server/nba-results.js` | Resultados finales y temporadas anteriores |
| `src/lib/server/odds-cache.js` | Líneas de mercado con caché y reserva de créditos |
| `src/lib/server/nba-schedule.js` | Una copia cacheada del calendario NBA para toda la web |
| `src/lib/server/signal-edition.js`, `signal-results.js` | Construcción y sellado de la edición; resultados oficiales y anulaciones |
| `src/lib/server/dashboard.js` | Datos del panel Hoy en una sola petición |
| `src/lib/bankroll/metrics.js` | Acierto, yield y ROI con definiciones explícitas |
| `src/lib/nba/` | Lógica NBA pura: props, lectura por reglas, señales, temporada, tendencias, días y frescura de los datos |
| `src/lib/models/nba-props-model.js` | Modelo probabilístico de props vigente (`nba-props-coefficients.json` guarda los coeficientes) |
| `src/lib/models/nba-games-model.js` | Modelo de partidos: ganador, margen, total y puntos por equipo y periodo |
| `src/lib/server/nba-forecast.js` | Calcula los pronósticos de una jornada una sola vez y los guarda en `provider_cache` |
| `src/lib/trends/` | Contrato y textos de las tendencias |
| `src/lib/product/` | Navegación, textos de cada página, equipos, redirecciones y estado del sistema |
| `src/lib/stats/` | Distribuciones, Wilson, Brier, log loss, curva de calibración, Platt, historial público |
| `src/lib/integrity/` | JSON canónico y cadena SHA-256 (se ejecuta igual en navegador y servidor) |
| `src/lib/ai/` | Ficha de datos, verificador de afirmaciones, cliente del analista |
| `src/lib/bankroll/responsible.js` | Límites, enfriamiento, pausas, alertas de riesgo |

## 3. Base de datos (tablas principales)

| Tabla | Contenido | Escritura |
|---|---|---|
| `nba_player_games` | box score por jugador y partido (clave natural `game_id, player_id`) | ingesta con `INGEST_SECRET`; upsert idempotente |
| `nba_player_links` | identificador de balldontlie → identificador del jugador | función `nba_link_players`; el primer vínculo se conserva |
| `nba_injury_reports` | qué decía el parte de lesiones cada día y desde cuándo | servidor |
| `nba_signal_editions` | edición diaria de señales | solo inserción; trigger impide cambios |
| `prediction_seals` | cadena de sellos SHA-256 (texto canónico exacto, huella, huella previa) | solo inserción; el trigger recalcula la huella, exige el orden y el sellado antes del primer partido |
| `prediction_seal_anchors` | pruebas OpenTimestamps (.ots) | solo inserción |
| `ingest_runs` | historial de sincronizaciones | solo inserción |
| `bankroll_wallets`, `bankroll_tickets`, `ledger_entries` | registro contable personal | funciones `bankroll_apply` / `bankroll_snapshot` |
| `bankroll_limits`, `bankroll_limit_events` | límites responsables y su historial | servidor; eventos solo inserción |
| `provider_cache` | cachés de proveedores con fecha | servidor |
| `web_vitals`, `app_errors` | observabilidad propia | `telemetry_insert` con límite |
| `billing_accounts`, `billing_events` | suscripciones (Whop) | webhooks firmados |

Migraciones versionadas en `supabase/migrations/` con el mismo número de versión que en el proyecto Supabase. Las de sellado, ingesta y límites tienen pruebas en PGlite (`tests/unit/*-database.test.js`).

`nba_results` (24/12/2026): resultados finales con puntos por cuarto de balldontlie. Los escribe `nba-results.js` desde la tarea diaria y, como máximo cada 15 minutos, al abrir Partidos o Estadísticas. Alimenta clasificación, puntos de equipo y previas; las estadísticas de jugadores siguen viniendo de `nba_player_games`. Toda consulta que pueda superar 1.000 filas debe pasar por `paged.js`.

`nba_complete_player_games` (25/12/2026, vista solo para el servidor): partidos con los dos equipos guardados, al menos 235 minutos por equipo y los puntos del resultado final, si ya consta en `nba_results`. Props, modelo, señales, liquidación y estadísticas leen de esta vista, no de `nba_player_games`; así un envío hecho durante los partidos no los contamina. Las filas incompletas se conservan y el partido aparece solo cuando llega completo.

## 4. Modelos NBA

### `nba-props@2.0.0`: once mercados de jugador

Puntos, rebotes, asistencias, triples, pérdidas, robos, tapones y los combinados PRA, PR, PA y RA.

1. Medias ponderadas exponenciales (vidas medias de 3, 8, 20 y 60 partidos) de la estadística, los minutos y, donde hay puntos o triples, el volumen de tiro.
2. Contexto: lo que permite el rival, el ritmo de ambos equipos respecto a la liga y si juega en casa.
3. Compañeros ausentes: producción de los habituales que faltaron al último partido frente a la que faltaba cuando el jugador construyó sus medias. No es un parte de lesiones.
4. Regresión de Poisson con regularización → valor esperado; binomial negativa → P(más/menos/empate) para cualquier línea e intervalo del 80 %.
5. Corrección por los últimos 14 días: lo ocurrido frente a lo pronosticado en toda la liga.
6. Recalibración de Platt ajustada con pronósticos de partidos que la regresión no había visto.

Prueba del 20/10 al 23/12/2026 (8.131 casos, reentrenando cada mes). «Anterior» es el método de la 1.1.0 con los mismos datos:

| Mercado | Brier | Anterior | Mejora sobre tasa base |
|---|---|---|---|
| Puntos | 0,2356 | 0,2396 | 4,8 % |
| Rebotes | 0,2277 | 0,2284 | 6,8 % |
| Asistencias | 0,2244 | 0,2263 | 6,7 % |
| Triples | 0,2016 | 0,2025 | 10,7 % |
| Pérdidas | 0,2185 | 0,2191 | 7,4 % |
| Robos | 0,2066 | 0,2071 | 8,1 % |
| Tapones | 0,1778 | 0,1779 | 8,1 % |
| PRA | 0,2358 | 0,2395 | 5,0 % |
| PR | 0,2366 | 0,2401 | 4,5 % |
| PA | 0,2352 | 0,2395 | 5,1 % |
| RA | 0,2325 | 0,2339 | 5,7 % |

Los once superan a la regla de los últimos 10 partidos (intervalo del 95 % por encima de cero). En tapones no hay mejora concluyente sobre el método anterior. La corrección del punto 5 se eligió viendo esta temporada: parte de esa mejora puede ser optimista.

**Estado: en prueba.** El 20/12/2026, único día con líneas guardadas y jugado (125 jugadores), las casas fueron más precisas: Brier 0,250 frente a 0,278. No presentar el modelo como ventaja hasta que supere a las casas con una muestra amplia.

### `nba-games@1.0.0`: ganador, margen, total y puntos por equipo

Para el partido, la primera mitad y cada cuarto. Ataque y defensa de cada equipo, ventaja de local y partidos en días seguidos, por regresión regularizada en la que lo reciente pesa más (vida media de 70 días). Solo necesita `nba_results`: no depende del envío desde el PC.

Prueba del 26/10 al 23/12/2026 (404 partidos, coeficientes de temporadas anteriores): acierta al ganador en el 65,3 % (63,5 % eligiendo el mejor balance), Brier 0,220 frente a 0,252 de la ventaja media de local. Mejora demostrada frente al promedio de la liga: margen y puntos del visitante en el partido, y margen del 2.º cuarto. **Sin mejora demostrada: el total del partido y casi todos los mercados de mitades y cuartos**; la página lo marca con un asterisco. En los puntos del local del primer cuarto fue peor que el promedio. Aún no se ha comparado con las casas.

### Mercados que no se publican

- Props de jugador por cuarto o mitad, primer canasto, doble-doble: no hay datos por periodo ni medición propia.
- Cualquier ajuste por lesiones o alineación confirmada: no hay proveedor contratado. Es la mejora con más potencial.

### Regenerar

Entrenamiento, prueba y producción usan las mismas funciones.

- Props: guardar el texto de `select nba_model_rows('2025-10-01', '<día siguiente al último>')` y `node scripts/train-nba-props.mjs filas.csv --cuts 2026-10-01,2026-11-01,2026-12-01 --lines lineas.json --write`.
- Partidos: exportar `nba_results` a JSON y `node scripts/train-nba-games.mjs resultados.json --cut 2026-10-01 --write`.

**Señales (`reading-model-v4`)**: lectura favorable, probabilidad del modelo ≥ 55 % y, desde la v3, al menos tres casas con línea (una sola puede ser un valor atípico). Desde la v4 (26/12/2026):

- Local, visitante, rival y media de minutos se cuentan sobre **toda la temporada actual**. Antes salían de los últimos 20 partidos, a veces con partidos de la temporada anterior, sin decirlo. Los textos ya sellados no se editan: la página añade su alcance real (`partialScope`).
- Un partido con menos de la mitad de los minutos habituales sigue contando, se avisa, y ni la forma ni el promedio pesan si sin él dicen otra cosa.
- La línea es siempre una que alguna casa ofrece (`src/lib/nba/lines.js`).

Medición del 26/12/2026 (partidos del 20/10 al 25/12, contra la línea propia, con el modelo reentrenado cada mes y los mismos datos en ambas columnas):

| | v4 | v3 |
| --- | --- | --- |
| Regla y modelo | 68,4 % (n = 570; IC 95 %: 64,9 a 72,1) | 70,2 % (n = 655; 67,2 a 73,2) |
| Solo la regla | 59,4 % (n = 625; 55,4 a 63,0) | 63,1 % (n = 696; 59,6 a 66,8) |

La diferencia con el modelo, por jornadas, es de -1,8 puntos (IC 95 %: -4,3 a +0,8): la muestra no demuestra que la v4 acierte menos, ni que acierte más. La v4 se adoptó porque sus cifras son las reales, no por acierto; repetir la medición con más jornadas antes de tocar los pesos. **Esa línea es más fácil que la de las casas: nada de esto demuestra rentabilidad.**

**Comparación con el mercado**: `nba_player_lines` (puntos de jugador) y `nba_game_lines` (ganador, hándicap y total) guardan, sin edición posible, cada línea comprada. Créditos de The Odds API: 3 por actualización de partidos cada 12 horas y 1 por partido y día para los jugadores; caben en los 500 gratuitos al mes.

La IA no produce probabilidades: solo explica una ficha de datos y su texto pasa por `verifyAnalysis` (cifras con fuente, fechas registradas, sin lesiones sin dato, sin lenguaje de certeza ni causalidad).

## 4 bis. Tendencias (`src/lib/trends`, `src/lib/nba/trends.js`)

- Página `/sports/nba/tendencias`, API `/api/nba/trends?home=&visitor=&day=0|1`. Registro común en `src/lib/trends/contract.js`; textos por clave en `src/lib/i18n/{es,en}/tendencias.js`.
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

## 4 ter. Mercado de puntos (`TeamGameAnalysis`, `src/lib/nba/team-analysis.js`)

- Con un partido elegido, la página ocupa todo el ancho: tres mercados (total y puntos de cada equipo), los 20 últimos partidos, lectura a favor y en contra, motivos del modelo (`explainMarket`: suma exacta del pronóstico), puestos de ataque y defensa, periodos y enfrentamientos. Con todos, una tarjeta breve por partido.
- Datos: `/api/nba/props` (sesión) y `/api/nba/context?game=<id>` (público): temporada de ambos equipos, puestos en la liga, descanso y últimos 10 enfrentamientos.
- Línea de cada equipo: «Implícita», calculada con el total y el hándicap de las casas (`impliedLines`). La «Ref.» sale de la mediana de los propios últimos 10, así que su L10 ronda el 50 % por construcción: solo se usa si no hay líneas.
- Peso de cada dato: `scripts/measure-team-lines.sql` → `team-line-evidence.json` (4.007 partidos, 18/10/2022 al 25/12/2026, equipos con 15+ partidos previos, línea neutra hecha con promedios anteriores). Cuenta a favor o en contra solo si sus casos parecidos pasaron del 52,4 %, el equilibrio a cuota 1,91.

| Dato | 60 % o más por encima | 40 % o menos |
|---|---|---|
| Total: últimos 20 de ambos | supera el 56,5 % | supera el 38,5 % |
| Total: enfrentamientos directos | 51,4 % | 45,8 % |
| Equipo: su L10 | 51,6 % | 47,2 % |
| Equipo: lo que permite el rival en L10 | 53,0 % | 46,2 % |
| Equipo: de local / de visitante | 52,6 % | 46,3 % |
| Equipo: sus partidos en la misma sede | 51,1 % | 48,5 % |
| Equipo: enfrentamientos directos | 49,3 % | 47,8 % |

- Límites: no son líneas de casas, que ya descuentan parte de esto; los bloques se solapan entre sí y no se suman; medido solo en partidos completos. No demuestra rentabilidad.

## 5. Sellado y verificación

- Texto exacto = JSON canónico (RFC 8785) con esquema, edición, modelo, datos usados, entradas y huella previa. Huella = SHA-256 del texto.
- La base de datos recalcula la huella al insertar, impone la cadena (`prevHash` = última huella) y que el sello sea anterior al primer partido (salvo registros marcados `backfilled`).
- Compromiso-revelación: la huella es pública al instante; el contenido se muestra después del último partido de la edición.
- Los pronósticos de fútbol sellados antes de que la página fuera solo de NBA siguen en la cadena y se pueden verificar; `/transparencia` calcula el acierto solo con los de NBA y dice cuántos otros hay.
- `/verificar` recalcula todas las huellas en el navegador con Web Crypto y permite descargar el texto y la prueba `.ots`.
- OpenTimestamps ancla cada huella en Bitcoin a través de calendarios públicos; la prueba se verifica con `ots verify`.

**Límites criptográficos documentados**: (1) hasta que un anclaje se confirma en Bitcoin (horas), la prueba de fecha depende de nuestra base de datos; un administrador con acceso total podría reescribir la cadena completa antes del anclaje. (2) SHA-256 prueba integridad, no calidad del pronóstico. (3) El primer registro (2/11/2026) se selló retroactivamente y está marcado como tal.

## 6. Seguridad

- Identidad verificada en servidor; nunca se acepta un `userId` del cuerpo.
- Restricciones premium aplicadas en servidor (`gateEdition`), interruptor `PREMIUM_GATING_ENABLED`.
- Límites del bankroll comprobados en servidor antes de registrar un ticket.
- Registros de solicitudes a proveedores con claves ocultas; ninguna clave en el cliente ni en el repositorio.

## 7. Pruebas

`npx vitest run` (unitarias, API, base de datos en PGlite, modelo reproducible), `npx vitest run --config vitest.ui.config.js` (componentes), `npm run check`, `npm run build`. Accesibilidad con axe-core (WCAG 2.2 AA) sobre las páginas en ambos temas.
