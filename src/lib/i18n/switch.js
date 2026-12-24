// Changing language in the browser: remembers the choice for a year and loads
// the page again, so every text, number and date is drawn in the new language.
import { LOCALE_COOKIE, ZONE_COOKIE, appPath, enPath, isLocale } from './locale.js';

const YEAR = 31536000;
const save = (name, value) => { document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${YEAR}; samesite=lax${window.location.protocol === 'https:' ? '; secure' : ''}`; };

export const addressIn = (id, { pathname, search = '', hash = '' }) => {
  const own = appPath(pathname);
  return (id === 'en' ? enPath(own) ?? own : own) + search + hash;
};
export function changeLanguage(id) {
  if (!isLocale(id)) return;
  save(LOCALE_COOKIE, id);
  const target = addressIn(id, window.location);
  if (target === window.location.pathname + window.location.search + window.location.hash) window.location.reload();
  else window.location.assign(target);
}
/** Lets the server write dates in the visitor's own time zone. */
export function rememberZone() {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (zone && !document.cookie.includes(`${ZONE_COOKIE}=${encodeURIComponent(zone)}`)) save(ZONE_COOKIE, zone);
  } catch { /* the server falls back to the zone of the connection */ }
}
