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
  '/deportes/[sport]': [msg('Deportes · NioSports Pro'), msg('Calendario del día y estado real de cada fuente de datos en NioSports Pro.')],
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
