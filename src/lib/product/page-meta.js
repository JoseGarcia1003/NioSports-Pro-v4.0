// Search and sharing metadata per route pattern. Pages behind the session are
// not indexed: a visitor arriving there only finds the sign-in screen.
import { msg, tr, locale, appPath } from '$lib/i18n';
import { enPath } from '$lib/i18n/locale.js';
export const SITE = 'https://nio-sports-pro-v4-0.vercel.app';
export const SHARE_IMAGE = `${SITE}/og.jpg`;
export const DEFAULT_DESCRIPTION = msg('Partidos, props de jugadores y tendencias de la NBA con datos y contexto, pronósticos sellados que cualquiera puede verificar y control de tu bankroll.');

const PUBLIC = {
  '/': [msg('NioSports Pro: el partido, explicado con datos'), DEFAULT_DESCRIPTION],
  '/sports/nba': [msg('Partidos NBA de hoy · NioSports Pro'), msg('Partidos NBA de ayer, hoy y mañana con marcador, racha, descanso y enfrentamientos de cada equipo.')],
  '/sports/nba/tendencias': [msg('Tendencias NBA · NioSports Pro'), msg('Quién crece cuando falta la figura, historial entre equipos y qué parte de cada tendencia suele repetirse.')],
  '/sports/nba/estadisticas': [msg('Estadísticas NBA · NioSports Pro'), msg('Líderes de la NBA por jugador y equipo, calculados desde los box scores oficiales.')],
  '/sports/nba/clasificacion': [msg('Clasificación NBA · NioSports Pro'), msg('Las dos conferencias con balance en casa, fuera, racha y diferencia de puntos.')],
  '/pricing': [msg('Planes · NioSports Pro'), msg('NioSports Pro es gratis durante la beta. Qué incluye la cuenta y qué debe cumplirse antes de cobrar.')],
  '/methodology': [msg('Metodología · NioSports Pro'), msg('Cómo analizamos la NBA: datos con fuente, un modelo probado con partidos que no había visto y lo que aún no sabemos.')],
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
