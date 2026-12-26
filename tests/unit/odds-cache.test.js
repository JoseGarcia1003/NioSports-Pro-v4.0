import { describe, it, expect, vi } from 'vitest';
import { gameLineRecords, getNbaTotals, normalizeTotals, median, sameTeam, supabaseStore, TOTALS_KEY, DIAG_KEY } from '../../src/lib/server/odds-cache.js';

const event = (books) => ({ id: 'e1', commence_time: '2026-11-01T20:30:00Z', home_team: 'Orlando Magic', away_team: 'Boston Celtics', bookmakers: books });
const book = (key, point, over = 1.91, under = 1.91) => ({ key, title: key, markets: [{ key: 'totals', last_update: '2026-11-01T18:00:00Z', outcomes: [{ name: 'Over', price: over, point }, { name: 'Under', price: under, point }] }] });

function fakeRedis(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    store,
    get: vi.fn(async k => store.get(k) ?? null),
    put: vi.fn(async (k, v) => { store.set(k, v); }),
    lock: vi.fn(async k => { if (store.has(k)) return false; store.set(k, '1'); return true; }),
    unlock: vi.fn(async k => { store.delete(k); })
  };
}
const okResponse = body => new Response(JSON.stringify(body), { status: 200, headers: { 'x-requests-remaining': '499' } });

describe('NBA totals cache', () => {
  it('normalizes totals and computes the consensus line', () => {
    const [e] = normalizeTotals([event([book('a', 227.5), book('b', 228.5), book('c', 228.5)])]);
    expect(e.books).toHaveLength(3);
    expect(e.consensus).toBe(228.5);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(median([])).toBeNull();
  });

  it('keeps winner, spread and total of each book, and archives only games not started', async () => {
    const full = (key, home, visitor, spread) => ({ ...book(key, 220.5), markets: [...book(key, 220.5).markets, { key: 'h2h', outcomes: [{ name: 'Orlando Magic', price: home }, { name: 'Boston Celtics', price: visitor }] },
      { key: 'spreads', outcomes: [{ name: 'Orlando Magic', price: 1.9, point: spread }, { name: 'Boston Celtics', price: 1.9, point: -spread }] }] });
    const events = [event([full('a', 1.5, 2.75, -4.5), full('b', 1.6, 2.4, -3.5)])], at = Date.parse('2026-11-01T18:00:00Z');
    const [e] = normalizeTotals(events);
    expect(e.spread).toBe(-4);
    expect(e.homeChance).toBeCloseTo((2.75 / 4.25 + 2.4 / 4) / 2, 6);
    const saved = [], redis = { ...fakeRedis(), archiveGameLines: async rows => void saved.push(...rows) };
    await getNbaTotals({ store: redis, apiKey: 'k', fetchImpl: async () => okResponse(events), now: at });
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ event_id: 'e1', home: 'Orlando Magic', visitor: 'Boston Celtics' });
    expect(saved[0].books[0]).toEqual({ key: 'a', title: 'a', winner: { home: 1.5, visitor: 2.75 }, spread: { point: -4.5, home: 1.9, visitor: 1.9 }, total: { point: 220.5, over: 1.91, under: 1.91 } });
    expect(gameLineRecords(events, '2026-11-01T21:00:00Z')).toEqual([]);
    const broken = { ...fakeRedis(), archiveGameLines: async () => { throw new Error('down'); } };
    expect((await getNbaTotals({ store: broken, apiKey: 'k', fetchImpl: async () => okResponse(events), now: at })).ok).toBe(true);
  });

  it('drops bookmakers with inconsistent over/under lines', () => {
    const bad = { key: 'x', title: 'x', markets: [{ key: 'totals', outcomes: [{ name: 'Over', price: 1.9, point: 227.5 }, { name: 'Under', price: 1.9, point: 228.5 }] }] };
    expect(normalizeTotals([event([bad])])[0].books).toEqual([]);
  });

  it('refuses to call the provider without a cache, to protect the credit quota', async () => {
    const fetchImpl = vi.fn();
    expect(await getNbaTotals({ store: null, apiKey: 'k', fetchImpl })).toEqual({ ok: false, reason: 'cache_unavailable' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('serves a fresh cached copy without spending credits', async () => {
    const now = Date.parse('2026-11-01T20:00:00Z');
    const redis = fakeRedis({ [TOTALS_KEY]: { source: 'The Odds API', fetchedAt: '2026-11-01T18:00:00Z', events: [{ id: 'e1', commenceTime: '2026-11-01T23:00:00Z' }] } });
    const fetchImpl = vi.fn();
    const r = await getNbaTotals({ store: redis, apiKey: 'k', fetchImpl, now });
    expect(r.ok).toBe(true);
    expect(r.cached).toBe(true);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('refreshes after an hour when the cached copy has no game left to start', async () => {
    const now = Date.parse('2026-11-02T01:00:00Z');
    const old = { source: 'The Odds API', fetchedAt: '2026-11-01T21:00:00Z', events: [{ id: 'e1', commenceTime: '2026-11-01T23:30:00Z' }] };
    const fetchImpl = vi.fn(async () => okResponse([event([book('a', 227.5)])]));
    const r = await getNbaTotals({ store: fakeRedis({ [TOTALS_KEY]: old }), apiKey: 'k', fetchImpl, now });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(r.cached).toBe(false);
    const recent = { ...old, fetchedAt: '2026-11-02T00:30:00Z' };
    const again = vi.fn();
    expect((await getNbaTotals({ store: fakeRedis({ [TOTALS_KEY]: recent }), apiKey: 'k', fetchImpl: again, now })).cached).toBe(true);
    expect(again).not.toHaveBeenCalled();
  });

  it('records the upstream status of a failed refresh for diagnosis', async () => {
    const redis = fakeRedis();
    const r = await getNbaTotals({ store: redis, apiKey: 'k', fetchImpl: async () => new Response('{}', { status: 401 }), now: Date.parse('2026-11-02T01:00:00Z') });
    expect(r).toMatchObject({ ok: false, upstreamStatus: 401 });
    expect(redis.store.get(DIAG_KEY)).toMatchObject({ market: 'totals', upstreamStatus: 401 });
    expect(JSON.stringify(redis.store.get(DIAG_KEY))).not.toContain('apiKey');
  });

  it('refreshes once when stale and stores the result', async () => {
    const now = Date.parse('2026-11-02T03:00:00Z');
    const redis = fakeRedis({ [TOTALS_KEY]: { fetchedAt: '2026-11-01T18:00:00Z', events: [] } });
    const fetchImpl = vi.fn().mockResolvedValue(okResponse([event([book('a', 228.5)])]));
    const r = await getNbaTotals({ store: redis, apiKey: 'k', fetchImpl, now });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(String(fetchImpl.mock.calls[0][0])).toContain('markets=h2h%2Cspreads%2Ctotals');
    expect(r.cached).toBe(false);
    expect(r.quotaRemaining).toBe(499);
    expect(redis.store.get(TOTALS_KEY).events[0].consensus).toBe(228.5);
  });

  it('keeps serving the old copy while another request holds the refresh lock', async () => {
    const now = Date.parse('2026-11-02T03:00:00Z');
    const redis = fakeRedis({ [TOTALS_KEY]: { fetchedAt: '2026-11-01T18:00:00Z', events: [] }, [`${TOTALS_KEY}:lock`]: '1' });
    const fetchImpl = vi.fn();
    const r = await getNbaTotals({ store: redis, apiKey: 'k', fetchImpl, now });
    expect(r.stale).toBe(true);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('reports an upstream failure without inventing lines', async () => {
    const redis = fakeRedis();
    const fetchImpl = vi.fn().mockResolvedValue(new Response('{}', { status: 401 }));
    expect(await getNbaTotals({ store: redis, apiKey: 'k', fetchImpl })).toEqual({ ok: false, reason: 'upstream_error', upstreamStatus: 401 });
  });

  it('matches team names across providers by nickname', () => {
    expect(sameTeam('Los Angeles Clippers', 'Clippers')).toBe(true);
    expect(sameTeam('Portland Trail Blazers', 'Trail Blazers')).toBe(true);
    expect(sameTeam('Los Angeles Lakers', 'Clippers')).toBe(false);
  });

  it('maps the store contract onto Supabase tables and the lock function', async () => {
    const calls = [];
    const chain = { select: () => chain, eq: () => chain, maybeSingle: async () => ({ data: { payload: { x: 1 } }, error: null }), upsert: async row => { calls.push(['upsert', row.key]); return { error: null }; }, delete: () => ({ eq: async () => { calls.push(['delete']); return {}; } }) };
    const db = { from: t => { calls.push(['from', t]); return chain; }, rpc: async (fn, args) => { calls.push(['rpc', fn, args.p_seconds]); return { data: true, error: null }; } };
    const s = supabaseStore(db);
    expect(await s.get('k')).toEqual({ x: 1 });
    expect(await s.lock('k', 60)).toBe(true);
    await s.put('k', {});
    await s.unlock('k');
    expect(calls).toContainEqual(['from', 'provider_cache']);
    expect(calls).toContainEqual(['rpc', 'try_provider_lock', 60]);
    expect(calls).toContainEqual(['from', 'provider_locks']);
  });
});

import { consensusLine, playerKey, normalizePlayerPoints, getNbaPlayerPoints, PROPS_KEY } from '../../src/lib/server/odds-cache.js';
describe('player points lines', () => {
  const ev = { bookmakers: [
    { key: 'a', title: 'A', markets: [{ key: 'player_points', outcomes: [{ name: 'Over', description: 'Luka Dončić', point: 33.5, price: 1.9 }, { name: 'Under', description: 'Luka Dončić', point: 33.5, price: 1.9 }, { name: 'Over', description: 'Jaren Jackson Jr.', point: 18.5, price: 1.8 }, { name: 'Under', description: 'Jaren Jackson Jr.', point: 19.5, price: 1.9 }] }] },
    { key: 'b', title: 'B', markets: [{ key: 'player_points', outcomes: [{ name: 'Over', description: 'Luka Doncic', point: 34.5, price: 1.9 }, { name: 'Under', description: 'Luka Doncic', point: 34.5, price: 1.9 }] }] }
  ] };
  it('matches names regardless of accents and suffixes', () => {
    expect(playerKey('Luka Dončić')).toBe(playerKey('LUKA DONCIC'));
    expect(playerKey('Jaren Jackson Jr.')).toBe('jaren jackson');
    expect(playerKey('R.J. Barrett')).toBe(playerKey('RJ Barrett'));
    expect(playerKey('Herb Jones')).toBe(playerKey('Herbert Jones'));
  });
  it('builds a consensus per player and drops inconsistent sides', () => {
    const out = normalizePlayerPoints(ev);
    expect(out['luka doncic'].consensus).toBe(33.5); // a line some book offers, never the 34 in between
    expect(out['luka doncic'].books).toHaveLength(2);
    expect(out['jaren jackson']).toBeUndefined();
  });
  const store = () => { const m = new Map(); return { m, get: async k => m.get(k) ?? null, put: async (k, v) => m.set(k, v), lock: async k => (m.has(k) ? false : (m.set(k, 1), true)), unlock: async k => m.delete(k) }; };
  const now = Date.parse('2026-11-02T15:00:00Z');
  const events = [{ id: 'e1', commenceTime: '2026-11-02T23:00:00Z' }, { id: 'e2', commenceTime: '2026-11-02T10:00:00Z' }];
  it('only queries upcoming games and records quota and cost', async () => {
    const s = store();
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify(ev), { headers: { 'x-requests-remaining': '480', 'x-requests-last': '1' } }));
    const r = await getNbaPlayerPoints({ store: s, apiKey: 'k', events, quotaHint: 490, fetchImpl, now });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(String(fetchImpl.mock.calls[0][0])).toContain('/events/e1/odds');
    expect(String(fetchImpl.mock.calls[0][0])).toContain('markets=player_points');
    expect(r).toMatchObject({ ok: true, quotaRemaining: 480, creditsPerGame: 1, games: 1 });
    expect(s.m.get(PROPS_KEY).players['luka doncic'].eventId).toBe('e1');
  });
  it('leaves alternate long-shot lines out of the consensus', () => {
    const book = (point, over, under) => ({ point, over, under });
    expect(consensusLine([book(20.5, 1.84, 1.92), book(20.5, 1.88, 1.88), book(21.5, 1.93, 1.8), book(21.5, 1.98, 1.8), book(20.5, 1.8, 1.95), book(24.5, 3, 1.36)])).toBe(20.5);
    expect(consensusLine([book(24.5, 3, 1.36)])).toBe(24.5);
  });
  it('never invents a line between two real ones: takes the one with the most even prices', () => {
    const book = (point, over, under) => ({ point, over, under });
    expect(consensusLine([book(12.5, 1.7, 2.1), book(12.5, 1.72, 2.08), book(13.5, 1.9, 1.88), book(13.5, 1.95, 1.8), book(15.5, 3, 1.36)])).toBe(13.5);
    expect(consensusLine([book(12.5, 1.9, 1.9), book(13.5, 2.1, 1.7)])).toBe(12.5);
    expect(consensusLine([])).toBeNull();
  });
  it('archives only what was just bought, and an archive failure does not hide the lines', async () => {
    const saved = [];
    const fetchImpl = async () => new Response(JSON.stringify(ev));
    const s = { ...store(), archiveLines: async rows => { saved.push(...rows); } };
    s.m.set(PROPS_KEY, { market: 'player_points', fetchedAt: '2026-11-02T14:00:00Z', events: { e9: { fetchedAt: '2026-11-02T14:00:00Z', commenceTime: '2026-11-02T23:30:00Z' } }, players: { old: { name: 'Old', eventId: 'e9', consensus: 9.5, books: [{}] } } });
    await getNbaPlayerPoints({ store: s, apiKey: 'k', events, quotaHint: 400, fetchImpl, now });
    expect(saved).toEqual([expect.objectContaining({ event_id: 'e1', player_key: 'luka doncic', consensus: 33.5, fetched_at: new Date(now).toISOString(), commence_time: '2026-11-02T23:00:00Z' })]);
    const broken = { ...store(), archiveLines: async () => { throw new Error('down'); } };
    expect(await getNbaPlayerPoints({ store: broken, apiKey: 'k', events, quotaHint: 400, fetchImpl, now })).toMatchObject({ ok: true, cached: false });
  });
  it('records why no game could be fetched', async () => {
    const s = store();
    const r = await getNbaPlayerPoints({ store: s, apiKey: 'k', events, quotaHint: 400, fetchImpl: async () => new Response('{}', { status: 422 }), now });
    expect(r).toMatchObject({ ok: false, reason: 'upstream_error', upstreamStatus: 422 });
    expect(s.m.get(DIAG_KEY)).toMatchObject({ market: 'player_points', upstreamStatus: 422, games: 1 });
  });
  it('keeps a quota reserve for game totals', async () => {
    const fetchImpl = vi.fn();
    expect(await getNbaPlayerPoints({ store: store(), apiKey: 'k', events, quotaHint: 40, fetchImpl, now })).toEqual({ ok: false, reason: 'quota_reserved' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
  describe('credit budget: one request per game per day, on game day only', () => {
    const at = iso => Date.parse(iso);
    const evs = [{ id: 'e1', commenceTime: '2026-11-02T23:00:00Z' }, { id: 'e3', commenceTime: '2026-11-03T00:30:00Z' }, { id: 'later', commenceTime: '2026-11-03T23:00:00Z' }];
    const okFetch = () => vi.fn(async () => new Response(JSON.stringify(ev), { headers: { 'x-requests-remaining': '470', 'x-requests-last': '1' } }));
    it('reuses a game fetched today and only pays for games not yet cached', async () => {
      const s = store();
      s.m.set(PROPS_KEY, { fetchedAt: '2026-11-02T12:00:00Z', events: { e1: { fetchedAt: '2026-11-02T12:00:00Z', commenceTime: '2026-11-02T23:00:00Z' } }, players: { 'old one': { name: 'Old One', books: [], consensus: 20, eventId: 'e1' } } });
      const fetchImpl = okFetch();
      const r = await getNbaPlayerPoints({ store: s, apiKey: 'k', events: evs, quotaHint: 400, fetchImpl, now: at('2026-11-02T15:00:00Z') });
      expect(fetchImpl).toHaveBeenCalledTimes(1);
      expect(String(fetchImpl.mock.calls[0][0])).toContain('/events/e3/odds');
      expect(r.players['old one'].eventId).toBe('e1');
      expect(r.players['luka doncic'].eventId).toBe('e3');
      expect(Object.keys(r.events).sort()).toEqual(['e1', 'e3']);
      const again = okFetch();
      expect((await getNbaPlayerPoints({ store: s, apiKey: 'k', events: evs, quotaHint: 400, fetchImpl: again, now: at('2026-11-02T18:00:00Z') })).cached).toBe(true);
      expect(again).not.toHaveBeenCalled();
    });
    it('never requests games beyond 20 h from now', async () => {
      const fetchImpl = okFetch();
      await getNbaPlayerPoints({ store: store(), apiKey: 'k', events: evs, quotaHint: 400, fetchImpl, now: at('2026-11-02T15:00:00Z') });
      expect(fetchImpl.mock.calls.map(c => String(c[0]).match(/events\/(\w+)\//)[1])).toEqual(['e1', 'e3']);
    });
    it('refreshes a game only after 24 h and drops games that ended', async () => {
      const s = store();
      s.m.set(PROPS_KEY, { fetchedAt: '2026-11-01T10:00:00Z', events: { e1: { fetchedAt: '2026-11-01T10:00:00Z', commenceTime: '2026-11-02T23:00:00Z' }, gone: { fetchedAt: '2026-11-01T10:00:00Z', commenceTime: '2026-11-01T23:00:00Z' } }, players: { 'gone player': { name: 'Gone', books: [], consensus: 9, eventId: 'gone' } } });
      const fetchImpl = okFetch();
      const r = await getNbaPlayerPoints({ store: s, apiKey: 'k', events: [evs[0]], quotaHint: 400, fetchImpl, now: at('2026-11-02T15:00:00Z') });
      expect(fetchImpl).toHaveBeenCalledTimes(1);
      expect(r.events.gone).toBeUndefined();
      expect(r.players['gone player']).toBeUndefined();
    });
    it('treats the previous cache format as already fetched (no double charge on deploy)', async () => {
      const s = store();
      s.m.set(PROPS_KEY, { fetchedAt: '2026-11-02T08:00:00Z', players: { 'luka doncic': { name: 'Luka Dončić', books: [], consensus: 33.5, eventId: 'e1' } } });
      const fetchImpl = okFetch();
      const r = await getNbaPlayerPoints({ store: s, apiKey: 'k', events: [evs[0]], quotaHint: 400, fetchImpl, now: at('2026-11-02T15:00:00Z') });
      expect(fetchImpl).not.toHaveBeenCalled();
      expect(r.players['luka doncic'].consensus).toBe(33.5);
    });
  });
});
