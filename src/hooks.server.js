// src/hooks.server.js

import * as Sentry from '@sentry/sveltekit';
import { adminDatabase } from '$lib/server/entitlements.js';
import { recordServerError } from '$lib/server/telemetry.js';
import { redirect } from '@sveltejs/kit';
import { movedTo } from '$lib/product/redirects.js';
import { requestLocale, withLocale } from '$lib/i18n/server.js';
import { appPath, isEnPath, isPublicEnPath, LOCALE_COOKIE } from '$lib/i18n/locale.js';

const DSN = process.env.VITE_SENTRY_DSN || process.env.SENTRY_DSN;

if (DSN) {
  Sentry.init({
    dsn: DSN,
    environment: process.env.NODE_ENV || 'production',
    release: process.env.VITE_APP_VERSION
             ? `niosports-pro@${process.env.VITE_APP_VERSION}`
             : 'niosports-pro@4.0.0',
    sampleRate:       1.0,
    tracesSampleRate: 0.05,
    ignoreErrors: ['Not Found', 'ECONNRESET'],
    beforeSend(event) {
      if (process.env.NODE_ENV === 'development') return null;
      return event;
    },
  });
}

export const handleError = Sentry.handleErrorWithSentry(
  ({ error, event }) => {
    const path = event?.url?.pathname ?? 'unknown';
    if (error?.status === 404) {
      console.warn(`[hooks.server] 404: ${path}`);
      return;
    }
    console.error(`[hooks.server] Error en ${path}:`, error?.message || error);
    // First-party record (route pattern, message, status); never blocks or throws.
    let db = null;
    try { db = adminDatabase(); } catch { /* database not configured */ }
    if (db) return recordServerError(db, { route: event?.route?.id || path, message: error?.message || String(error), status: error?.status });
  }
);

/** Identity-independent, read-only endpoints (seal ledger, track record, NBA schedule and team pages). */
const PUBLIC_API = ['/api/public/', '/api/nba/schedule', '/api/nba/stats', '/api/nba/trends', '/api/nba/context', '/api/odds/nba-totals'];

export async function handle({ event, resolve }) {
  const moved = movedTo(event.url.pathname);
  if (moved) redirect(308, moved);
  const i18n = requestLocale(event);
  if (event.locals) event.locals.i18n = i18n;
  // Only public pages have an English address; the rest share one address.
  if (isEnPath(event.url.pathname)) {
    if (!event.cookies.get(LOCALE_COOKIE)) event.cookies.set(LOCALE_COOKIE, 'en', { path: '/', maxAge: 31536000, sameSite: 'lax', httpOnly: false });
    if (!isPublicEnPath(event.url.pathname)) redirect(307, appPath(event.url.pathname) + event.url.search);
  }
  const response = await withLocale(i18n, () => resolve(event, { transformPageChunk: ({ html }) => html.replace('%nio.lang%', i18n.locale) }));

  // SvelteKit owns CSP and its per-response nonces (see svelte.config.js).
  // API responses can depend on identity even when their URL stays the same.
  // Only endpoints that serve the same public data to everyone may be cached.
  const path = event.url.pathname;
  if (path.startsWith('/api/') && !(PUBLIC_API.some(p => path.startsWith(p)) && !event.request?.headers?.has('authorization') && /^public\b/.test(response.headers.get('Cache-Control') || ''))) {
    response.headers.set('Cache-Control', 'private, no-store');
  }

  return response;
}
