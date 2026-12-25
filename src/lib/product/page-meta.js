// Search and sharing metadata per route pattern. Pages behind the session are
// not indexed: a visitor arriving there only finds the sign-in screen.
import { msg, tr, locale, appPath } from '$lib/i18n';
import { enPath } from '$lib/i18n/locale.js';
export const SITE = 'https://nio-sports-pro-v4-0.vercel.app';
export const SHARE_IMAGE = `${SITE}/og.jpg`;
export const DEFAULT_DESCRIPTION = msg('Props NBA, resultados y tenis con datos y contexto, pronósticos sellados que cualquiera puede verificar y control de tu bankroll.');

const PUBLIC = {
  '/': [msg('NioSports Pro: el partido, explicado con datos'), DEFAULT_DESCRIPTION],
  '/deportes': [msg('Deportes · NioSports Pro'), msg('Fútbol, NBA, tenis y MLB en NioSports Pro, con el estado real de cada fuente de datos.')],
  '/deportes/futbol': [msg('Pronósticos de fútbol · NioSports Pro'), msg('Probabilidades, goles esperados y resultados de nueve ligas, con un modelo probado en partidos que no había visto.')],
  '/deportes/futbol/tendencias': [msg('Tendencias de fútbol · NioSports Pro'), msg('Últimos enfrentamientos, rendimiento en casa y fuera y qué cambia sin el goleador, con los partidos que lo sostienen.')],
  '/deportes/futbol/jugadores': [msg('Goleadores · NioSports Pro'), msg('Goleadores de nueve ligas, goles por 90 minutos y qué parte del equipo depende de cada uno.')],
  '/deportes/futbol/estadisticas': [msg('Estadísticas de fútbol · NioSports Pro'), msg('Ataque y defensa de cada equipo descontando el nivel de sus rivales, en nueve ligas.')],
  '/deportes/futbol/clasificacion': [msg('Clasificación de fútbol · NioSports Pro'), msg('Tablas de nueve ligas desde 2016, calculadas partido a partido.')],
  '/deportes/mlb': [msg('Pronósticos de MLB · NioSports Pro'), msg('Ganador y carreras esperadas según bateo, abridor, relevo y estadio, con un modelo probado en 4.859 partidos.')],
  '/deportes/mlb/tendencias': [msg('Tendencias de MLB · NioSports Pro'), msg('Bateadores contra cada rival, abridor y mano del lanzador, y cuánto de eso suele repetirse.')],
  '/deportes/mlb/jugadores': [msg('Jugadores de MLB · NioSports Pro'), msg('Bateadores y abridores de la MLB con sus cifras de la temporada.')],
  '/deportes/mlb/estadisticas': [msg('Estadísticas de MLB · NioSports Pro'), msg('Bateo, relevo y estadios de la MLB, descontando rivales y sede.')],
  '/deportes/mlb/clasificacion': [msg('Clasificación de la MLB · NioSports Pro'), msg('Las seis divisiones de la MLB, con balance en casa, fuera y ante zurdos.')],
  '/deportes/tenis': [msg('Pronósticos de tenis · NioSports Pro'), msg('Torneos ATP y WTA, resultados y probabilidad de cada cruce según la superficie.')],
  '/deportes/tenis/tendencias': [msg('Tendencias de tenis · NioSports Pro'), msg('Compara dos jugadores: superficie, enfrentamientos, último set y desempates.')],
  '/deportes/tenis/jugadores': [msg('Jugadores de tenis · NioSports Pro'), msg('Nivel de cada jugador en pista dura, arcilla y hierba, con su balance.')],
  '/deportes/tenis/estadisticas': [msg('Estadísticas de tenis · NioSports Pro'), msg('Cómo acierta el modelo de tenis y qué tendencias se repiten de verdad.')],
  '/deportes/tenis/clasificacion': [msg('Ranking de tenis · NioSports Pro'), msg('Ranking ATP y WTA junto al nivel que ve nuestro modelo.')],
  '/sports/nba': [msg('Partidos NBA de hoy · NioSports Pro'), msg('Partidos NBA de ayer, hoy y mañana con marcador, racha, descanso y enfrentamientos de cada equipo.')],
  '/sports/nba/tendencias': [msg('Tendencias NBA · NioSports Pro'), msg('Quién crece cuando falta la figura, historial entre equipos y qué parte de cada tendencia suele repetirse.')],
  '/sports/nba/estadisticas': [msg('Estadísticas NBA · NioSports Pro'), msg('Líderes de la NBA por jugador y equipo, calculados desde los box scores oficiales.')],
  '/sports/nba/clasificacion': [msg('Clasificación NBA · NioSports Pro'), msg('Las dos conferencias con balance en casa, fuera, racha y diferencia de puntos.')],
  '/pricing': [msg('Planes · NioSports Pro'), msg('NioSports Pro es gratis durante la beta. Qué incluye la cuenta y qué debe cumplirse antes de cobrar.')],
  '/methodology': [msg('Metodología · NioSports Pro'), msg('Cómo analizamos cada deporte: datos con fuente, modelos probados con partidos que no habían visto y lo que aún no sabemos.')],
  '/verificar': [msg('Verificar pronósticos · NioSports Pro'), msg('Comprueba por ti mismo que los pronósticos de NioSports se registraron antes de cada partido y no se han modificado.')],
  '/transparencia': [msg('Transparencia · NioSports Pro'), msg('Rendimiento real y calibración de los pronósticos sellados de NioSports, con tamaños de muestra e intervalos de confianza.')],
  '/legal/terms': [msg('Términos · NioSports Pro'), msg('Condiciones de uso de NioSports Pro.')],
  '/legal/privacy': [msg('Privacidad · NioSports Pro'), msg('Qué datos guarda NioSports Pro, para qué y cómo pedir que se borren.')],
  '/legal/responsible-gambling': [msg('Juego responsable · NioSports Pro'), msg('Señales de alerta, límites y ayuda para apostar con responsabilidad.')],
  '/login': [msg('Entrar · NioSports Pro'), msg('Accede a tu espacio de análisis deportivo, seguimiento y control de bankroll en NioSports Pro.')]
};

/** @param {string|null|undefined} routeId SvelteKit route pattern  @param {string} address path as shown in the browser */
export function pageMeta(routeId, address = '/') {
  const pathname = appPath(address);
  const key = Object.hasOwn(PUBLIC, pathname) ? pathname : routeId;
  const known = key && Object.hasOwn(PUBLIC, key) ? PUBLIC[key] : null;
  const es = `${SITE}${pathname === '/' ? '' : pathname.replace(/\/+$/, '')}`;
  const enAddress = enPath(pathname);
  const en = enAddress && `${SITE}${enAddress}`;
  return {
    title: known ? tr(known[0]) : 'NioSports Pro',
    description: tr(known ? known[1] : DEFAULT_DESCRIPTION),
    url: locale() === 'en' && en ? en : es,
    // Each language is its own page for search engines, and they point to each other.
    alternates: known && en ? { es, en, 'x-default': es } : null,
    index: !!known && key !== '/login'
  };
}
