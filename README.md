# NioSports Pro

Análisis de la NBA en español e inglés: tendencias con los partidos que las sostienen, probabilidades por jugador probadas con partidos no vistos y señales selladas antes de cada jornada, con su acierto a la vista.

**Estado (25/12/2026):** beta abierta y gratuita en producción (https://nio-sports-pro-v4-0.vercel.app). No cobra. El modelo está **en prueba**: supera a reglas simples en partidos no vistos, pero en la primera comparación con las casas (20/12/2026) fue menos preciso que ellas. No se presenta como rentable.

## Qué hay

- **NBA**: partidos, tendencias, props de jugadores (L5/L10/L20/temporada, local/visitante, con y sin compañero, defensa rival), mercado de puntos, estadísticas y clasificación.
- **Modelo `nba-props@1.1.0`**: probabilidad e intervalo del 80 % para puntos, rebotes, asistencias y triples (`scripts/train-nba-props.mjs`).
- **Señales selladas**: cadena SHA-256 comprobada por la base de datos, anclaje OpenTimestamps y verificación en el navegador (`/verificar`).
- **Transparencia**: acierto con intervalos de Wilson, Brier, log loss y calibración (`/transparencia`).
- **Bankroll**: registro personal con límites, enfriamiento de 24 h, pausas y alertas aplicados en el servidor.
- **Acceso**: partidos, tendencias, estadísticas y clasificación sin cuenta; props, señales y bankroll con cuenta gratuita.
- **Analista IA**: preparado, con verificador de afirmaciones; apagado hasta configurar un proveedor.

## Documentación

- [Arquitectura](docs/ARCHITECTURE.md): módulos, base de datos, modelo, tendencias y sellado.
- [Proveedores y claves](docs/API_INTEGRATION_CHECKLIST.md): fuentes de datos, variables y comprobaciones.
- [Idiomas](docs/I18N.md): cómo escribir textos en español e inglés.
- [Estado del trabajo](docs/WORK_STATE.md): vigente, pendiente y bloqueos.
- Variables de entorno: `.env.example` (las claves, solo en Vercel).

## Desarrollo

```bash
npm ci
npm run dev
npm run test:unit   # lógica, servidor, base de datos y componentes
npm run check && npm run build
```

## Despliegue

`main` se publica automáticamente en Vercel. Las migraciones de `supabase/migrations/` se aplican a Supabase con el mismo número de versión. Las tareas programadas están en `vercel.json` y se autorizan con `CRON_SECRET`.

## Reglas del producto

Sin cifras inventadas; sin comparación de cuotas entre casas (la mediana del mercado solo es referencia); la IA explica datos verificados y nunca aporta cifras propias. El bankroll es un registro personal: NioSports no custodia dinero ni acepta apuestas.

Autor: José García.
