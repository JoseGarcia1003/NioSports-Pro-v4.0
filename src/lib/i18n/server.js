// Language of the request being served. AsyncLocalStorage keeps it separate for
// each visitor even when several are served at the same time.
import { AsyncLocalStorage } from 'node:async_hooks';
import { registerMessages, useLocaleContext } from './index.js';
import { LOCALE_COOKIE, ZONE_COOKIE, DEFAULT_ZONE, pickLocale, pickTag, validZone } from './locale.js';
import es from './es.js';
import en from './en.js';

registerMessages('es', es);
registerMessages('en', en);
const requests = new AsyncLocalStorage();
useLocaleContext(() => requests.getStore());

export function requestLocale(event) {
  const header = event.request?.headers?.get('accept-language') || '';
  const locale = pickLocale({ path: event.url.pathname, cookie: event.cookies?.get(LOCALE_COOKIE), header });
  return { locale, tag: pickTag(locale, header),
    zone: validZone(event.cookies?.get(ZONE_COOKIE)) ?? validZone(event.request?.headers?.get('x-vercel-ip-timezone')) ?? DEFAULT_ZONE };
}
export const withLocale = (value, fn) => requests.run(value, fn);
