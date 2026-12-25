import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { appPath, clock, day, loadMessages, locale, num, pct, setLocale, tr, trn, trText, usd } from '../../src/lib/i18n/index.js';
import { DEFAULT_ZONE, PUBLIC_PATHS, enPath, isPublicEnPath, pickLocale, pickTag, validZone } from '../../src/lib/i18n/locale.js';
import { requestLocale, withLocale } from '../../src/lib/i18n/server.js';
import { addressIn } from '../../src/lib/i18n/switch.js';
import { pageMeta } from '../../src/lib/product/page-meta.js';
import { analyseProp } from '../../src/lib/nba/analysis.js';
import { toGame } from '../../src/lib/nba/props.js';
import en from '../../src/lib/i18n/en.js';
import es from '../../src/lib/i18n/es.js';
import evaluation from '../../src/lib/models/evaluations/nba-props-2.0.0.json';
import gamesEvaluation from '../../src/lib/models/evaluations/nba-games-1.0.0.json';
import { readFileSync } from 'node:fs';
import { files, scanAll } from '../../scripts/i18n/scan.mjs';

// Spanish outside tr() that is right as it is: never shown to visitors, sample
// names, or written in Spanish on purpose. Anything else is a forgotten text.
const NOT_INTERFACE = [
  'src/hooks.server.js', 'src/lib/ai/', 'src/routes/api/ai/', 'src/lib/models/', 'src/lib/server/', 'src/lib/data/contract.js',
  'src/lib/nba/season.js', 'src/lib/tennis/demo.js', 'src/lib/sports/football/', 'src/lib/sports/mlb/', 'src/lib/components/sport/mlb/MlbSource.svelte', 'src/lib/components/sport/mlb/MlbTable.svelte', 'src/lib/tennis/domain.js', 'src/lib/sports/providers/index.js',
  'src/lib/product/page-meta.js', 'src/lib/components/PageMeta.svelte', 'src/lib/components/LanguageSwitch.svelte', 'src/lib/components/NbaWorkspace.svelte',
  'src/routes/api/public/', 'src/routes/api/stripe/portal/', 'src/routes/api/tennis/sync/', 'src/routes/sports/nba/props/+page.js'
];
const scan = scanAll();
const placeholders = text => [...text.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join();
const english = { locale: 'en', tag: 'en-US', zone: 'UTC' };

beforeAll(() => loadMessages('en'));
afterEach(() => setLocale({ locale: 'es', tag: 'es' }));

describe('dictionary', () => {
  it('has an English text for every sentence of the interface', () => {
    const missing = Object.entries(scan).flatMap(([file, r]) => r.keys.filter(k => !Object.hasOwn(en, k)).map(k => `${file}: ${k}`));
    expect(missing).toEqual([]);
  });
  it('covers the texts that come from the published model evaluation', () => {
    for (const text of [evaluation.protocol, evaluation.line, ...evaluation.limitations, gamesEvaluation.protocol, ...gamesEvaluation.limitations]) expect(en).toHaveProperty([text]);
  });
  it('keeps the same data in both languages', () => {
    const different = Object.entries(en).filter(([key, text]) => placeholders(es[key] ?? key) !== placeholders(text)).map(([key]) => key);
    expect(different).toEqual([]);
  });
  it('has no text written outside tr(), nor translated before the language is known', () => {
    const problems = Object.entries(scan).flatMap(([file, r]) => [
      ...(NOT_INTERFACE.some(p => file.startsWith(p)) ? [] : r.loose.map(x => `${file}:${x.line} ${x.text}`)),
      ...r.frozen.map(x => `${file}:${x.line} tr() at module level`), ...r.dynamic.map(x => `${file}:${x.line} dynamic key`)
    ]);
    expect(problems).toEqual([]);
  });
});

describe('choosing the language', () => {
  it('follows address, saved choice and browser, in that order', () => {
    expect(pickLocale({ path: '/en/verify', cookie: 'es', header: 'es' })).toBe('en');
    expect(pickLocale({ path: '/', cookie: 'en', header: 'es-EC' })).toBe('en');
    expect(pickLocale({ header: 'es-MX,es;q=0.9,en;q=0.8' })).toBe('es');
    expect(pickLocale({ header: 'fr-FR,fr;q=0.9' })).toBe('en');
    expect(pickLocale({ header: 'fr-FR,es;q=0.5' })).toBe('es');
    expect(pickLocale({})).toBe('es');
    expect(pickLocale({ cookie: 'xx', header: '<script>' })).toBe('es');
  });
  it('takes the country for formats and ignores malformed values', () => {
    expect(pickTag('es', 'es-MX,en;q=0.5')).toBe('es-MX');
    expect(pickTag('en', 'es-MX')).toBe('en');
    expect(validZone('Europe/Madrid')).toBe('Europe/Madrid');
    expect(validZone('No/Existe')).toBeNull();
  });
  it('gives every public page its own English address, and back', () => {
    for (const [own, address] of Object.entries(PUBLIC_PATHS)) {
      expect(enPath(own)).toBe(address);
      expect(appPath(address)).toBe(own);
    }
    expect(appPath('/en/bankroll')).toBe('/bankroll');
    expect(appPath('/entrar')).toBe('/entrar');
    expect(isPublicEnPath('/en/bankroll')).toBe(false);
    expect(enPath('/verificar?x=1#y')).toBe('/en/verify?x=1#y');
  });
  it('keeps the visitor on the same page when changing language', () => {
    expect(addressIn('en', { pathname: '/verificar', search: '?a=1', hash: '#b' })).toBe('/en/verify?a=1#b');
    expect(addressIn('es', { pathname: '/en/verify' })).toBe('/verificar');
    expect(addressIn('en', { pathname: '/bankroll' })).toBe('/bankroll');
  });
  it('keeps the site in one Vercel function, which is what serves the English addresses', () => {
    for (const file of files('src/routes').filter(f => /\+(server|page|layout)(\.server)?\.js$/.test(f))) expect(readFileSync(file, 'utf8'), file).not.toMatch(/export const config\b/);
  });
  it('lists both addresses of every public page in the sitemap', () => {
    const sitemap = readFileSync('static/sitemap.xml', 'utf8');
    for (const path of Object.entries(PUBLIC_PATHS).flat()) expect(sitemap).toContain(`<loc>https://nio-sports-pro-v4-0.vercel.app${path}</loc>`);
  });
});

describe('texts and formats', () => {
  it('writes texts, plurals and numbers in the language of the visit', () => {
    expect([tr('Hoy'), trn(1, '{n} señal', '{n} señales'), trn(1200, '{n} partido', '{n} partidos')]).toEqual(['Hoy', '1 señal', '1200 partidos']);
    expect(num(2.5)).toBe('2,5');
    setLocale(english);
    expect([tr('Hoy'), trn(1, '{n} señal', '{n} señales'), trn(1200, '{n} partido', '{n} partidos')]).toEqual(['Today', '1 signal', '1,200 games']);
    expect([num(2.5), pct(0.123), usd(1234.5), num(null)]).toEqual(['2.5', '12.3%', '$1,234.50', '—']);
  });
  it('shows the hour of the visitor and never shifts calendar days', () => {
    setLocale({ locale: 'en', tag: 'en-GB', zone: 'Europe/Madrid' });
    expect(clock('2026-12-24T23:30:00Z')).toBe('00:30');
    expect(day('2026-12-24')).toBe('24 Dec');
  });
  it('translates sealed Spanish sentences without touching the record', () => {
    const game = (pts, i) => toGame([`2026-12-${20 - i}`, 'BOS', i % 2 === 0, 34, pts, 5, 4, 2, '2026-27', 'ORL']);
    const games = [30, 28, 31, 27, 29, 26, 25, 24, 28, 24, 12, 14].map(game);
    const { findings } = analyseProp({ games, history: games, stat: 'pts', side: 'over', line: 23.5, opponent: 'BOS', home: true });
    expect(findings.length).toBeGreaterThan(3);
    setLocale(english);
    for (const f of findings) {
      expect(trText(f.title), f.title).not.toBe(f.title);
      expect(trText(f.text), f.text).not.toBe(f.text);
      expect(trText(f.text)).not.toMatch(/[áéíóúñ]|partidos|línea/);
    }
    expect(trText('Supera 23,5 en 10 de sus últimos 10 partidos (100 %).')).toBe('Over 23.5 in 10 of the last 10 games (100%).');
    expect(trText('Texto que nadie conoce')).toBe('Texto que nadie conoce');
  });
  it('gives search engines one page per language', () => {
    setLocale(english);
    const meta = pageMeta('/verificar', '/en/verify');
    expect(meta.title).toBe('Verify predictions · NioSports Pro');
    expect(meta.url).toMatch(/\/en\/verify$/);
    expect(meta.alternates.es).toMatch(/\/verificar$/);
    expect(pageMeta('/bankroll', '/bankroll')).toMatchObject({ index: false, alternates: null });
  });
});

describe('server', () => {
  it('keeps the language of simultaneous visitors apart', async () => {
    const visit = (id, ms) => withLocale({ locale: id, tag: id, zone: 'UTC' }, async () => {
      await new Promise(r => setTimeout(r, ms));
      return [locale(), tr('Hoy')];
    });
    expect(await Promise.all([visit('en', 15), visit('es', 5), visit('en', 1)])).toEqual([['en', 'Today'], ['es', 'Hoy'], ['en', 'Today']]);
  });
  it('reads language and time zone from the request', () => {
    const event = (cookies, headers, path = '/') => ({ url: new URL(`https://x.test${path}`), cookies: { get: k => cookies[k] }, request: { headers: new Headers(headers) } });
    expect(requestLocale(event({ nio_tz: 'Europe/Madrid' }, { 'accept-language': 'en-GB' }))).toEqual({ locale: 'en', tag: 'en-GB', zone: 'Europe/Madrid' });
    expect(requestLocale(event({ nio_tz: 'x' }, { 'x-vercel-ip-timezone': 'America/Bogota' }))).toEqual({ locale: 'es', tag: 'es', zone: 'America/Bogota' });
    expect(requestLocale(event({}, {})).zone).toBe(DEFAULT_ZONE);
  });
});
