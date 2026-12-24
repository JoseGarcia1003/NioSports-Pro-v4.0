// Search and sharing metadata per route pattern. Pages behind the session are
// not indexed: a visitor arriving there only finds the sign-in screen.
export const SITE = 'https://nio-sports-pro-v4-0.vercel.app';
export const SHARE_IMAGE = `${SITE}/og.jpg`;
export const DEFAULT_DESCRIPTION = 'Props NBA, resultados y tenis con datos y contexto, pronósticos sellados que cualquiera puede verificar y control de tu bankroll.';

const PUBLIC = {
  '/': ['NioSports Pro: el partido, explicado con datos', DEFAULT_DESCRIPTION],
  '/deportes': ['Deportes · NioSports Pro', 'Fútbol, NBA, tenis y MLB en NioSports Pro, con el estado real de cada fuente de datos.'],
  '/deportes/[sport]': ['Deportes · NioSports Pro', 'Calendario del día y estado real de cada fuente de datos en NioSports Pro.'],
  '/verificar': ['Verificar pronósticos · NioSports Pro', 'Comprueba por ti mismo que los pronósticos de NioSports se registraron antes de cada partido y no se han modificado.'],
  '/transparencia': ['Transparencia · NioSports Pro', 'Rendimiento real y calibración de los pronósticos sellados de NioSports, con tamaños de muestra e intervalos de confianza.'],
  '/legal/terms': ['Términos · NioSports Pro', 'Condiciones de uso de NioSports Pro.'],
  '/legal/privacy': ['Privacidad · NioSports Pro', 'Qué datos guarda NioSports Pro, para qué y cómo pedir que se borren.'],
  '/legal/responsible-gambling': ['Juego responsable · NioSports Pro', 'Señales de alerta, límites y ayuda para apostar con responsabilidad.'],
  '/login': ['Entrar · NioSports Pro', 'Accede a tu espacio de análisis deportivo, seguimiento y control de bankroll en NioSports Pro.']
};

/** @param {string|null|undefined} routeId SvelteKit route pattern  @param {string} pathname */
export function pageMeta(routeId, pathname = '/') {
  const key = Object.hasOwn(PUBLIC, pathname) ? pathname : routeId;
  const known = key && Object.hasOwn(PUBLIC, key) ? PUBLIC[key] : null;
  const clean = pathname === '/' ? '' : pathname.replace(/\/+$/, '');
  return { title: known?.[0] ?? 'NioSports Pro', description: known?.[1] ?? DEFAULT_DESCRIPTION, url: `${SITE}${clean}`, index: !!known && key !== '/login' };
}
