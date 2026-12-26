// Keeps nba_results current from the server, without the owner's PC. Works in
// short date windows from the last stored day, so it backfills a season by itself
// and simply continues on the next run. The free tier allows 5 requests per
// minute: every run is capped, and a database lock spaces out the on-demand ones.
import { seasonLabel, toResult } from '$lib/nba/results.js';
import { seasonFor } from '$lib/nba/season.js';
import { recordRun } from './ingest-runs.js';
import { supabaseStore } from './odds-cache.js';
import { readAll } from './paged.js';

const BDL = 'https://api.balldontlie.io/v1/games';
const LOCK = 'nba:results';
const WINDOW_DAYS = 12;   // about 90 games: one page of 100
const OVERLAP_DAYS = 2;   // re-reads late finals and corrections
const ON_DEMAND_EVERY_S = 15 * 60;
const BACKFILL_EVERY_S = 60; // two requests a minute leave room for the schedule
const BEHIND_DAYS = 4;
const addDays = (day, n) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86400e3).toISOString().slice(0, 10);

async function fetchWindow(from, to, cursor, { apiKey, fetchImpl, timeoutMs }) {
  const q = new URLSearchParams({ start_date: from, end_date: to, per_page: '100' });
  if (cursor) q.set('cursor', String(cursor));
  const res = await fetchImpl(`${BDL}?${q}`, { headers: { Authorization: apiKey }, signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw Object.assign(new Error('provider'), { code: `http_${res.status}` });
  const body = await res.json();
  if (!Array.isArray(body?.data)) throw Object.assign(new Error('provider'), { code: 'invalid_payload' });
  return { games: body.data, next: body.meta?.next_cursor ?? null };
}

/** Every game of a window, or null when the request budget ran out half way: a
 *  window is stored whole, so a later day can never hide a gap behind it. */
async function readWindow(from, to, { left, count, ...request }) {
  const games = [];
  let cursor = null;
  while (left()) {
    count();
    const page = await fetchWindow(from, to, cursor, request);
    games.push(...page.games);
    cursor = page.next;
    if (!cursor) return games;
  }
  return null;
}

async function saveResults(db, rows) {
  const stamp = new Date().toISOString();
  const { error } = await db.from('nba_results').upsert(rows.map(r => ({ ...r, updated_at: stamp })), { onConflict: 'game_id' });
  if (error) throw Object.assign(new Error('db'), { code: 'database_write' });
}

export async function lastResultDay(db, season) {
  const { data, error } = await db.from('nba_results').select('game_date').eq('season', season).order('game_date', { ascending: false }).limit(1).maybeSingle();
  if (error) throw Object.assign(new Error('db'), { code: 'database_read' });
  return data?.game_date ?? null;
}

/** @param {{ today: string, apiKey: string, maxRequests?: number }} options today = New York calendar day */
export async function syncNbaResults(db, { today, apiKey, trigger = 'cron', maxRequests = 3, timeoutMs = 6000, fetchImpl = fetch }) {
  const startedAt = new Date().toISOString();
  const season = seasonFor(Date.parse(`${today}T12:00:00Z`));
  const run = { sport: 'nba', kind: 'results', provider: 'balldontlie', trigger, started_at: startedAt };
  let received = 0, stored = 0, rejected = 0, requests = 0, through = null;
  const finish = async (status, code = null, more = false) => {
    await recordRun(db, { ...run, status, records_in: received, records_valid: stored, records_rejected: rejected, data_as_of: through, error_code: code, details: { requests, more } });
    return { status, stored, through, requests, more, error: code };
  };
  if (!apiKey) return finish('skipped', 'no_configured_provider');
  try {
    through = await lastResultDay(db, season);
    // The regular season opens in the third week of October. Starting on the 1st
    // left a first window without games, and a one-request run never got past it.
    const start = `${season.slice(0, 4)}-10-15`;
    let from = through ? addDays(through, -OVERLAP_DAYS) : start;
    if (from < start) from = start;
    while (from <= today && requests < maxRequests) {
      const to = addDays(from, WINDOW_DAYS - 1) < today ? addDays(from, WINDOW_DAYS - 1) : today;
      const games = await readWindow(from, to, { left: () => requests < maxRequests, count: () => requests++, apiKey, fetchImpl, timeoutMs });
      if (!games) break;
      const finals = games.filter(g => /^final/i.test(g?.status_state || g?.status || ''));
      const rows = finals.map(toResult).filter(r => r && r.season === season);
      received += finals.length; rejected += finals.length - rows.length;
      if (rows.length) {
        await saveResults(db, rows);
        stored += rows.length;
        const last = rows.reduce((m, r) => (r.game_date > m ? r.game_date : m), '');
        if (!through || last > through) through = last;
      }
      from = addDays(to, 1);
    }
    return finish(rejected ? 'partial' : 'ok', null, from <= today);
  } catch (e) {
    return finish(stored ? 'partial' : 'failed', String(e?.code || (e?.name === 'TimeoutError' ? 'timeout' : 'error')).replace(/[^a-z0-9_:-]/g, '_').slice(0, 80), true);
  }
}

/**
 * On-demand catch-up when a member opens a page that uses results: at most one
 * provider request every 15 minutes for the whole site, or two a minute while
 * the stored results are several days behind. Never throws.
 */
export async function catchUpResults(db, { today, apiKey, store = supabaseStore(db), fetchImpl = fetch }) {
  try {
    if (!apiKey) return false;
    const last = await lastResultDay(db, seasonFor(Date.parse(`${today}T12:00:00Z`)));
    const behind = !last || last < addDays(today, -BEHIND_DAYS);
    if (!(await store.lock(LOCK, behind ? BACKFILL_EVERY_S : ON_DEMAND_EVERY_S))) return false;
    // "manual" is the ledger's word for anything that was not the schedule.
    return (await syncNbaResults(db, { today, apiKey, trigger: 'manual', maxRequests: behind ? 2 : 1, timeoutMs: 3500, fetchImpl })).stored > 0;
  } catch { return false; }
}

/** Past seasons kept so that two teams of different conferences reach ten meetings. */
export const HISTORY_SEASONS = 5;
export function pastSeasons(today, count = HISTORY_SEASONS) {
  const start = Number(seasonFor(Date.parse(`${today}T12:00:00Z`)).slice(0, 4));
  return Array.from({ length: count }, (_, i) => seasonLabel(start - 1 - i));
}

// From mid-May few games are left: one last window reaches the end of the Finals,
// so a stored game in June proves that the whole season is in.
const LAST_WINDOW = '05-15', SEASON_END = '07-05', CLOSED_FROM = '06-01';

/**
 * Fills past seasons, newest first, a few requests at a time; each call goes on
 * where the last one stopped. Returns { complete, season, stored } and never throws.
 */
export async function syncPastResults(db, { today, apiKey, maxRequests = 2, timeoutMs = 6000, fetchImpl = fetch }) {
  let requests = 0, stored = 0;
  try {
    for (const season of pastSeasons(today)) {
      const year = Number(season.slice(0, 4)), end = `${year + 1}-${SEASON_END}`;
      let last = await lastResultDay(db, season);
      let from = last ? addDays(last, 1 - OVERLAP_DAYS) : `${year}-10-15`;
      while (!last || last < `${year + 1}-${CLOSED_FROM}`) {
        if (!apiKey || requests >= maxRequests || from > end) return { complete: false, season, stored };
        const to = from >= `${year + 1}-${LAST_WINDOW}` ? end : addDays(from, WINDOW_DAYS - 1);
        const games = await readWindow(from, to, { left: () => requests < maxRequests, count: () => requests++, apiKey, fetchImpl, timeoutMs });
        if (!games) return { complete: false, season, stored };
        const rows = games.map(toResult).filter(r => r && r.season === season);
        if (rows.length) { await saveResults(db, rows); stored += rows.length; last = rows.reduce((m, r) => (r.game_date > m ? r.game_date : m), last || ''); }
        from = addDays(to, 1);
      }
    }
    return { complete: true, season: null, stored };
  } catch { return { complete: false, season: null, stored, failed: true }; }
}

/** The same behind a lock: one turn a minute for the whole site, two requests on a visit (the scheduled job asks for more). */
export async function catchUpHistory(db, { today, apiKey, maxRequests = 2, timeoutMs = 3500, locks = supabaseStore(db), fetchImpl = fetch }) {
  try {
    // Seasons fill newest first: the oldest one being closed means all are.
    const oldest = pastSeasons(today).at(-1), last = await lastResultDay(db, oldest);
    if (last && last >= `${Number(oldest.slice(0, 4)) + 1}-${CLOSED_FROM}`) return { complete: true, stored: 0 };
    if (!apiKey || !(await locks.lock('nba:results:history', BACKFILL_EVERY_S))) return { complete: false, stored: 0 };
    return await syncPastResults(db, { today, apiKey, maxRequests, timeoutMs, fetchImpl });
  } catch { return { complete: false, stored: 0 }; }
}

/** Every stored result of the given teams, newest first; empty while there is none. */
export async function teamResults(db, teams) {
  try {
    const list = teams.filter(t => /^[A-Z]{3}$/.test(t)).join(',');
    const { data, error } = await readAll(() => db.from('nba_results').select(COLUMNS).or(`home.in.(${list}),visitor.in.(${list})`).order('game_date', { ascending: false }).order('game_id'));
    return error ? [] : data;
  } catch { return []; }
}

const COLUMNS = 'game_id, season, game_date, home, visitor, home_pts, visitor_pts, home_periods, visitor_periods, overtime, counts';

/** Every stored result of a season; empty (never an error) while the table does not exist yet. */
export async function seasonResults(db, season) {
  try {
    const { data, error } = await readAll(() => db.from('nba_results').select(COLUMNS).eq('season', season).order('game_date', { ascending: false }).order('game_id'));
    return error ? [] : data;
  } catch { return []; }
}

/** The last meetings of two teams before a day, newest first, across the stored seasons. */
export async function meetingsOf(db, a, b, before, limit = 10) {
  try {
    if (![a, b].every(t => /^[A-Z]{3}$/.test(t))) return [];
    const { data, error } = await db.from('nba_results').select(COLUMNS).in('home', [a, b]).in('visitor', [a, b]).lt('game_date', before).order('game_date', { ascending: false }).limit(limit);
    return error ? [] : data;
  } catch { return []; }
}
