# Punto de control — leer antes de continuar

## VIGENTE — Lesiones y estadísticas de balldontlie ALL-STAR (26 de diciembre de 2026)

- Código preparado; **el plan (9,99 USD al mes) lo contrata el propietario**. La clave es la misma: sin el plan esas consultas responden 401, la web sigue como antes y vuelve a probar sola (`src/lib/server/bdl.js`).
- Migración `20261226160612_balldontlie_players.sql` aplicada el 26/12.
- Box scores (`src/lib/server/nba-box.js`): un partido se guarda entero y solo si suma el marcador final. Antes del primero se comparan hasta 6 partidos con los oficiales ya guardados; si difiere más del 2 % de los jugadores no se guarda nada (`sources_disagree`; detalle en `provider_cache`, clave `nba:check:box`).
- Jugadores: `nba_player_links` une su identificador con el de la NBA (nombre, o apellido + inicial + equipo). Los nuevos reciben uno propio desde 1.900.000.000.
- El envío del PC sigue funcionando y no pisa un partido ya guardado de balldontlie. **Retirarlo solo tras varios días sin diferencias.** El historial anterior sigue siendo de stats.nba.com.
- Lesiones (`src/lib/server/nba-injuries.js`): se muestran en partido, props, ficha y señales; las señales nuevas excluyen bajas e improbables. **El modelo no las usa.** `nba_injury_reports` guarda lo que se sabía cada día para poder medirlo.
- Pendiente al activar: comprobar los formatos con respuestas reales (los de lesiones salen de la especificación publicada, no de una respuesta vista), revisar `nba:check:box` y los vínculos `similar` y `new`.

## VIGENTE — Mercado de puntos (26 de diciembre de 2026)

- Análisis del partido a todo el ancho y peso medido de cada dato: `docs/ARCHITECTURE.md`, sección 4 ter. Sin migraciones.
- Pendiente: repetir la medición con las líneas reales de `nba_game_lines` cuando haya varias semanas guardadas, y medirla por periodos.

## VIGENTE — Revisión de datos (26 de diciembre de 2026)

- Datos de origen correctos: 227 de 504 jugadores (los de más puntos) comparados con Basketball-Reference hasta el 24/12 (puntos, rebotes, asistencias, triples, robos, tapones y pérdidas) y la clasificación con ESPN, sin diferencias; todos los totales de equipo coinciden con los resultados finales.
- Corregido: cifras de «temporada», local, visitante y rival que solo contaban los últimos 20 partidos (Señales, Props, ficha del jugador); líneas intermedias que ninguna casa ofrecía; partidos en cancha neutral guardados sin equipo local; jugador con segundos en cancha tratado como si no hubiera jugado.
- Comprobación automática en el proceso diario (`nba_data_audit`): partidos sin box score o incompletos, puntos distintos del resultado, localía, sumas y repetidos. Se lee en «Estado del sistema». No compara robos, tapones ni pérdidas con otra fuente: eso exige un segundo proveedor.
- La migración `20261226161000_nba_data_audit.sql`, aplicada el 26/12, también corrigió la localía de seis partidos en cancha neutral.
- Regla v4 medida (`docs/ARCHITECTURE.md`, sección 4): sin diferencia demostrada con la v3. Repetir con más jornadas.

## VIGENTE — Apuestas guardadas y liquidación automática (25 de diciembre de 2026)

- «Guardar apuesta» en Señales, Props y Mercado de puntos; historial en `/apuestas`. La selección viaja con el ticket (`bankroll_tickets.pick`) y el servidor la comprueba contra el calendario: nombres, equipos y horas nunca salen de la petición.
- Liquidación en `src/lib/server/bets.js`: al abrir Hoy, Apuestas o Bankroll, al llegar box scores del PC, en el proceso diario y en `/api/cron/settle` (tres veces cada madrugada). Mercados de equipo: minutos después del final (balldontlie gratis). Jugadores: cuando llega el box score o, con ALL-STAR, al terminar el partido.
- No se liquida solo, y lo decide el usuario: partido aplazado o cambiado de día, y 2.ª mitad con prórroga cuando el resultado depende de contarla. El jugador que no juega anula la apuesta. Un resultado equivocado se corrige con un movimiento nuevo (`bankroll_correct`); el libro no se edita.
- **Vivo real de jugadores**: programado; se activa con el plan ALL-STAR (sección anterior).
- La migración `20261225221500_bankroll_picks.sql` debe aplicarse ANTES de publicar el código.

## VIGENTE — Envío diario de estadísticas NBA desde el PC (25 de diciembre de 2026)

- Tarea de Windows activa desde el 23/12 (9:00 de Guayaquil). Dos envíos se cortaron: uno por conexión interrumpida (WinError 10054, sin reintentos) y otro porque se interrumpió el proceso.
- `nio_nba_stats.py`: reintenta cada lote ante cortes, envía primero lo reciente, omite partidos sin terminar (`WL` vacío) y con `--tarea` funciona sin ventana. Probado con un servidor local simulado; **falta probarlo en el PC del propietario** y cambiar allí la acción de la tarea a `pythonw`.

## VIGENTE — Mejoras tras la auditoría (25 de diciembre de 2026)

- Sin cuenta se ven Planes, Metodología, la página de error y, de la NBA, partidos, tendencias, estadísticas y clasificación.
- Los partidos NBA con box score incompleto no entran en props ni señales (vista `nba_complete_player_games`).

## VIGENTE — Solo NBA (25 de diciembre de 2026)

- Decisión del propietario: la página es solo de NBA. Se retiraron fútbol, tenis y béisbol, los modelos y experimentos antiguos en Python, los documentos históricos y el código sin uso. Todo sigue en el historial de Git (último commit con ello: `274f50e6`).
- Las direcciones retiradas redirigen a la página NBA equivalente (`src/lib/product/redirects.js`).
- **Se conserva a propósito**: los pronósticos de fútbol ya sellados (la cadena no se reescribe; `/transparencia` los cuenta aparte), las migraciones antiguas y las tablas de Supabase.
- **Pendiente del propietario**: autorizar o no el borrado de filas de `provider_cache` de otros deportes (`sched:*`, `football:season:*`, `tennis:season:*`) y de las tablas vacías de tenis.

## VIGENTE — Diseño solo NBA (25 de diciembre de 2026)

- Decisiones del propietario: ilustración propia para los jugadores (de espaldas, con apellido, dorsal y colores) y emblemas propios para los 30 equipos, en lugar de fotos y logos oficiales.
- Portada nueva con los máximos anotadores del partido destacado y los líderes de la temporada. Mercado de puntos cubre partido, dos mitades y cuatro cuartos (2.ª mitad y 4.º cuarto, sin prórroga).
- Dorsales en `src/lib/nba/jerseys.json`: copia de Wikipedia del 25/12/2026, contrastada el 26/12 con ESPN y, donde no coincidían, con Basketball-Reference. **Hay que refrescarla tras los traspasos**; mientras tanto un jugador traspasado sale sin número.

## VIGENTE — Claves y envío diario

- `INGEST_SECRET` y `BALLDONTLIE_API_KEY` se reemplazaron el 23/12; las expuestas en noviembre ya no sirven.
- Los box scores llegan del PC del propietario: tarea de Windows «NioSports envio diario», 9:00 de Guayaquil. Diagnóstico: `nio_registro.txt` en el PC.

## VIGENTE — Modelo y tendencias

- `nba-props@2.0.0` (once mercados de jugador) y `nba-games@1.0.0` (ganador, margen, total, puntos por equipo, mitad y cuartos), EN PRUEBA. Resultados, mercados sin mejora demostrada y cómo regenerarlos: `docs/ARCHITECTURE.md`, sección 4. Repetir la comparación con las casas con cada jornada de `nba_player_lines` y `nba_game_lines`.
- Tras comprobar la versión en producción: retirar las funciones `nba_model_player_history` y `nba_model_team_games`, ya sin uso.
- Tendencias: método y medición en la sección 4 bis. Pendiente: cuando `nba_results` tenga las temporadas anteriores completas, repetir la medición y quitar `/api/cron/nba-history` de `vercel.json`.
- Mejora con más potencial: lesiones y ausencias. Medirla cuando `nba_injury_reports` tenga varias semanas.

## VIGENTE — Idiomas

- Toda la interfaz, en español e inglés (`docs/I18N.md`). Pendiente del propietario: que un profesional revise los textos legales en inglés.

## VIGENTE — Dependencias

- Sentry se empaqueta en el servidor (`ssr.noExternal` en `vite.config.js`) para que las funciones de Vercel no incluyan Vite. Reevaluar al pasar a `@sentry/sveltekit` 11.
- Quedan avisos de `npm audit` que exigen SvelteKit 3: migración propia, sin fecha.

## VIGENTE — Planes y cuenta (25 de diciembre de 2026)

- Planes Gratis y Pro (`src/lib/product/plans.js`: precios y reparto; `src/lib/server/access.js`: límites en el servidor). **Precio y reparto son una propuesta**: los confirma el propietario. Elite no se ofrece.
- Desde el 26/12/2026 el propietario pide límites para todos menos para él: `PREMIUM_GATING_ENABLED=true` en producción. Las cuentas de `OWNER_USER_IDS` tienen siempre todo abierto y ven en Cuenta el panel «Lanzamiento de Pro».
- Cobro con Whop (Stripe no admite cuentas de Ecuador): `src/lib/server/whop.js` y `/api/billing/{checkout,portal,webhook}`. Variables: `WHOP_API_KEY`, `WHOP_WEBHOOK_SECRET`, `WHOP_PLAN_PRO`, `WHOP_PLAN_PRO_YEAR` (opcional) y `WHOP_SANDBOX`. Con las tres primeras, el propietario puede «Probar el pago»; los demás solo pueden pagar con `BILLING_ENABLED=true` y sin `WHOP_SANDBOX`.
- El aviso de Whop se verifica por firma y se vuelve a consultar el estado actual. Eventos: `membership.activated`, `membership.deactivated`, `membership.updated` y `membership.cancel_at_period_end_changed`.
- La persona puede cambiar su nombre, verificar su correo, descargar sus datos y borrar la cuenta. Una tabla nueva con `user_id` se añade a `account_erase` (migración) y a `/api/account/export`; `tests/unit/account-erase-database.test.js` lo comprueba para las migraciones que carga.
- `20261226160000_billing_memberships.sql` debe aplicarse en Supabase **antes** de poner las claves de Whop; sin claves, nada la usa.
- La migración `20261225223000_account_erase.sql` debe aplicarse en Supabase **antes** de publicar.

## Pendiente antes de cobrar

- Whop: cuenta verificada del propietario, claves en Vercel, pago de prueba y primer retiro a un banco de Ecuador.
- Revisión legal por jurisdicción, plan comercial de Vercel, copias de seguridad de la base de datos y prueba real de pagos. `BILLING_ENABLED` sigue apagado.
