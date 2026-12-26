# Proveedores de datos y claves — NioSports Pro

Estado al 25 de diciembre de 2026. Dice de dónde sale cada dato de la NBA, dónde entra cada credencial y qué comprobar al activar un proveedor.

Regla general: las claves van **solo** en las variables de entorno de Vercel (Production y Preview). Nunca en el chat, en documentos ni en el repositorio.

## 1. Proveedores y estado

| Proveedor | Datos | Coste | Variables | Estado |
|---|---|---|---|---|
| balldontlie | calendario y resultados finales con puntos por cuarto | gratis (5 consultas/min) | `BALLDONTLIE_API_KEY` | **En uso** |
| balldontlie ALL-STAR | estadísticas por jugador, en vivo y finales, y lesiones | 9,99 USD/mes (60 consultas/min) | la misma `BALLDONTLIE_API_KEY` | Programado; **falta contratar el plan** |
| Script del PC del propietario | box score por jugador y posiciones | gratis | `INGEST_SECRET` | **En uso**, tarea diaria |
| The Odds API | líneas de mercado: totales y puntos de jugador (mediana entre casas) | gratis, 500 créditos/mes | `ODDS_API_KEY` | **En uso** |
| OpenTimestamps | anclaje de los sellos en Bitcoin | gratis, sin clave | ninguna | **En uso** |
| Anthropic (analista IA) | redacción verificada | de pago por uso | `AI_PROVIDER=anthropic`, `ANTHROPIC_API_KEY`, opcional `AI_MODEL`, `AI_MAX_TOKENS` | Preparado; **apagado** |

El propietario ve el estado de cada dato en Cuenta, «Estado del sistema».

### Box scores de la NBA: por qué no hay vía automática gratuita

Comprobado el 13/11/2026: `stats.nba.com` y `cdn.nba.com` rechazan peticiones desde centros de datos (timeout desde Vercel, «Access Denied» desde el entorno de desarrollo). No se sortea ese bloqueo. Opciones reales:

1. **Gratis**: la tarea programada del PC del propietario (`static/tools/nio_nba_stats.py --tarea`, sin ventana; `nio_tarea_diaria.bat` sigue sirviendo para lanzarla a mano), que sí puede leer la fuente oficial.
2. **De pago**: un proveedor de estadísticas por jugador que admita servidores y uso comercial. Programado con balldontlie ALL-STAR (`src/lib/server/nba-box.js`); la tabla `nba_player_links` une sus jugadores con los de la NBA.

## 2. Variables de entorno

| Variable | Obligatoria | Uso |
|---|---|---|
| `VITE_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | sí | base de datos (solo servidor) |
| `CRON_SECRET` | sí | autoriza `/api/cron/*` (Vercel la envía en las tareas programadas) |
| `INGEST_SECRET` | sí | autoriza el envío de box scores |
| `BALLDONTLIE_API_KEY` | sí (NBA) | calendario NBA |
| `ODDS_API_KEY` | recomendada | líneas de mercado |
| `OWNER_USER_IDS` | recomendada | quién ve el panel de estado |
| `AI_PROVIDER`, `ANTHROPIC_API_KEY`, `AI_MODEL`, `AI_MAX_TOKENS` | al activar el analista | `src/lib/ai/analyst.js` |
| `PREMIUM_GATING_ENABLED` | no (por defecto desactivado) | `true` = el plan gratuito recibe 1 selección completa al día |
| `BILLING_ENABLED`, `STRIPE_*` | al abrir pagos | checkout y webhooks |

## 3. Lo que falta y decide el propietario

1. Contratar balldontlie ALL-STAR (NBA): lesiones y estadísticas por jugador sin depender del PC.
2. Alineaciones: exigen el plan GOAT (39,99 USD al mes).
3. Más créditos de The Odds API, para tener líneas reales de rebotes, asistencias y triples.
4. Analista IA: `ANTHROPIC_API_KEY` y presupuesto.

## 4. Direcciones que se consultan

- balldontlie: `GET https://api.balldontlie.io/v1/games?dates[]=YYYY-MM-DD`, cabecera `Authorization: <clave>`.
- balldontlie ALL-STAR: `GET /v1/stats?game_ids[]=…` y `GET /v1/player_injuries`, con la misma cabecera.
- The Odds API: `GET /v4/sports/basketball_nba/odds` y `/v4/sports/basketball_nba/events/{id}/odds` (`src/lib/server/odds-cache.js`).
- OpenTimestamps: `POST https://a.pool.opentimestamps.org/digest` (y `b.pool`, `a.pool.eternitywall.com`) con los 32 bytes del SHA-256.

## 5. Dónde entran los datos

| Flujo | Archivo |
|---|---|
| Calendario con caché | `src/lib/server/nba-schedule.js` |
| Resultados y temporadas anteriores | `src/lib/server/nba-results.js` |
| Box scores y posiciones | `src/lib/server/nba-ingest.js`, `src/routes/api/ingest/*` |
| Líneas de mercado | `src/lib/server/odds-cache.js` |
| Tarea diaria (programada y botón del propietario) | `src/lib/server/daily.js`, `/api/cron/daily`, `/api/ops/sync` |
| Registro de cada sincronización | tabla `ingest_runs` |

## 6. Comprobaciones al activar un proveedor

1. Añadir la variable en Vercel (Production) y volver a desplegar.
2. Lanzar la tarea diaria o esperar a su hora y revisar la fila nueva en `ingest_runs`.
3. Comparar tres partidos del día con la web oficial: equipos, hora, estado y marcador.
4. Añadir una prueba con una respuesta real anonimizada.

Los datos con más de 3 días (`src/lib/nba/freshness.js`) no generan señales: la edición se detiene con `data_stale`.
