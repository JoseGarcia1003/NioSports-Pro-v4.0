// NBA game totals from The Odds API, cached so the free plan (500 credits/month)
// is never spent per visitor. One refresh costs 3 credits (winner, spread and total,
// one region); with a 12 h TTL that is at most ~190 credits per month, which leaves
// room for ~225 of player points. The cache lives in Supabase.

export const TOTALS_KEY = 'niosports:odds:nba:totals:v1';
const LOCK_KEY = `${TOTALS_KEY}:lock`;
export const TOTALS_TTL_SECONDS = 12 * 3600;
export const EMPTY_TTL_SECONDS = 3600;
export const DIAG_KEY = 'niosports:odds:nba:last-error:v1';
const ODDS_URL = 'https://api.the-odds-api.com/v4/sports/basketball_nba/odds';

export function normalizeTotals(events) {
  if (!Array.isArray(events)) throw new Error('Unexpected odds payload');
  return events.map(event => {
    const books = (event.bookmakers || []).map(book => {
      const market = (book.markets || []).find(m => m.key === 'totals');
      const over = market?.outcomes?.find(o => o.name === 'Over');
      const under = market?.outcomes?.find(o => o.name === 'Under');
      if (!over || !under || !Number.isFinite(over.point) || over.point !== under.point) return null;
      if (!Number.isFinite(over.price) || !Number.isFinite(under.price)) return null;
      return { key: book.key, title: book.title, lastUpdate: market.last_update || book.last_update || null, point: over.point, over: over.price, under: under.price };
    }).filter(Boolean);
    return { id: event.id, commenceTime: event.commence_time, home: event.home_team, away: event.away_team, books, consensus: median(books.map(b => b.point)), ...consensusGame(gameBooks(event)) };
  });
}

/** Winner prices, spread and total of each bookmaker, from the home side. */
function gameBooks(event) {
  return (event.bookmakers || []).map(book => {
    const outcome = (key, name) => (book.markets || []).find(m => m.key === key)?.outcomes?.find(o => o.name === name);
    const [h, v, sh, sv, over, under] = [outcome('h2h', event.home_team), outcome('h2h', event.away_team), outcome('spreads', event.home_team), outcome('spreads', event.away_team), outcome('totals', 'Over'), outcome('totals', 'Under')];
    const priced = (...o) => o.every(x => Number.isFinite(x?.price));
    return { key: book.key, title: book.title,
      ...(priced(h, v) && { winner: { home: h.price, visitor: v.price } }),
      ...(priced(sh, sv) && Number.isFinite(sh.point) && sh.point === -sv.point && { spread: { point: sh.point, home: sh.price, visitor: sv.price } }),
      ...(priced(over, under) && Number.isFinite(over.point) && over.point === under.point && { total: { point: over.point, over: over.price, under: under.price } }) };
  }).filter(b => b.winner || b.spread || b.total);
}

/** Median spread and home winning chance across books, without their margin. */
function consensusGame(books) {
  const chances = books.filter(b => b.winner).map(b => (1 / b.winner.home) / (1 / b.winner.home + 1 / b.winner.visitor));
  return { homeChance: median(chances), spread: median(books.filter(b => b.spread).map(b => b.spread.point)) };
}

/** Rows for nba_game_lines: only games that had not started. */
export function gameLineRecords(events, fetchedAt) {
  return events.filter(e => Date.parse(e.commence_time) > Date.parse(fetchedAt))
    .map(e => ({ event_id: e.id, fetched_at: fetchedAt, commence_time: e.commence_time, home: e.home_team, visitor: e.away_team, books: gameBooks(e) }))
    .filter(r => r.books.length);
}

export function median(values) {
  const v = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!v.length) return null;
  const mid = Math.floor(v.length / 2);
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
}

/**
 * Cache store contract: get(key) → payload|null, put(key, payload), lock(key, seconds) → boolean, unlock(key).
 * @param {{ store: any, apiKey: string, fetchImpl?: typeof fetch, now?: number }} deps
 */
export async function getNbaTotals({ store, apiKey, fetchImpl = fetch, now = Date.now() }) {
  if (!apiKey) return { ok: false, reason: 'not_configured' };
  // Without the cache every visitor would spend credits: refuse instead.
  if (!store) return { ok: false, reason: 'cache_unavailable' };

  let cached;
  try { cached = await store.get(TOTALS_KEY); } catch { return { ok: false, reason: 'cache_unavailable' }; }
  const age = cached ? now - Date.parse(cached.fetchedAt) : Infinity;
  // A copy with no game still to start is useless for today's lines: refresh it
  // after an hour instead of waiting for the full TTL.
  const upcoming = cached && Array.isArray(cached.events) && cached.events.some(e => Date.parse(e.commenceTime) > now);
  if (cached && age < (upcoming ? TOTALS_TTL_SECONDS : EMPTY_TTL_SECONDS) * 1000) return { ok: true, ...cached, cached: true };

  // Only one request refreshes; the rest keep serving the previous copy.
  const gotLock = await store.lock(LOCK_KEY, 60).catch(() => false);
  if (!gotLock) return cached ? { ok: true, ...cached, cached: true, stale: true } : { ok: false, reason: 'refreshing' };

  try {
    const url = `${ODDS_URL}?${new URLSearchParams({ apiKey, regions: 'us', markets: 'h2h,spreads,totals', oddsFormat: 'decimal', dateFormat: 'iso' })}`;
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(8000) });
    const remaining = Number(res.headers.get('x-requests-remaining'));
    if (!res.ok) {
      await store.put(DIAG_KEY, { market: 'totals', at: new Date(now).toISOString(), upstreamStatus: res.status, quotaRemaining: Number.isFinite(remaining) ? remaining : null }).catch(() => {});
      return cached ? { ok: true, ...cached, cached: true, stale: true } : { ok: false, reason: 'upstream_error', upstreamStatus: res.status };
    }
    const raw = await res.json();
    const payload = {
      source: 'The Odds API',
      fetchedAt: new Date(now).toISOString(),
      quotaRemaining: Number.isFinite(remaining) ? remaining : null,
      events: normalizeTotals(raw)
    };
    await store.put(TOTALS_KEY, payload);
    // Permanent copy of what was just bought; losing it must not hide the lines.
    await store.archiveGameLines?.(gameLineRecords(raw, payload.fetchedAt)).catch(e => console.error('[odds] archive failed', e?.message));
    return { ok: true, ...payload, cached: false };
  } catch {
    return cached ? { ok: true, ...cached, cached: true, stale: true } : { ok: false, reason: 'network_error' };
  } finally {
    await store.unlock(LOCK_KEY).catch(() => {});
  }
}

export { sameTeam } from '$lib/product/teams.js';

// Supabase-backed store (server only, service role; tables provider_cache/provider_locks).
export function supabaseStore(db) {
  return {
    async get(key) {
      const { data, error } = await db.from('provider_cache').select('payload').eq('key', key).maybeSingle();
      if (error) throw error;
      return data?.payload ?? null;
    },
    async put(key, payload) {
      const { error } = await db.from('provider_cache').upsert({ key, payload, updated_at: new Date().toISOString() });
      if (error) throw error;
    },
    async archiveLines(rows) {
      if (!rows.length) return;
      const { error } = await db.from('nba_player_lines').upsert(rows, { onConflict: 'event_id,market,player_key,fetched_at', ignoreDuplicates: true });
      if (error) throw error;
    },
    async archiveGameLines(rows) {
      if (!rows.length) return;
      const { error } = await db.from('nba_game_lines').upsert(rows, { onConflict: 'event_id,fetched_at', ignoreDuplicates: true });
      if (error) throw error;
    },
    async lock(key, seconds) {
      const { data, error } = await db.rpc('try_provider_lock', { p_key: key, p_seconds: seconds });
      if (error) throw error;
      return data === true;
    },
    async unlock(key) {
      await db.from('provider_locks').delete().eq('key', key);
    }
  };
}

// ── Player props (points) ──────────────────────────────────────────────────
// Credit budget (free plan: 500/month; this market costs 1 credit per game):
// each game is requested at most once per day and only on its game day (within
// 20 h of tip-off). Later visits reuse the stored lines and only fetch games not
// yet in the cache, so a typical month stays near one credit per NBA game. A
// reserve is always kept for game totals.
export const PROPS_KEY = 'niosports:odds:nba:player-points:v1';
const PROPS_LOCK = `${PROPS_KEY}:lock`;
export const PROPS_WINDOW_HOURS = 20;
export const PROPS_REFETCH_HOURS = 24;
export const QUOTA_RESERVE = 60;
const EVENT_URL = id => `https://api.the-odds-api.com/v4/sports/basketball_nba/events/${encodeURIComponent(id)}/odds`;

export { playerKey } from '$lib/product/teams.js';
import { playerKey } from '$lib/product/teams.js';

/** Below this price a side is a heavy favourite: the book is offering an alternate line, not its main one. */
export const MIN_MAIN_PRICE = 1.6;
/** Median of the books' main lines; every book when none looks like a main line. */
export function consensusLine(books) {
  const main = books.filter(b => Math.min(b.over, b.under) >= MIN_MAIN_PRICE);
  return median((main.length ? main : books).map(b => b.point));
}

/** Consensus over/under line per player from one event's bookmakers. */
export function normalizePlayerPoints(eventPayload) {
  const byPlayer = new Map();
  for (const book of eventPayload?.bookmakers || []) {
    const market = (book.markets || []).find(m => m.key === 'player_points');
    if (!market) continue;
    const sides = new Map();
    for (const o of market.outcomes || []) {
      if (!o.description || !Number.isFinite(o.point) || !Number.isFinite(o.price)) continue;
      const k = playerKey(o.description);
      const entry = sides.get(k) || { name: o.description };
      if (o.name === 'Over') entry.over = o; else if (o.name === 'Under') entry.under = o;
      sides.set(k, entry);
    }
    for (const [k, s] of sides) {
      if (!s.over || !s.under || s.over.point !== s.under.point) continue;
      const list = byPlayer.get(k) || { name: s.name, books: [] };
      list.books.push({ key: book.key, title: book.title, point: s.over.point, over: s.over.price, under: s.under.price });
      byPlayer.set(k, list);
    }
  }
  const out = {};
  for (const [k, v] of byPlayer) out[k] = { name: v.name, books: v.books, consensus: consensusLine(v.books) };
  return out;
}

/** Rows for nba_player_lines: only the games fetched in this refresh. */
export function lineRecords(payload) {
  return Object.entries(payload.players).flatMap(([key, p]) => {
    const event = payload.events[p.eventId];
    if (!event || event.fetchedAt !== payload.fetchedAt || !Number.isFinite(p.consensus)) return [];
    return [{ event_id: p.eventId, market: payload.market, player_key: key, fetched_at: event.fetchedAt, player_name: p.name, commence_time: event.commenceTime, consensus: p.consensus, books: p.books }];
  });
}

/**
 * Lines per player for upcoming games, fetched game by game and cached.
 * @param {{ store: any, apiKey: string, events: Array<{id:string, commenceTime:string}>, quotaHint?: number|null, fetchImpl?: typeof fetch, now?: number }} deps
 */
export async function getNbaPlayerPoints({ store, apiKey, events, quotaHint = null, fetchImpl = fetch, now = Date.now() }) {
  if (!apiKey) return { ok: false, reason: 'not_configured' };
  if (!store) return { ok: false, reason: 'cache_unavailable' };
  let cached;
  try { cached = await store.get(PROPS_KEY); } catch { return { ok: false, reason: 'cache_unavailable' }; }
  const known = cached?.events && typeof cached.events === 'object' ? { ...cached.events } : {};
  // Older cache format (one timestamp for every game): treat its games as fetched then.
  if (cached && !cached.events && Number.isFinite(Date.parse(cached.fetchedAt))) {
    const starts = new Map((events || []).map(e => [e.id, e.commenceTime]));
    for (const v of Object.values(cached.players || {})) if (v.eventId && !known[v.eventId]) known[v.eventId] = { fetchedAt: cached.fetchedAt, commenceTime: starts.get(v.eventId) ?? cached.fetchedAt };
  }

  const soon = (events || []).filter(e => { const t = Date.parse(e.commenceTime); return t > now && t - now < PROPS_WINDOW_HOURS * 3600 * 1000; });
  // Only games without a copy from the last 24 h cost a credit.
  const due = soon.filter(e => !known[e.id] || now - Date.parse(known[e.id].fetchedAt) >= PROPS_REFETCH_HOURS * 3600 * 1000);
  const serve = extra => (cached ? { ok: true, ...cached, cached: true, ...extra } : null);
  if (!due.length) return serve({}) ?? { ok: false, reason: soon.length ? 'refreshing' : 'no_upcoming_games' };
  if (Number.isFinite(quotaHint) && quotaHint < QUOTA_RESERVE) return serve({ stale: true }) ?? { ok: false, reason: 'quota_reserved' };
  const gotLock = await store.lock(PROPS_LOCK, 120).catch(() => false);
  if (!gotLock) return serve({ stale: true }) ?? { ok: false, reason: 'refreshing' };
  try {
    // Keep lines of games that have not finished long ago; drop the rest.
    const keepEvent = id => known[id] && Date.parse(known[id].commenceTime) > now - 12 * 3600 * 1000;
    const players = Object.fromEntries(Object.entries(cached?.players || {}).filter(([, v]) => keepEvent(v.eventId)));
    const eventsOut = Object.fromEntries(Object.entries(known).filter(([id]) => keepEvent(id)));
    let remaining = Number.isFinite(quotaHint) ? quotaHint : (Number.isFinite(cached?.quotaRemaining) ? cached.quotaRemaining : null);
    let lastCost = cached?.creditsPerGame ?? null, fetched = 0, lastError = null;
    for (const event of due) {
      if (remaining != null && remaining < QUOTA_RESERVE) break;
      const url = `${EVENT_URL(event.id)}?${new URLSearchParams({ apiKey, regions: 'us', markets: 'player_points', oddsFormat: 'decimal', dateFormat: 'iso' })}`;
      const res = await fetchImpl(url, { signal: AbortSignal.timeout(8000) });
      const r = Number(res.headers.get('x-requests-remaining'));
      const c = Number(res.headers.get('x-requests-last'));
      if (Number.isFinite(r)) remaining = r;
      if (Number.isFinite(c)) lastCost = c;
      if (!res.ok) { lastError = res.status; continue; }
      fetched++;
      for (const [k, v] of Object.entries(players)) if (v.eventId === event.id) delete players[k];
      for (const [k, v] of Object.entries(normalizePlayerPoints(await res.json()))) players[k] = { ...v, eventId: event.id };
      eventsOut[event.id] = { fetchedAt: new Date(now).toISOString(), commenceTime: event.commenceTime };
    }
    if (!fetched) {
      // Leave a trace (no key, no payload) so a silent failure can be diagnosed later.
      await store.put(DIAG_KEY, { market: 'player_points', at: new Date(now).toISOString(), upstreamStatus: lastError, quotaRemaining: remaining, games: due.length }).catch(() => {});
      return serve({ stale: true }) ?? { ok: false, reason: 'upstream_error', upstreamStatus: lastError };
    }
    const payload = { source: 'The Odds API', market: 'player_points', fetchedAt: new Date(now).toISOString(), quotaRemaining: remaining, creditsPerGame: lastCost, games: Object.keys(eventsOut).length, events: eventsOut, players };
    await store.put(PROPS_KEY, payload);
    // Permanent copy of what was just bought; losing it must not hide the lines.
    await store.archiveLines?.(lineRecords(payload)).catch(e => console.error('[odds] archive failed', e?.message));
    return { ok: true, ...payload, cached: false, fetchedNow: fetched };
  } catch {
    return serve({ stale: true }) ?? { ok: false, reason: 'network_error' };
  } finally {
    await store.unlock(PROPS_LOCK).catch(() => {});
  }
}
