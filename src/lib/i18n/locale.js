// Which language, country format and address belong to a visit. Pure functions,
// shared by the server hook, the router hook and the browser.
export const LOCALES = [{ id: 'es', name: 'Español' }, { id: 'en', name: 'English' }];
export const DEFAULT_LOCALE = 'es';
export const DEFAULT_ZONE = 'America/Guayaquil';
export const LOCALE_COOKIE = 'nio_lang';
export const ZONE_COOKIE = 'nio_tz';
export const isLocale = v => LOCALES.some(l => l.id === v);

// The five sections every sport has.
function sportPaths(es, en) {
  return { [es]: en, [`${es}/tendencias`]: `${en}/trends`, [`${es}/jugadores`]: `${en}/players`, [`${es}/estadisticas`]: `${en}/stats`, [`${es}/clasificacion`]: `${en}/standings` };
}

// Pages search engines may index: each one exists in Spanish (no prefix) and in
// English (under /en). A new public page needs one line here.
export const PUBLIC_PATHS = {
  '/': '/en',
  '/deportes': '/en/sports',
  ...sportPaths('/deportes/futbol', '/en/sports/soccer'),
  ...sportPaths('/deportes/mlb', '/en/sports/mlb'),
  ...sportPaths('/deportes/tenis', '/en/sports/tennis'),
  '/sports/nba': '/en/sports/nba',
  '/sports/nba/tendencias': '/en/sports/nba/trends',
  '/sports/nba/estadisticas': '/en/sports/nba/stats',
  '/sports/nba/clasificacion': '/en/sports/nba/standings',
  '/pricing': '/en/pricing',
  '/methodology': '/en/methodology',
  '/transparencia': '/en/transparency',
  '/verificar': '/en/verify',
  '/legal/terms': '/en/legal/terms',
  '/legal/privacy': '/en/legal/privacy',
  '/legal/responsible-gambling': '/en/legal/responsible-gambling'
};
const FROM_EN = Object.fromEntries(Object.entries(PUBLIC_PATHS).map(([es, en]) => [en, es]));
const trim = path => (path.length > 1 ? path.replace(/\/+$/, '') || '/' : path);

export const isEnPath = path => path === '/en' || path.startsWith('/en/');
export const enPath = path => {
  const [, base, rest] = /^([^?#]*)(.*)$/.exec(path);
  const known = Object.hasOwn(PUBLIC_PATHS, trim(base)) ? PUBLIC_PATHS[trim(base)] : null;
  return known ? known + rest : null;
};
/** Internal route of any address: '/en/verify' → '/verificar', '/en/bankroll' → '/bankroll'. */
export function appPath(path) {
  if (!isEnPath(path)) return path;
  const p = trim(path);
  return Object.hasOwn(FROM_EN, p) ? FROM_EN[p] : p.slice(3) || '/';
}
export const isPublicEnPath = path => Object.hasOwn(FROM_EN, trim(path));

/** Accept-Language → [{ tag, base }] by preference; malformed entries are ignored. */
function accepted(header) {
  return String(header || '').slice(0, 300).split(',').map(part => {
    const [tag, ...rest] = part.trim().split(';');
    const q = rest.map(r => /^\s*q=([\d.]+)\s*$/.exec(r)?.[1]).find(Boolean);
    return { tag, base: tag.toLowerCase().split('-')[0], q: q === undefined ? 1 : Number(q) };
  }).filter(l => /^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(l.tag) && l.q > 0).sort((a, b) => b.q - a.q);
}

/** Address first, then the saved choice, then the browser. Without any signal (search engines): Spanish. */
export function pickLocale({ path = '/', cookie = null, header = '' } = {}) {
  if (isPublicEnPath(path)) return 'en';
  if (isLocale(cookie)) return cookie;
  const langs = accepted(header);
  if (!langs.length) return DEFAULT_LOCALE;
  return langs.find(l => isLocale(l.base))?.base ?? 'en';
}

/** Country variant for numbers and dates: 'es-MX', 'en-GB'… or just the language. */
export function pickTag(locale, header = '') {
  const own = accepted(header).find(l => l.base === locale && /-([a-z]{2}|\d{3})$/i.test(l.tag));
  try { return own ? Intl.getCanonicalLocales(own.tag)[0] : locale; } catch { return locale; }
}

export function validZone(zone) {
  if (!zone || typeof zone !== 'string' || zone.length > 60) return null;
  try { new Intl.DateTimeFormat('en', { timeZone: zone }); return zone; } catch { return null; }
}
