// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
vi.mock('$env/dynamic/private', () => ({ env: {} }));
import { toResult, teamGames, standingRows, recentByTeam, teamForm, matchPreview } from '../../src/lib/nba/results.js';
import { forPeriod, toTeamGame } from '../../src/lib/nba/team-props.js';
import { syncNbaResults, catchUpResults, seasonResults } from '../../src/lib/server/nba-results.js';
import { readAll } from '../../src/lib/server/paged.js';
import { loadContext } from '../../src/lib/server/nba-context.js';
import { gameStatus } from '../../src/lib/product/teams.js';
import { healthChecks } from '../../src/lib/product/ops-health.js';
import { pageMeta } from '../../src/lib/product/page-meta.js';

const raw = (id, date, home, visitor, hq, vq, extra = {}) => ({
  id, date, season: 2026, datetime: `${date}T23:00:00.000Z`, status: 'Final', status_state: 'final', period: 4, postseason: false, postponed: false, ist_stage: null,
  home_team: { abbreviation: home }, visitor_team: { abbreviation: visitor },
  home_team_score: hq.reduce((a, b) => a + b, 0), visitor_team_score: vq.reduce((a, b) => a + b, 0),
  ...Object.fromEntries(hq.map((v, i) => [`home_q${i + 1}`, v])), ...Object.fromEntries(vq.map((v, i) => [`visitor_q${i + 1}`, v])), ...extra
});
const W = [30, 28, 27, 30], L = [25, 25, 25, 25];

describe('provider game → stored result', () => {
  it('keeps the final score and the periods when they add up', () => {
    expect(toResult(raw(1, '2026-12-20', 'BOS', 'NYK', W, L))).toMatchObject({ game_id: 1, season: '2026-27', home_pts: 115, visitor_pts: 100, home_periods: W, visitor_periods: L, overtime: false, counts: true });
  });
  it('stores the score without periods when the provider breakdown is wrong', () => {
    expect(toResult(raw(1, '2026-12-20', 'BOS', 'NYK', W, L, { home_team_score: 119 }))).toMatchObject({ home_pts: 119, home_periods: null, visitor_periods: null });
  });
  it('accepts overtime only when regulation was tied', () => {
    const ot = raw(1, '2026-12-20', 'BOS', 'NYK', [25, 25, 25, 25], L, { period: 5, home_ot1: 12, visitor_ot1: 8, home_team_score: 112, visitor_team_score: 108 });
    expect(toResult(ot)).toMatchObject({ overtime: true, home_periods: [25, 25, 25, 25] });
    expect(toResult({ ...ot, home_q1: 26, home_team_score: 113 })).toMatchObject({ home_periods: null });
  });
  it('rejects games that are not a trustworthy final', () => {
    const g = raw(1, '2026-12-20', 'BOS', 'NYK', W, L);
    for (const bad of [null, { ...g, status_state: 'in_progress' }, { ...g, postponed: true }, { ...g, home_team: { abbreviation: 'XXX' } }, { ...g, home_team_score: 100 }, { ...g, visitor_team_score: null }, { ...g, date: 'soon' }]) expect(toResult(bad)).toBeNull();
  });
  it('leaves playoffs and the Cup final out of the standings', () => {
    const rows = [raw(1, '2026-12-10', 'BOS', 'NYK', W, L), raw(2, '2026-12-15', 'BOS', 'NYK', W, L, { ist_stage: 'Championship' }), raw(3, '2027-05-01', 'BOS', 'NYK', W, L, { postseason: true })].map(toResult);
    expect(standingRows(rows).map(g => g.game_id)).toEqual([1, 1]);
  });
  it('caps the standings at 82 games so the play-in never counts', () => {
    const day = i => new Date(Date.UTC(2026, 9, 21) + i * 86400e3).toISOString().slice(0, 10);
    const rows = Array.from({ length: 83 }, (_, i) => toResult(raw(i + 1, day(i), 'BOS', 'NYK', W, L)));
    expect(standingRows(rows).filter(g => g.team === 'BOS')).toHaveLength(82);
  });
});

describe('form and preview', () => {
  const results = [
    raw(1, '2026-12-18', 'BOS', 'NYK', W, L), raw(2, '2026-12-20', 'MIA', 'BOS', L, W), raw(3, '2026-12-22', 'BOS', 'CHI', L, W), raw(4, '2026-12-24', 'BOS', 'NYK', W, L)
  ].map(toResult);
  it('uses only games before the day, from the team’s own side', () => {
    const f = teamForm(teamGames(results), 'BOS', '2026-12-24', true);
    expect(f).toMatchObject({ record: { w: 2, l: 1 }, venue: { w: 1, l: 1 }, streak: { won: false, n: 1 }, restDays: 1, gamesLast7: 3, firstQuarter: (30 + 30 + 25) / 3 });
    expect(f.recent.map(g => g.date)).toEqual(['2026-12-22', '2026-12-20', '2026-12-18']);
    expect(teamForm(teamGames(results), 'LAL', '2026-12-24', true)).toBeNull();
  });
  it('lists only earlier meetings of the two teams', () => {
    expect(matchPreview(results, { home: 'NYK', visitor: 'BOS', day: '2026-12-24' }).meetings).toEqual([{ date: '2026-12-18', home: 'BOS', visitor: 'NYK', homePts: 115, visitorPts: 100, overtime: false }]);
  });
  it('gives points per half and quarter to the team board', () => {
    const games = recentByTeam(results, ['MIA'], { MIA: [['2026-10-30', 'ATL', true, 101, 99, '2026-27'], ['2026-12-20', 'BOS', true, 1, 1, '2026-27']] }).MIA.map(toTeamGame);
    expect(games.map(g => g.date)).toEqual(['2026-12-20', '2026-10-30']); // no duplicate of the same game
    expect(forPeriod(games, 'h1')).toHaveLength(1);
    expect(forPeriod(games, 'h1')[0]).toMatchObject({ pf: 50, pa: 58, total: 108 });
    expect(forPeriod(games, 'q1')[0]).toMatchObject({ pf: 25, pa: 30, total: 55 });
    expect(forPeriod(games, 'game')).toHaveLength(2);
  });
});

function memoryDb({ last = null, readError = null } = {}) {
  const runs = [], rows = new Map();
  const q = { select: () => q, eq: () => q, order: () => q, limit: () => q, maybeSingle: async () => ({ data: last ? { game_date: last } : null, error: readError }), range: async () => ({ data: null, error: { message: 'relation does not exist' } }),
    upsert: async list => { list.forEach(r => rows.set(r.game_id, r)); return { error: null }; } };
  return { runs, rows, from: t => (t === 'ingest_runs' ? { insert: async r => { runs.push(r); return { error: null }; } } : q) };
}
const page = (data, next = null, status = 200) => new Response(JSON.stringify({ data, meta: { next_cursor: next } }), { status });

describe('results sync', () => {
  it('backfills by windows, stops at its request budget and says there is more', async () => {
    const db = memoryDb(); const windows = [];
    const fetchImpl = async url => { const u = new URL(url); windows.push([u.searchParams.get('start_date'), u.searchParams.get('end_date')]); return page([raw(windows.length, u.searchParams.get('end_date'), 'BOS', 'NYK', W, L)]); };
    const r = await syncNbaResults(db, { today: '2026-12-24', apiKey: 'k', fetchImpl });
    expect(windows).toEqual([['2026-10-15', '2026-10-26'], ['2026-10-27', '2026-11-07'], ['2026-11-08', '2026-11-19']]);
    expect(r).toMatchObject({ status: 'ok', stored: 3, through: '2026-11-19', more: true });
    expect(db.runs).toEqual([expect.objectContaining({ kind: 'results', status: 'ok', data_as_of: '2026-11-19', records_valid: 3, details: { requests: 3, more: true } })]);
  });
  it('continues from the last stored day with two days of overlap', async () => {
    const seen = [];
    const r = await syncNbaResults(memoryDb({ last: '2026-12-22' }), { today: '2026-12-24', apiKey: 'k', fetchImpl: async url => { seen.push(new URL(url).searchParams.get('start_date')); return page([]); } });
    expect(seen).toEqual(['2026-12-20']); expect(r).toMatchObject({ status: 'ok', more: false, through: '2026-12-22' });
  });
  it('never stores a window whose pages did not all arrive', async () => {
    const db = memoryDb({ last: '2026-12-22' });
    const r = await syncNbaResults(db, { today: '2026-12-24', apiKey: 'k', maxRequests: 1, fetchImpl: async () => page([raw(1, '2026-12-23', 'BOS', 'NYK', W, L)], 77) });
    expect(db.rows.size).toBe(0); expect(r).toMatchObject({ stored: 0, more: true });
  });
  it('ignores games in progress, counts rejected finals and records provider failures', async () => {
    const live = raw(1, '2026-12-24', 'BOS', 'NYK', W, L, { status: '3rd Qtr', status_state: 'in_progress' }), broken = raw(2, '2026-12-23', 'MIA', 'CHI', W, L, { home_team_score: null });
    const db = memoryDb({ last: '2026-12-22' });
    expect(await syncNbaResults(db, { today: '2026-12-24', apiKey: 'k', fetchImpl: async () => page([live, broken]) })).toMatchObject({ status: 'partial', stored: 0 });
    expect(db.runs[0]).toMatchObject({ records_in: 1, records_rejected: 1 });
    expect(await syncNbaResults(memoryDb(), { today: '2026-12-24', apiKey: 'k', fetchImpl: async () => page([], null, 429) })).toMatchObject({ status: 'failed', error: 'http_429' });
    expect(await syncNbaResults(memoryDb(), { today: '2026-12-24', apiKey: '' })).toMatchObject({ status: 'skipped' });
  });
  it('asks on demand only when it gets the shared lock, and never throws', async () => {
    const fetchImpl = vi.fn(async () => page([raw(1, '2026-12-23', 'BOS', 'NYK', W, L)]));
    const args = { today: '2026-12-24', apiKey: 'k', fetchImpl };
    expect(await catchUpResults(memoryDb({ last: '2026-12-22' }), { ...args, store: { lock: async () => false } })).toBe(false);
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(await catchUpResults(memoryDb({ last: '2026-12-22' }), { ...args, store: { lock: async () => true } })).toBe(true);
    expect(await catchUpResults(null, { ...args, store: { lock: async () => { throw new Error('x'); } } })).toBe(false);
  });
  it('fills an empty season quickly on demand, then slows down', async () => {
    const seconds = [], starts = [];
    const store = { lock: async (_, s) => { seconds.push(s); return true; } };
    const fetchImpl = async url => { const u = new URL(url).searchParams; starts.push(u.get('start_date')); return page([raw(starts.length, u.get('end_date'), 'BOS', 'NYK', W, L)]); };
    await catchUpResults(memoryDb(), { today: '2026-12-24', apiKey: 'k', store, fetchImpl });
    expect(starts).toEqual(['2026-10-15', '2026-10-27']);
    await catchUpResults(memoryDb({ last: '2026-12-23' }), { today: '2026-12-24', apiKey: 'k', store, fetchImpl });
    expect(seconds).toEqual([60, 900]); expect(starts).toHaveLength(3);
  });
  it('behaves as "no results" while the table does not exist', async () => { expect(await seasonResults(memoryDb(), '2026-27')).toEqual([]); });
});

it('readAll joins pages and refuses to return a cut answer', async () => {
  const src = Array.from({ length: 25 }, (_, i) => i);
  const q = () => ({ range: async (a, b) => ({ data: src.slice(a, b + 1), error: null }) });
  expect((await readAll(q, { pageRows: 10 })).data).toEqual(src);
  expect(await readAll(q, { pageRows: 10, maxPages: 2 })).toMatchObject({ data: null, error: expect.any(Error) });
});

describe('match context', () => {
  const NOW = Date.parse('2026-12-24T20:00:00Z');
  const listed = (id, home, visitor) => ({ id, status: 'x', datetime: '2026-12-25T00:00:00Z', home_team: { abbreviation: home, full_name: home }, visitor_team: { abbreviation: visitor, full_name: visitor } });
  const db = ({ results, run }) => ({
    rpc: async () => ({ data: false, error: null }),
    from: t => {
      let key = null;
      const q = { select: () => q, order: () => q, limit: () => q, in: () => q, lt: () => ({ order: () => ({ limit: async n => ({ data: results.filter(r => r.home === 'BOS').slice(0, n), error: null }) }) }), eq: (k, v) => { if (k === 'key') key = v; return q; }, range: async (a, b) => ({ data: results.slice(a, b + 1), error: null }),
        maybeSingle: async () => {
          if (t === 'ingest_runs') return { data: run, error: null };
          const games = { 'nba:schedule:2026-12-24': [listed(1, 'BOS', 'NYK')], 'nba:schedule:2026-12-25': [listed(2, 'NYK', 'MIA')] }[key];
          return { data: games ? { payload: { games, fetchedAt: new Date(NOW - 60e3).toISOString() } } : null, error: null };
        } };
      return q;
    }
  });
  const results = [raw(1, '2026-12-23', 'BOS', 'NYK', W, L), raw(2, '2026-12-22', 'MIA', 'CHI', W, L)].map(toResult);
  const complete = { status: 'ok', finished_at: '2026-12-24T17:28:00Z', details: { more: false } };
  it('states rest days only after a complete sync', async () => {
    const a = await loadContext(db({ results, run: complete }), 'k', 0, NOW);
    expect(a.games[1].home).toMatchObject({ team: 'BOS', restDays: 0 });
    for (const run of [null, { ...complete, finished_at: '2026-12-24T05:00:00Z' }, { ...complete, details: { more: true } }, { ...complete, status: 'partial' }])
      expect((await loadContext(db({ results, run }), 'k', 0, NOW)).games[1].home.restDays).toBeNull();
  });
  it('knows a team that plays tonight has no rest tomorrow', async () => {
    const t = await loadContext(db({ results, run: complete }), 'k', 1, NOW);
    expect(t.games[2].home).toMatchObject({ team: 'NYK', restDays: 0 });
    expect(t.games[2].visitor).toMatchObject({ team: 'MIA', restDays: 2 });
  });
  it('adds the full detail only when one game is asked for', async () => {
    expect((await loadContext(db({ results, run: complete }), 'k', 0, NOW)).games[1].detail).toBeUndefined();
    const { games } = await loadContext(db({ results, run: complete }), 'k', 0, NOW, 1);
    expect(Object.keys(games)).toEqual(['1']);
    expect(games[1].detail).toMatchObject({ of: 4, season: { BOS: [['2026-12-23', 'NYK', true]].map(x => expect.arrayContaining(x)) } });
    expect(Object.keys(games[1].detail.ranks).sort()).toEqual(['BOS', 'NYK']);
    expect(games[1].detail.meetings).toHaveLength(1);
    expect((await loadContext(db({ results, run: complete }), 'k', 0, NOW, 99)).games).toEqual({});
  });
  it('shows nothing when results are too old to describe the present', async () => {
    const old = [toResult(raw(1, '2026-10-31', 'BOS', 'NYK', W, L))];
    expect(await loadContext(db({ results: old, run: complete }), 'k', 0, NOW)).toMatchObject({ fresh: false, games: {} });
  });
});

it('names each game state in Spanish', () => {
  const s = g => gameStatus(g, () => '19:00');
  const base = { datetime: '2026-12-24T00:00:00Z' };
  expect(s({ ...base, status: 'Final', period: 4, home_team_score: 1, visitor_team_score: 2 })).toMatchObject({ label: 'Final' });
  expect(s({ ...base, status: '4th Qtr', time: 'Q4 3:39', period: 4, home_team_score: 1, visitor_team_score: 2 }).label).toBe('C4 · 3:39');
  expect(s({ ...base, status: 'Halftime', time: 'Half', period: 2, home_team_score: 1, visitor_team_score: 2 }).label).toBe('Descanso');
});

it('the owner panel reports late deliveries and the results sync', () => {
  const now = Date.parse('2026-12-24T12:00:00Z');
  const run = o => ({ sport: 'nba', finished_at: '2026-12-24T10:50:00Z', ...o });
  const checks = healthChecks({ runs: [run({ kind: 'boxscores', provider: 'nba-stats-ingest', status: 'failed', data_as_of: '2026-10-31' }), run({ kind: 'results', status: 'ok', data_as_of: '2026-12-23' })] }, now);
  expect(checks.find(c => c.title === 'Entrega de box scores')).toMatchObject({ level: 'bad', text: expect.stringContaining('2026-10-31') });
  expect(checks.find(c => c.title === 'Resultados NBA')).toMatchObject({ level: 'ok' });
  expect(healthChecks({ runs: [run({ kind: 'boxscores', provider: 'nba-stats-ingest', status: 'skipped' })] }, now).find(c => c.title === 'Entrega de box scores').level).toBe('ok');
  // A delivery that has just arrived is good news, not a delay.
  expect(healthChecks({ runs: [run({ kind: 'boxscores', provider: 'nba-stats-ingest', status: 'ok' })] }, now).find(c => c.title === 'Entrega de box scores')).toMatchObject({ level: 'ok', text: expect.stringContaining('al día') });
  const audit = o => healthChecks({ runs: [run({ kind: 'audit', ...o })] }, now).find(c => c.title === 'Comprobación de datos');
  expect(audit({ status: 'ok', records_valid: 452, details: { issues: [] } })).toMatchObject({ level: 'ok', text: expect.stringContaining('452') });
  expect(audit({ status: 'partial', details: { issues: [{ check: 'home_side', n: 1, sample: ['2026-11-07 IND'] }] } })).toMatchObject({ level: 'bad', text: expect.stringContaining('2026-11-07 IND') });
  expect(audit({ status: 'failed' }).level).toBe('bad');
});

it('page metadata: public pages are indexable, private ones are not', () => {
  expect(pageMeta('/', '/')).toMatchObject({ index: true, url: 'https://nio-sports-pro-v4-0.vercel.app' });
  expect(pageMeta('/verificar', '/verificar/')).toMatchObject({ index: true, url: 'https://nio-sports-pro-v4-0.vercel.app/verificar' });
  for (const p of ['/bankroll', '/account', '/login', null]) expect(pageMeta(p, p ?? '/x').index).toBe(false);
});
