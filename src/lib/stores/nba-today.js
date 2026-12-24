import { get, writable } from 'svelte/store';
import { nbaCalendarUrl, nbaCalendarRows } from '$lib/product/calendar.js';

// One shared request for today's NBA games and total lines, reused by the
// game strip, the landing board and Today. Data stays fresh for 5 minutes.
const FRESH_MS = 5 * 60 * 1000;
const initial = () => ({ state: 'idle', games: [], fetchedAt: null, lines: null });
export const nbaToday = writable(initial());

let inflight = null;
let loadedAt = 0;

/** A game is being played, or should have started within the last 4 hours. */
export function hasLiveGames(games, now = Date.now()) {
  return (games || []).some(g => {
    const state = String(g.status_state || g.status || '');
    if (/final|postponed|cancel/i.test(state)) return false;
    const start = Date.parse(g.datetime);
    return /in_progress|qtr|half/i.test(state) || (start <= now && now - start < 4 * 3600000);
  });
}

/** Calls `refresh` every minute while `active()` and the tab is visible. Returns the stop function. */
export function pollLive(active, refresh, everyMs = 60 * 1000) {
  const timer = setInterval(() => { if (!document.hidden && active()) refresh(); }, everyMs);
  return () => clearInterval(timer);
}

export function resetNbaToday() { inflight = null; loadedAt = 0; nbaToday.set(initial()); }

/** quiet: refresh scores in place, keeping what is on screen if the request fails. */
export function loadNbaToday({ force = false, quiet = false } = {}) {
  if (inflight) return inflight;
  if (!force && loadedAt && Date.now() - loadedAt < FRESH_MS) return Promise.resolve();
  if (!quiet) nbaToday.update(v => ({ ...v, state: 'loading' }));
  inflight = (async () => {
    const linesPromise = quiet ? Promise.resolve(get(nbaToday).lines) : fetch('/api/odds/nba-totals').then(async r => { const b = await r.json(); return r.ok && Array.isArray(b.events) ? b : null; }).catch(() => null);
    try {
      const res = await fetch(nbaCalendarUrl(Date.now(), 0));
      const body = await res.json().catch(() => ({}));
      const games = [...nbaCalendarRows(res, body)].sort((a, b) => String(a.datetime).localeCompare(String(b.datetime)));
      const lines = await linesPromise;
      nbaToday.set({ state: games.length ? 'ready' : 'empty', games, fetchedAt: new Date(), lines });
      loadedAt = Date.now();
    } catch {
      if (!quiet) nbaToday.set({ ...initial(), state: 'unavailable' });
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}
