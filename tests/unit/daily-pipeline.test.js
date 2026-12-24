// @vitest-environment node
import { it, expect, vi } from 'vitest';
vi.mock('$env/dynamic/private', () => ({ env: {} }));
import { runDaily, withDeadline, pruneSchedules } from '../../src/lib/server/daily.js';
import { syncNbaBoxScores } from '../../src/lib/server/nba-boxscore-sync.js';

function fakeDb() {
  const runs = [];
  const chain = () => { const q = { select: () => q, order: () => q, limit: () => q, in: () => q, eq: () => q, gte: () => q, delete: () => q, like: () => q, lt: () => q, maybeSingle: async () => ({ data: null, error: null }), then: (r) => r({ data: [], error: null }) }; return q; };
  return { runs, rpc: async () => ({ data: [], error: null }), from: t => (t === 'ingest_runs' ? { insert: async r => { runs.push(r); return { error: null }; } } : { ...chain(), upsert: async () => ({ error: null }), insert: async () => ({ error: null }) }) };
}

it('withDeadline returns the fallback instead of waiting for a hung step', async () => {
  expect(await withDeadline(new Promise(() => {}), 20, 'late')).toBe('late');
  expect(await withDeadline(Promise.resolve('ok'), 20, 'late')).toBe('ok');
});

it('a provider that never answers cannot stop the other steps or the run from finishing', async () => {
  const db = fakeDb();
  const hung = () => new Promise(() => {});
  const result = await runDaily(db, {}, { boxScoreBudgetMs: 50, boxScoreProvider: { id: 'x' }, sync: hung, edition: async () => ({ day: '2026-11-13', edition: null, created: false, reason: 'data_stale' }) });
  expect(result.steps.boxScores).toEqual({ status: 'failed', error: 'deadline_exceeded' });
  // Schedules of the four sports were still attempted and recorded (skipped: no providers configured here).
  expect(Object.keys(result.steps.schedules)).toEqual(['nba', 'football', 'tennis', 'mlb']);
  expect(db.runs.filter(r => r.kind === 'schedule').length).toBeGreaterThanOrEqual(3);
  expect(result.steps.edition).toMatchObject({ sealed: false, reason: 'data_stale' });
}, 15000);

it('the box score sync always records its run inside its own budget, even when every request hangs until its timeout', async () => {
  const db = fakeDb(); let t = 0;
  // Each provider call "takes" its whole timeout and then fails, as an unreachable host would.
  const slow = async ({ timeoutMs }) => { t += timeoutMs; throw Object.assign(new Error('timeout'), { code: 'timeout' }); };
  const r = await syncNbaBoxScores(db, { today: '2026-11-13', budgetMs: 25000, now: () => t, provider: { id: 'licensed-feed', limits: { capacity: 100, perMs: 1000 }, schedule: slow, scoreboard: slow, boxScore: slow } });
  expect(r).toMatchObject({ status: 'failed', error_code: 'timeout' });
  expect(t).toBeLessThanOrEqual(25000);
  expect(db.runs).toHaveLength(1); expect(db.runs[0]).toMatchObject({ kind: 'boxscores', status: 'failed' });
});

it('without a server-capable provider it only reports how fresh the stored box scores are', async () => {
  const db = fakeDb();
  const result = await runDaily(db, {}, { edition: async () => ({ day: '2026-11-13', edition: null, created: false, reason: 'data_stale' }) });
  expect(result.steps.boxScores).toMatchObject({ status: 'skipped', error: 'no_server_provider', fresh: false });
  // Weeks without a delivery must leave a trace instead of silence.
  expect(db.runs.filter(r => r.kind === 'boxscores')).toEqual([expect.objectContaining({ provider: 'nba-stats-ingest', status: 'failed', error_code: 'data_stale', data_as_of: null })]);
  // Without a key the results step says so; it never blocks the others.
  expect(result.steps.results).toMatchObject({ status: 'skipped', error: 'no_configured_provider' });
}, 15000);

it('prunes only cached day schedules older than two weeks', async () => {
  const calls = [];
  const db = { from: t => { const c = { t }; const q = { delete: () => { c.op = 'delete'; return q; }, like: (k, v) => { c.like = v; return q; }, lt: async (k, v) => { c.lt = v; calls.push(c); return { error: null }; } }; return q; } };
  expect(await pruneSchedules(db, Date.parse('2026-12-24T12:00:00Z'))).toEqual({ status: 'ok' });
  expect(calls).toEqual(['nba:schedule:%', 'sched:%'].map(like => ({ t: 'provider_cache', op: 'delete', like, lt: '2026-12-10T12:00:00.000Z' })));
});
