// @vitest-environment node
import { it, expect, vi } from 'vitest';
vi.mock('$env/dynamic/private', () => ({ env: {} }));
import { boxScoresFresh } from '../../src/lib/nba/freshness.js';
import { auditData } from '../../src/lib/server/data-audit.js';
import { runDaily, withDeadline, pruneSchedules } from '../../src/lib/server/daily.js';

function fakeDb() {
  const runs = [];
  const chain = () => { const q = { select: () => q, order: () => q, limit: () => q, in: () => q, eq: () => q, gte: () => q, delete: () => q, like: () => q, lt: () => q, maybeSingle: async () => ({ data: null, error: null }), then: (r) => r({ data: [], error: null }) }; return q; };
  return { runs, rpc: async () => ({ data: [], error: null }), from: t => (t === 'ingest_runs' ? { insert: async r => { runs.push(r); return { error: null }; } } : { ...chain(), upsert: async () => ({ error: null }), insert: async () => ({ error: null }) }) };
}

it('withDeadline returns the fallback instead of waiting for a hung step', async () => {
  expect(await withDeadline(new Promise(() => {}), 20, 'late')).toBe('late');
  expect(await withDeadline(Promise.resolve('ok'), 20, 'late')).toBe('ok');
});

it('a step that fails cannot stop the others, and the run touches nothing but the NBA', async () => {
  const db = fakeDb();
  const result = await runDaily(db, {}, { results: async () => { throw new Error('down'); }, edition: async () => ({ day: '2026-11-13', edition: null, created: false, reason: 'data_stale' }) });
  expect(Object.keys(result.steps)).toEqual(['anchors', 'boxScores', 'injuries', 'results', 'history', 'bets', 'audit', 'cache', 'edition']);
  expect(result.steps.results).toEqual({ status: 'failed' });
  expect(result.steps.edition).toMatchObject({ sealed: false, reason: 'data_stale' });
  expect(new Set(db.runs.map(r => r.sport))).toEqual(new Set(['nba']));
}, 15000);

it('box scores have a freshness limit: three days, and nothing without a date', () => {
  expect(boxScoresFresh('2026-11-05', '2026-11-07')).toBe(true);
  expect(boxScoresFresh('2026-11-04', '2026-11-07')).toBe(true);
  expect(boxScoresFresh('2026-11-03', '2026-11-07')).toBe(false);
  expect(boxScoresFresh(null, '2026-11-07')).toBe(false);
});

it('it reports how fresh the stored box scores are', async () => {
  const db = fakeDb();
  const result = await runDaily(db, {}, { edition: async () => ({ day: '2026-11-13', edition: null, created: false, reason: 'data_stale' }) });
  expect(result.steps.boxScores).toMatchObject({ status: 'skipped', fresh: false });
  // Weeks without a delivery must leave a trace instead of silence.
  expect(db.runs.filter(r => r.kind === 'boxscores')).toEqual([expect.objectContaining({ provider: 'nba-stats-ingest', status: 'failed', error_code: 'data_stale', data_as_of: null })]);
  // Without a key the results step says so; it never blocks the others.
  expect(result.steps.results).toMatchObject({ status: 'skipped', error: 'no_configured_provider' });
}, 15000);

it('stores the box scores before settling bets, and reads the injuries before the edition', async () => {
  const order = [], step = (name, value) => async () => { order.push(name); return value; };
  const result = await runDaily(fakeDb(), {}, { results: step('results', { status: 'ok' }), past: async () => ({}), box: step('box', { games: 3, error: null }), injuries: step('injuries', { players: [{}, {}] }), bets: step('bets', { settled: 1, pending: 0 }), edition: step('edition', { day: 'x', edition: null, created: false, reason: 'data_stale' }) });
  expect(order.indexOf('results')).toBeLessThan(order.indexOf('box')); expect(order.indexOf('box')).toBeLessThan(order.indexOf('bets')); expect(order.at(-1)).toBe('edition');
  expect(result.steps).toMatchObject({ boxScores: { synced: 3 }, injuries: { status: 'ok', players: 2 } });
}, 15000);

it('prunes only cached live box scores and day schedules older than two weeks', async () => {
  const calls = [];
  const db = { from: t => { const c = { t }; const q = { delete: () => { c.op = 'delete'; return q; }, like: (k, v) => { c.like = v; return q; }, lt: async (k, v) => { c.lt = v; calls.push(c); return { error: null }; } }; return q; } };
  expect(await pruneSchedules(db, Date.parse('2026-12-24T12:00:00Z'))).toEqual({ status: 'ok' });
  expect(calls).toEqual(['nba:schedule:%', 'nba:box:%'].map(like => ({ t: 'provider_cache', op: 'delete', like, lt: '2026-12-10T12:00:00.000Z' })));
});

it('the data check reports what does not match, and says so when it could not run', async () => {
  const issues = [{ check: 'home_side', n: 1, sample: ['2026-11-07 IND'] }];
  const db = Object.assign(fakeDb(), { rpc: async (name, args) => ({ data: name === 'nba_data_audit' && args.p_season === '2026-27' ? { games: 452, through: '2026-12-25', issues } : [], error: null }) });
  expect(await auditData(db, { season: '2026-27' })).toEqual({ status: 'partial', games: 452, issues });
  expect(db.runs[0]).toMatchObject({ kind: 'audit', status: 'partial', records_in: 452, records_valid: 451, records_rejected: 1, error_code: 'data_mismatch', details: { issues } });
  issues.length = 0;
  expect(await auditData(db, { season: '2026-27' })).toMatchObject({ status: 'ok' });
  expect(await auditData({ ...db, rpc: async () => ({ data: null, error: { message: 'x' } }) }, { season: '2026-27' })).toMatchObject({ status: 'failed' });
  expect(db.runs.at(-1)).toMatchObject({ kind: 'audit', status: 'failed' });
});
