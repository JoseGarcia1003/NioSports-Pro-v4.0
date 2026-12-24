// Languages of the site. The Spanish sentence written in the code is the key:
//   tr('Hoy no quedan partidos')            → text in the visitor's language
//   tr('Quedan {n} días', { n: 3 })          → with data
//   trn(n, '{n} señal', '{n} señales')       → singular / plural ({n} is filled in)
//   msg('Texto')                             → marks a constant that tr() receives later
// Numbers, dates and money go through num/pct/usd/day/clock so they follow the
// visitor's country. Full guide: docs/I18N.md
import { DEFAULT_LOCALE, DEFAULT_ZONE, isLocale, enPath } from './locale.js';

export { LOCALES, DEFAULT_LOCALE, LOCALE_COOKIE, ZONE_COOKIE, appPath, isLocale } from './locale.js';

const catalogs = { es: {}, en: {} };
let current = { locale: DEFAULT_LOCALE, tag: DEFAULT_LOCALE, zone: undefined };
let context = () => current;

export function registerMessages(locale, messages) { Object.assign(catalogs[locale], messages); }

/** Browser: called once by the root layout before anything renders. */
export function setLocale({ locale = DEFAULT_LOCALE, tag = locale, zone = undefined } = {}) {
  current = { locale: isLocale(locale) ? locale : DEFAULT_LOCALE, tag, zone };
}
/** Server: hooks.server.js installs a per-request context, so concurrent visitors never share a language. */
export function useLocaleContext(read) { context = () => read() ?? current; }

const loaders = { es: () => import('./es.js'), en: () => import('./en.js') };
export async function loadMessages(locale) { registerMessages(locale, (await loaders[locale]()).default); }

export const locale = () => context().locale;
export const intlTag = () => context().tag;
/** IANA zone of the visitor: the browser's own, or the best the server knows. */
export function userZone() {
  const zone = context().zone;
  if (zone) return zone;
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || DEFAULT_ZONE; } catch { return DEFAULT_ZONE; }
}

const fill = (text, params) => (params ? text.replace(/\{(\w+)\}/g, (all, k) => (params[k] == null ? all : String(params[k]))) : text);
/** 'Más||comparación' and 'Más||cantidad' are the same Spanish word with different translations. */
const source = key => { const i = key.indexOf('||'); return i < 0 ? key : key.slice(0, i); };

export function tr(key, params) {
  if (key == null || key === '') return '';
  const k = String(key);
  return fill(catalogs[locale()][k] ?? catalogs.es[k] ?? source(k), params);
}
export const trn = (n, one, other, params) => tr(n === 1 ? one : other, { n: num(n), ...params });
export const msg = text => text;
export const percentSign = () => (locale() === 'en' ? '%' : ' %');

// ── Numbers, money and dates ──────────────────────────────────────
const cache = new Map();
function formatter(Kind, options, tag = intlTag()) {
  const id = `${Kind.name}|${tag}|${JSON.stringify(options)}`;
  if (!cache.has(id)) {
    if (cache.size > 500) cache.clear();
    cache.set(id, new Kind(tag, options));
  }
  return cache.get(id);
}
const missing = v => v == null || v === '' || !Number.isFinite(Number(v));

/** num(3.14159, 1) → at most 1 decimal; num(3, 1, 1) → always 1 decimal. */
export function num(v, max = 1, min = 0) {
  return missing(v) ? '—' : formatter(Intl.NumberFormat, { minimumFractionDigits: min, maximumFractionDigits: max }).format(Number(v));
}
/** Receives a ratio: 0.123 → «12,3 %» / “12.3%”. */
export function pct(ratio, max = 1, min = 0) {
  return missing(ratio) ? '—' : formatter(Intl.NumberFormat, { style: 'percent', minimumFractionDigits: min, maximumFractionDigits: max }).format(Number(ratio));
}
/** Amount in dollars (not cents). */
export function usd(v) {
  // Without a known country, Spanish uses Ecuador's format ($1.234,50).
  const tag = intlTag() === 'es' ? 'es-EC' : intlTag();
  return missing(v) ? '—' : formatter(Intl.NumberFormat, { style: 'currency', currency: 'USD', currencyDisplay: 'narrowSymbol' }, tag).format(Number(v));
}

const DAY_ONLY = /^\d{4}-\d{2}-\d{2}$/;
/** Dates. 'YYYY-MM-DD' is a calendar day and never shifts with the time zone. */
export function day(value, options = { day: 'numeric', month: 'short' }) {
  if (value == null || value === '') return '—';
  const calendar = typeof value === 'string' && DAY_ONLY.test(value);
  const date = new Date(calendar ? `${value}T12:00:00Z` : value);
  if (Number.isNaN(date.getTime())) return '—';
  return formatter(Intl.DateTimeFormat, { ...options, timeZone: calendar ? 'UTC' : options.timeZone ?? userZone() }).format(date);
}
export const longDay = value => day(value, { day: 'numeric', month: 'long' });
export const clock = (value, timeZone) => day(value, { hour: '2-digit', minute: '2-digit', ...(timeZone ? { timeZone } : {}) });
export const dateTime = value => day(value, { dateStyle: 'medium', timeStyle: 'short' });

/** Public pages have an English address (/en/…); every other link is unchanged. */
export const link = path => (locale() === 'en' ? enPath(path) ?? path : path);

// ── Sentences already written in Spanish by the server or the sealed record ──
const patterns = {};
function patternsOf(loc) {
  const keys = Object.keys(catalogs[loc]);
  if (patterns[loc]?.size !== keys.length) {
    const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    patterns[loc] = { size: keys.length, list: keys.filter(k => /\{\w+\}/.test(k) && k.replace(/\{\w+\}/g, '').trim().length > 5)
      .sort((a, b) => b.replace(/\{\w+\}/g, '').length - a.replace(/\{\w+\}/g, '').length)
      .map(key => ({ key, names: [...key.matchAll(/\{(\w+)\}/g)].map(m => m[1]), re: new RegExp(`^${source(key).split(/\{\w+\}/).map(escape).join('(.*?)')}$`) })) };
  }
  return patterns[loc].list;
}
/** Translates a finished Spanish sentence by recognising which text produced it. Unknown sentences stay as they are. */
export function trText(text) {
  if (!text || locale() === DEFAULT_LOCALE) return text ?? '';
  if (Object.hasOwn(catalogs[locale()], text)) return tr(text);
  for (const p of patternsOf(locale())) {
    const m = p.re.exec(text);
    if (m) return tr(p.key, Object.fromEntries(p.names.map((name, i) => [name, piece(m[i + 1])])));
  }
  return text;
}
/** A captured piece: a number in Spanish format or a term of the catalog. */
function piece(value) {
  if (/^-?\d+,\d+$/.test(value)) return num(value.replace(',', '.'), 2);
  if (/^\d+[\s\u00a0]%$/.test(value)) return pct(parseFloat(value) / 100, 0);
  const own = catalogs[locale()];
  const capital = value.charAt(0).toUpperCase() + value.slice(1);
  return own[value] ?? own[capital]?.toLowerCase() ?? value;
}
